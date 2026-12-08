import type { ReactNode } from "react";
import {
  CaretDownIcon,
  CaretUpDownIcon,
  CaretUpIcon,
} from "@phosphor-icons/react";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@frontend/components/ui/table.tsx";
import type { SortDirection } from "@frontend/lib/listFilters.ts";

/*
 * The bordered table with a sticky header that the list pages share. A page
 * gives its columns, and each one with a `sortTestId` gets a sort button.
 */

export type ListColumn = {
  label: string;
  /** Only takes effect because the table uses `table-fixed`. */
  width: string;
  /** The width of this column's loading placeholder. */
  bar: string;
  /** Set on a column the table can sort by. It is the test id of its sort button. */
  sortTestId?: string;
  /**
   * Names the column when more than one can be sorted by. A click calls
   * `onSortBy` with it, and the column shows the sort direction while it
   * equals `sortBy`. Left out, the column is the table's only sortable one.
   */
  sortKey?: string;
  /** A CSS color for a dot before the label, matching the column's chart color. */
  dot?: string;
};

export type SortProps = {
  sort?: SortDirection;
  /** The `sortKey` of the column being sorted by. */
  sortBy?: string;
  /** Left out where the table can't be sorted, such as while loading. */
  onToggleSort?: () => void;
  /** Called for columns that have a `sortKey`. */
  onSortBy?: (sortKey: string) => void;
};

type TableShape = {
  columns: readonly ListColumn[];
  /** The width of the last, unlabelled column that holds each row's actions. */
  actionsWidth: string;
};

export const CELL_PADDING = "px-5.5";
const BAR = "h-3 max-w-full rounded-sm bg-[#EEEAE5]";

export function ListTableFrame({
  columns,
  actionsWidth,
  sort = "desc",
  sortBy,
  onToggleSort,
  onSortBy,
  testId,
  busy = false,
  className = "",
  children,
}: SortProps &
  TableShape & {
    testId?: string;
    busy?: boolean;
    className?: string;
    children: ReactNode;
  }) {
  const activeSort = sort === "asc" ? "ascending" : "descending";
  return (
    <div
      data-testid={testId}
      aria-busy={busy || undefined}
      // The table's own wrapper is the scroll container, so the sticky header sticks to it
      className={`flex min-h-0 flex-col overflow-hidden rounded-lg border border-[#ECE8E3] bg-white *:data-[slot=table-container]:min-h-0 *:data-[slot=table-container]:overflow-y-auto ${className}`}
    >
      <Table className="table-fixed">
        <TableHeader className="sticky top-0 z-20 bg-[#F9F7F4] [&_tr]:border-0">
          <TableRow className="bg-[#F9F7F4] hover:bg-[#F9F7F4]">
            {columns.map(({ label, width, sortTestId, sortKey, dot }) => {
              const active = sortKey === undefined || sortKey === sortBy;
              const onSort =
                sortKey === undefined
                  ? onToggleSort
                  : onSortBy && (() => onSortBy(sortKey));
              return (
                <TableHead
                  key={label}
                  aria-sort={
                    sortTestId ? (active ? activeSort : "none") : undefined
                  }
                  className={`${width} h-15 ${CELL_PADDING} text-sm font-semibold text-[#6B6B6B]`}
                >
                  {sortTestId ? (
                    <button
                      type="button"
                      onClick={onSort}
                      disabled={!onSort}
                      data-testid={sortTestId}
                      className="inline-flex cursor-pointer items-center gap-1 disabled:cursor-default"
                    >
                      {dot ? (
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: dot }}
                        />
                      ) : null}
                      {label}
                      {active ? (
                        sort === "asc" ? (
                          <CaretUpIcon className="size-3" />
                        ) : (
                          <CaretDownIcon className="size-3" />
                        )
                      ) : (
                        <CaretUpDownIcon className="size-3 opacity-50" />
                      )}
                    </button>
                  ) : dot ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: dot }}
                      />
                      {label}
                    </span>
                  ) : (
                    label
                  )}
                </TableHead>
              );
            })}
            <TableHead className={actionsWidth}>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}

/** The table's header with a message filling the body, such as an empty state. */
export function ListTableMessage({
  columns,
  actionsWidth,
  children,
  ...sortProps
}: SortProps & TableShape & { children: ReactNode }) {
  return (
    <ListTableFrame
      columns={columns}
      actionsWidth={actionsWidth}
      {...sortProps}
    >
      <TableRow className="border-0 hover:bg-transparent">
        <TableCell
          colSpan={columns.length + 1}
          className="p-0 whitespace-normal"
        >
          {children}
        </TableCell>
      </TableRow>
    </ListTableFrame>
  );
}

/** Takes `sort` so the sort caret already points the right way while loading. */
export function ListTableSkeleton({
  columns,
  actionsWidth,
  sort,
  sortBy,
  testId,
}: Pick<SortProps, "sort" | "sortBy"> & TableShape & { testId: string }) {
  return (
    <ListTableFrame
      columns={columns}
      actionsWidth={actionsWidth}
      testId={testId}
      sort={sort}
      sortBy={sortBy}
      busy
    >
      {Array.from({ length: 4 }, (_, row) => (
        <TableRow
          key={row}
          className="h-21.25 border-[#ECE8E3] hover:bg-transparent"
        >
          {columns.map(({ label, bar }) => (
            <TableCell key={label} className={CELL_PADDING}>
              <Skeleton className={`${bar} ${BAR}`} />
            </TableCell>
          ))}
          <TableCell className={CELL_PADDING}>
            <Skeleton className={`ml-auto w-22 ${BAR}`} />
          </TableCell>
        </TableRow>
      ))}
    </ListTableFrame>
  );
}
