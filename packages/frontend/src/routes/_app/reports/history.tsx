import { useCallback, useMemo } from "react";
import type { ReactNode } from "react";
import { canDeleteReport, MAX_USER_INFO } from "@repo/common";
import { useQueries, useQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  ReportFilterBar,
  ReportFilterChips,
} from "@frontend/components/reports/report-filters.tsx";
import type { UpdateReportSearch } from "@frontend/components/reports/report-filters.tsx";
import {
  ReportListEmpty,
  ReportListError,
  ReportListNoMatches,
} from "@frontend/components/reports/report-list-states.tsx";
import type { ReportRowData } from "@frontend/components/reports/report-table.tsx";
import {
  ReportTable,
  ReportTableMessage,
  ReportTableSkeleton,
} from "@frontend/components/reports/report-table.tsx";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import {
  parseReportHistorySearch,
  toReportFilters,
  toReportSortDirection,
} from "@frontend/lib/reportHistorySearch.ts";
import {
  applyReportFilters,
  sortReports,
  viewNameFor,
} from "@frontend/lib/reportSearch.ts";
import { trpc } from "@frontend/lib/trpc.ts";

/**
 * Lists every report the user can see, newest first, with a way to open and
 * download each one. The backend decides which reports the user can see, so
 * the page shows everything it returns, narrowed by the search and filters.
 */
export const Route = createFileRoute("/_app/reports/history")({
  head: () => pageTitle("Reports history"),
  validateSearch: parseReportHistorySearch,
  component: ReportsHistory,
});

const UNKNOWN_AUTHOR_NAME = "Unknown user";

function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    result.push(items.slice(start, start + size));
  }
  return result;
}

function ReportsHistory() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const now = useMemo(() => new Date(), []);
  const reports = useQuery(trpc.reports.list.queryOptions());
  const views = useQuery(trpc.views.list.queryOptions());
  const me = useQuery({ ...trpc.me.queryOptions(), staleTime: "static" });

  const viewNames = useMemo(
    () =>
      new Map<string, string>(
        views.data?.map((view) => [view.viewId, view.name]),
      ),
    [views.data],
  );
  // A report stores only who asked for it, so names come from `users.info`,
  // which takes at most MAX_USER_INFO ids per call. Names are secondary, so a
  // failed lookup shows "Unknown user" rather than hiding the reports.
  const requesterUids = useMemo(
    () => [...new Set(reports.data?.map((report) => report.requesterUid))],
    [reports.data],
  );
  const authors = useQueries({
    queries: chunks(requesterUids, MAX_USER_INFO).map((uids) =>
      trpc.users.info.queryOptions({ uids }),
    ),
    combine: (results) => ({
      names: new Map<string, string>(
        results.flatMap((result) =>
          (result.data ?? []).map((user) => [
            user.uid,
            `${user.firstName} ${user.lastName}`,
          ]),
        ),
      ),
      isPending: results.some((result) => result.isPending),
    }),
  });
  const authorName = useCallback(
    (uid: string) => authors.names.get(uid) ?? UNKNOWN_AUTHOR_NAME,
    [authors.names],
  );
  const authorOptions = useMemo(
    () =>
      [...requesterUids].sort((a, b) =>
        authorName(a).localeCompare(authorName(b)),
      ),
    [requesterUids, authorName],
  );

  // The backend decides for real. This only hides the button from people it
  // would refuse.
  const canDelete = (report: ReportRowData) => {
    const view = views.data?.find((v) => v.viewId === report.viewId);
    return (
      me.data !== undefined && !!view && canDeleteReport(me.data, report, view)
    );
  };

  const sort = toReportSortDirection(search);
  const ready = !!reports.data && !!views.data && !authors.isPending;
  const visible = useMemo(
    () =>
      reports.data &&
      sortReports(
        applyReportFilters(
          reports.data,
          viewNames,
          toReportFilters(search),
          now,
        ),
        sort,
      ),
    [reports.data, viewNames, search, now, sort],
  );

  // The search text in the URL right now. `search` can trail it by a render
  // or two while the router catches up with typing.
  const latestQ = useCallback(
    () => parseReportHistorySearch(router.latestLocation.search).q ?? "",
    [router],
  );
  const setSearch: UpdateReportSearch = (update, options) =>
    navigate({ search: update, replace: options?.replace });
  const toggleSort = () =>
    setSearch((prev) => ({
      ...prev,
      // "desc" is the default, so it is left out of the URL.
      sort: sort === "desc" ? "asc" : undefined,
    }));
  // Clears the search and every filter, but keeps the chosen sort order.
  const clearFilters = () => setSearch((prev) => ({ sort: prev.sort }));
  const sortProps = { sort, onToggleSort: toggleSort };
  const failed = reports.isError || views.isError;

  let body: ReactNode;
  if (failed) {
    body = (
      <ReportTableMessage {...sortProps}>
        <ReportListError
          onRetry={() => {
            if (reports.isError) void reports.refetch();
            if (views.isError) void views.refetch();
          }}
        />
      </ReportTableMessage>
    );
  } else if (!ready || !reports.data || !visible) {
    body = <ReportTableSkeleton sort={sort} />;
  } else if (reports.data.length === 0) {
    body = (
      <ReportTableMessage {...sortProps}>
        <ReportListEmpty />
      </ReportTableMessage>
    );
  } else if (visible.length === 0) {
    body = (
      <ReportTableMessage {...sortProps}>
        <ReportListNoMatches onClear={clearFilters} />
      </ReportTableMessage>
    );
  } else {
    body = (
      <ReportTable
        reports={visible}
        viewNameOf={(report) => viewNameFor(viewNames, report.viewId)}
        authorNameOf={(report) => authorName(report.requesterUid)}
        canDeleteOf={canDelete}
        {...sortProps}
      />
    );
  }

  return (
    // The layout's header is h-12 (3rem). Filling the rest of the screen lets
    // the list scroll inside the table while everything above it stays put.
    <main className="flex h-[calc(100svh-3rem)] flex-col gap-6 px-8 pt-10 pb-6 md:px-14">
      <PageHeader />
      <div className="flex shrink-0 flex-col gap-12.5">
        <ReportFilterBar
          search={search}
          setSearch={setSearch}
          latestQ={latestQ}
          authorUids={authorOptions}
          authorName={authorName}
        />
        {failed ? null : (
          <ReportFilterChips
            search={search}
            counts={
              ready && reports.data && visible
                ? { shown: visible.length, total: reports.data.length }
                : undefined
            }
            authorName={authorName}
            setSearch={setSearch}
            onClearAll={clearFilters}
          />
        )}
      </div>
      {body}
    </main>
  );
}

function PageHeader() {
  return (
    <header className="shrink-0">
      <h1
        data-testid="reports-history"
        className="text-[2.1875rem] leading-[normal] font-bold"
      >
        Report history
      </h1>
      <p className="text-[1.5rem] leading-[normal] text-muted-foreground">
        View and download previously generated reports.
      </p>
    </header>
  );
}
