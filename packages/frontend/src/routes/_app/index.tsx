import {
  canDeleteView,
  canEditView,
  canShareView,
  chartWidth,
} from "@repo/common";
import type { View } from "@repo/common";
import {
  CaretDownIcon,
  PencilSimpleIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { GenerateReportButton } from "@frontend/components/home/GenerateReportButton.tsx";
import { NewViewDialog } from "@frontend/components/home/NewViewDialog.tsx";
import { DeleteViewDialog } from "@frontend/components/home/DeleteViewDialog.tsx";
import { ViewAuthor } from "@frontend/components/home/ViewAuthor.tsx";
import { ViewPicker } from "@frontend/components/home/ViewPicker.tsx";
import { ViewEditor } from "@frontend/components/home/ViewEditor.tsx";
import {
  AddAnalyticCard,
  ViewCard,
} from "@frontend/components/home/ViewCard.tsx";
import { Button } from "@frontend/components/ui/button.tsx";
import { Separator } from "@frontend/components/ui/separator.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@frontend/components/ui/tooltip.tsx";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import { errorCode, trpc } from "@frontend/lib/trpc.ts";

export const Route = createFileRoute("/_app/")({
  head: () => pageTitle("Home"),
  validateSearch: (search: Record<string, unknown>): { view?: string } => ({
    view: typeof search.view === "string" ? search.view : undefined,
  }),
  component: Home,
});

function Home() {
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <main
      // Capped to the screen so the header stays put and only the cards
      // scroll. While customizing, the editor's buttons sit 1.5rem above the
      // bottom.
      className="flex min-h-0 flex-1 flex-col px-8 pt-10 md:px-14 has-data-editing:pb-6"
    >
      <HomeContent notice={notice} onNotice={setNotice} />
    </main>
  );
}

function HomeContent({
  notice,
  onNotice,
}: {
  notice: string | null;
  onNotice: (message: string | null) => void;
}) {
  const { view } = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const me = useQuery({ ...trpc.me.queryOptions(), staleTime: "static" });
  const views = useQuery(trpc.views.list.queryOptions());
  const [newViewOpen, setNewViewOpen] = useState(false);

  // The view being customized, as the server had it when Customize was pressed.
  const [editing, setEditing] = useState<View | null>(null);
  const [startingEdit, setStartingEdit] = useState(false);
  // Only the view in the URL can be customized. Back, or the view vanishing
  // from the list, would otherwise leave the editor saving to a view the page
  // no longer shows. The stale draft is dropped during render, so Forward
  // can't bring it back.
  if (editing && editing.viewId !== view) setEditing(null);
  const isEditing = editing !== null && editing.viewId === view;

  const selected = views.data?.find((v) => v.viewId === view);
  const firstViewId = views.data?.[0]?.viewId;

  // No valid view in the URL: pick the newest one. `replace` keeps the Back
  // button from landing on the URL we just corrected.
  useEffect(() => {
    if (firstViewId && !selected) {
      void navigate({ search: { view: firstViewId }, replace: true });
    }
  }, [firstViewId, selected, navigate]);

  function openNewView() {
    onNotice(null);
    setNewViewOpen(true);
  }

  // The list must include the new view before it's selected. Otherwise the
  // effect above treats it as missing and jumps back to the first view.
  async function showNewView(viewId: string) {
    await queryClient.invalidateQueries({
      queryKey: trpc.views.list.queryKey(),
    });
    await navigate({ search: { view: viewId } });
  }

  async function startCustomizing(viewId: string) {
    onNotice(null);
    setStartingEdit(true);
    try {
      // The draft starts from the server's latest copy, not the cached one.
      const fresh = await queryClient.fetchQuery({
        ...trpc.views.get.queryOptions({ viewId }),
        staleTime: 0,
      });
      setEditing(fresh);
    } catch (error) {
      if (errorCode(error) === "NOT_FOUND") {
        onNotice("That view can't be found.");
        void queryClient.invalidateQueries({
          queryKey: trpc.views.list.queryKey(),
        });
      } else {
        onNotice("Couldn't open this view for customizing. Try again.");
      }
    } finally {
      setStartingEdit(false);
    }
  }

  function page(
    body: ReactNode,
    controls?: ReactNode,
    picker?: (trigger: ReactElement) => ReactNode,
  ) {
    return (
      <>
        {/* The editor has its own header with the name field. */}
        {!isEditing && (
          <PageHeader view={selected} picker={picker}>
            {controls}
          </PageHeader>
        )}
        {notice && <output className="mt-4 block">{notice}</output>}
        {isEditing ? (
          body
        ) : (
          // Starts right at the line, so cards scroll up to it through the
          // top padding.
          <div className="-mx-4 min-h-75 flex-1 overflow-y-auto px-4 pt-10 pb-6">
            {body}
          </div>
        )}
        <NewViewDialog
          open={newViewOpen}
          onOpenChange={setNewViewOpen}
          onCreated={showNewView}
        />
      </>
    );
  }

  if (views.isPending) return page(<HomeSkeleton />);

  // A failed background refetch keeps the old list, so the page (and any open
  // editor) stays put. The error page is only for a list that never loaded.
  if (!views.data) {
    return page(
      <div className="flex flex-col items-start gap-3">
        <p>We couldn&apos;t load your views.</p>
        <Button variant="outline" onClick={() => void views.refetch()}>
          Retry
        </Button>
      </div>,
    );
  }

  if (views.data.length === 0) {
    return page(
      <div className="flex flex-col items-start gap-3">
        <p>You don&apos;t have any views yet.</p>
        <Button onClick={openNewView}>New view</Button>
      </div>,
    );
  }

  if (!selected) return page(<HomeSkeleton />);

  const canEdit = me.data !== undefined && canEditView(me.data, selected);

  return page(
    isEditing ? (
      <ViewEditor
        view={editing}
        canShare={me.data !== undefined && canShareView(me.data, editing)}
        canDelete={me.data !== undefined && canDeleteView(me.data, editing)}
        onExit={() => setEditing(null)}
        onNotice={onNotice}
      />
    ) : (
      <ViewDetails
        viewId={selected.viewId}
        onNotice={onNotice}
        onAddAnalytic={
          canEdit ? () => void startCustomizing(selected.viewId) : undefined
        }
      />
    ),
    <>
      <GenerateReportButton key={selected.viewId} view={selected} />
      <CustomizeButton
        // Until the profile loads, nobody is told they lack permission.
        allowed={canEdit}
        permissionKnown={me.data !== undefined}
        opening={startingEdit}
        onClick={() => void startCustomizing(selected.viewId)}
      />
      {/* Deleting is otherwise done while customizing, which someone who can
          delete a view but not edit it, like a Global Admin on another
          person's view, can't do. */}
      {!canEdit &&
        me.data !== undefined &&
        canDeleteView(me.data, selected) && (
          <DeleteViewButton
            view={selected}
            onDeleted={() => onNotice(`Deleted ${selected.name}.`)}
          />
        )}
    </>,
    (trigger) => (
      <ViewPicker
        views={views.data}
        selectedId={selected.viewId}
        user={me.data}
        onSelect={(viewId) => {
          onNotice(null);
          void navigate({ search: { view: viewId } });
        }}
        onNewView={openNewView}
      >
        {trigger}
      </ViewPicker>
    ),
  );
}

function DeleteViewButton({
  view,
  onDeleted,
}: {
  view: View;
  onDeleted: () => void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Button
        ref={button}
        variant="ghost"
        size="icon-sm"
        aria-label="Delete view"
        title="Delete view"
        onClick={() => setOpen(true)}
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <TrashIcon className="size-5" />
      </Button>
      <DeleteViewDialog
        view={view}
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          button.current?.focus();
        }}
        onDeleted={onDeleted}
      />
    </>
  );
}

/**
 * Always shown, so people can see customizing exists. Without permission it is
 * grayed out and says why on hover or focus.
 */
function CustomizeButton({
  allowed,
  permissionKnown,
  opening,
  onClick,
}: {
  allowed: boolean;
  permissionKnown: boolean;
  opening: boolean;
  onClick: () => void;
}) {
  if (allowed) {
    return (
      <Button
        disabled={opening}
        size="toolbar"
        onClick={onClick}
        className="w-24"
      >
        <PencilSimpleIcon />
        {opening ? "Opening…" : "Edit"}
      </Button>
    );
  }

  if (!permissionKnown) {
    return (
      <Button disabled size="toolbar" className="w-24">
        <PencilSimpleIcon />
        Edit
      </Button>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size="toolbar"
          aria-disabled="true"
          // Unlike `disabled`, this keeps the button hoverable and focusable,
          // which the tooltip needs. The look and the missing click are added by
          // hand to match.
          className="w-24 cursor-not-allowed opacity-50 hover:bg-primary"
        >
          <PencilSimpleIcon />
          Edit
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        You don&apos;t have permission to edit this view.
      </TooltipContent>
    </Tooltip>
  );
}

function PageHeader({
  view,
  picker,
  children,
}: {
  view: View | undefined;
  /** Wraps the given button in the view menu, so the title block opens it. */
  picker?: (trigger: ReactElement) => ReactNode;
  children?: ReactNode;
}) {
  return (
    // Two rows: the title, then the author with the buttons beside it. They
    // match the editor's header, so the buttons stay put when customizing
    // starts.
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3">
      {/* Only as wide as the title or author, whichever is wider, so the
          clickable area ends where the text does. */}
      <div className="group relative row-span-2 grid min-w-0 grid-rows-subgrid justify-self-start">
        {/* A name up to the length limit would otherwise wrap or run off the
            page, so it stays on one line and the full name shows on hover. */}
        <h1
          data-testid="homepage"
          className="flex min-w-0 items-center gap-2 text-[2.1875rem] leading-none font-semibold"
        >
          {/* The padding, cancelled by the negative margin, gives letters like
              "g" room below the line, which `truncate` would otherwise clip. */}
          <span className="-my-2 truncate py-2" title={view?.name}>
            {view?.name ?? "Home"}
          </span>
          {picker && (
            <CaretDownIcon
              aria-hidden="true"
              weight="bold"
              className="size-6 shrink-0 transition-transform group-has-data-[state=open]:rotate-180"
            />
          )}
        </h1>
        <div className="flex min-h-8 min-w-0 items-center">
          {view && <ViewAuthor uid={view.authorUid} />}
        </div>
        {/* Laid over the title and author rather than wrapping them, since a
            button can't contain a heading. The tint is see-through so the
            text shows under it. */}
        {picker?.(
          <button
            type="button"
            aria-label="Choose a view"
            className="absolute -inset-x-3 -inset-y-2 rounded-lg outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none data-[state=open]:bg-foreground/5"
          />,
        )}
      </div>
      {children && (
        <div className="col-start-2 row-start-2 flex items-center gap-2.5">
          {children}
        </div>
      )}
      <Separator className="col-span-2 mt-4" />
    </header>
  );
}

function ViewDetails({
  viewId,
  onNotice,
  onAddAnalytic,
}: {
  viewId: string;
  onNotice: (message: string) => void;
  /** Set when the user can edit the view; an empty view then offers a tile that starts customizing. */
  onAddAnalytic?: () => void;
}) {
  const queryClient = useQueryClient();
  const view = useQuery(trpc.views.get.queryOptions({ viewId }));
  const notFound = view.error?.data?.code === "NOT_FOUND";

  // The view was deleted or unshared after the list loaded. Reloading the list
  // drops it, and HomeContent then selects the first view that's left.
  useEffect(() => {
    if (notFound) {
      onNotice("That view can't be found.");
      void queryClient.invalidateQueries({
        queryKey: trpc.views.list.queryKey(),
      });
    }
  }, [notFound, onNotice, queryClient]);

  if (view.isPending || notFound) return <HomeSkeleton />;

  // As with the list, keep showing the view if only a refetch failed.
  if (!view.data) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p>We couldn&apos;t load this view.</p>
        <Button variant="outline" onClick={() => void view.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const { charts } = view.data;

  return (
    <section>
      {charts.length === 0 && !onAddAnalytic ? (
        <p>This view has no cards yet</p>
      ) : (
        <ul className="grid gap-12.5 md:grid-cols-3">
          {charts.map((chart, i) => (
            <ViewCard
              // oxlint-disable-next-line react/no-array-index-key -- cards have no id and names can repeat; this list never reorders while viewing.
              key={i}
              name={chart.name}
              width={chartWidth(chart)}
            />
          ))}
          {charts.length === 0 && onAddAnalytic && (
            <AddAnalyticCard onClick={onAddAnalytic} />
          )}
        </ul>
      )}
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-9 w-40 self-end" />
      <Skeleton className="h-64" />
      <div className="grid gap-6 md:grid-cols-3">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}
