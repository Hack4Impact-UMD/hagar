import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { PencilSimpleIcon } from "@phosphor-icons/react";
import { MAX_VIEW_NAME_LENGTH, chartWidth } from "@repo/common";
import type { ChartDefinition, View, ViewShareOption } from "@repo/common";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { AnalyticDialog } from "@frontend/components/home/AnalyticDialog.tsx";
import {
  PICKER_CONTENT_CLASS,
  PICKER_ITEM_CLASS,
  PickerTrigger,
} from "@frontend/components/home/PickerMenu.tsx";
import {
  AddAnalyticCard,
  SortableViewCard,
} from "@frontend/components/home/ViewCard.tsx";
import { Button } from "@frontend/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@frontend/components/ui/dropdown-menu.tsx";
import { ConfirmDialog } from "@frontend/components/confirm-dialog.tsx";
import { DeleteViewDialog } from "@frontend/components/home/DeleteViewDialog.tsx";
import { Separator } from "@frontend/components/ui/separator.tsx";
import { errorCode, trpc } from "@frontend/lib/trpc.ts";

import {
  addCard,
  cleanName,
  diffDraft,
  draftFromView,
  moveCard,
  removeCard,
  renameCard,
} from "@frontend/lib/viewDraft.ts";

const SHARE_OPTIONS: { value: ViewShareOption; label: string }[] = [
  { value: "PRIVATE", label: "Private" },
  { value: "ANYONE_VIEW", label: "Anyone can view" },
  { value: "ANYONE_EDIT", label: "Anyone can edit" },
];

type ViewEditorProps = {
  view: View;
  canShare: boolean;
  canDelete: boolean;
  onExit: () => void;
  onNotice: (message: string) => void;
};

export function ViewEditor({
  view,
  canShare,
  canDelete,
  onExit,
  onNotice,
}: ViewEditorProps) {
  const queryClient = useQueryClient();
  // The view as last saved. After a partly failed save it includes the part
  // that did save, so a retry sends only the rest.
  const [baseline, setBaseline] = useState(view);
  const [draft, setDraft] = useState(() => draftFromView(view));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Which card the analytic dialog is for: a card id to edit it, "new" to add
  // one, or null while the dialog is closed.
  const [dialogTarget, setDialogTarget] = useState<string | null>(null);
  // The card whose removal is being confirmed.
  const [removingId, setRemovingId] = useState<string | null>(null);
  // Where focus goes when the removal dialog closes: the button that opened it,
  // or the name field once that button's card is gone.
  const removeButton = useRef<HTMLElement | null>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const update = useMutation(trpc.views.update.mutationOptions());
  const setShareOption = useMutation(
    trpc.views.setShareOption.mutationOptions(),
  );
  // Dragging starts only from a card's handle, so no activation distance is
  // needed. The keyboard sensor lets the handle be moved with Space and arrows.
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const removedCard = draft.cards.find((c) => c.id === removingId);
  const editedCard = draft.cards.find((c) => c.id === dialogTarget);
  const nameProblem = nameError(draft.name);
  const nameErrorId = useId();

  // The page reads the view from the cache, so it shows the saved version
  // right away. The list is refetched because saving moves the view to the top.
  function storeSaved(saved: View) {
    queryClient.setQueryData(
      trpc.views.get.queryKey({ viewId: saved.viewId }),
      saved,
    );
    void queryClient.invalidateQueries({
      queryKey: trpc.views.list.queryKey(),
    });
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (over) setDraft((d) => moveCard(d, String(active.id), String(over.id)));
  }

  async function save() {
    const changes = diffDraft(baseline, draft);
    if (!changes.update && !changes.shareOption) {
      onExit();
      return;
    }

    setSaving(true);
    setSaveError(null);
    // Set once the first call succeeds, to tell a partial save from a failed one.
    let saved: View | null = null;
    try {
      if (changes.update) {
        saved = await update.mutateAsync({
          viewId: view.viewId,
          ...changes.update,
        });
        storeSaved(saved);
      }
      if (changes.shareOption) {
        saved = await setShareOption.mutateAsync({
          viewId: view.viewId,
          shareOption: changes.shareOption,
        });
        storeSaved(saved);
      }
      onExit();
    } catch (error) {
      const code = errorCode(error);
      if (code === "NOT_FOUND") {
        onNotice("That view can't be found.");
        void queryClient.invalidateQueries({
          queryKey: trpc.views.list.queryKey(),
        });
        onExit();
        return;
      }
      if (code === "FORBIDDEN") {
        onNotice("You no longer have permission to edit this view.");
        void queryClient.invalidateQueries({
          queryKey: trpc.views.get.queryKey({ viewId: view.viewId }),
        });
        void queryClient.invalidateQueries({
          queryKey: trpc.views.list.queryKey(),
        });
        onExit();
        return;
      }
      if (saved) {
        setBaseline(saved);
        setSaveError(
          "Your name and cards were saved, but the sharing change wasn't. Try again.",
        );
        return;
      }
      setSaveError("Couldn't save your changes. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    // Fills the page's height so the cards scroll between the header and the
    // buttons, which stay in view at the bottom.
    <section data-editing className="flex min-h-0 flex-1 flex-col">
      {/* This header has the same row heights and gap as the page's normal one,
          so the buttons and the line below stay put when customizing starts.
          The first row is only as tall as the title (2.1875rem); the name field
          is taller, so it is centered on that row and overflows it a little at
          the top and bottom. The first column takes the subtitle's width: the
          label opts out of sizing it, so the name field grows with the text up
          to that width. */}
      <header className="grid grid-cols-[auto_1fr] grid-rows-[2.1875rem_auto] items-center gap-x-4 gap-y-3">
        <label className="flex w-0 min-w-full">
          {/* Sized by the field, so the error lines up with its right edge. */}
          <span className="relative flex w-max max-w-full min-w-72.5 flex-col">
            {/* Floats above the field, in the page's top padding, so showing it
                doesn't move anything. */}
            {nameProblem && (
              <span
                id={nameErrorId}
                className="absolute right-0 bottom-full mb-1 text-base leading-none text-destructive"
              >
                {nameProblem}
              </span>
            )}
            <span className="flex h-11 w-full items-center gap-2 rounded-lg border border-ring bg-background px-2.5 py-2 has-aria-invalid:border-destructive">
              {/* The hidden copy of the name sets the input's width. */}
              <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] overflow-hidden text-3xl leading-none font-semibold">
                <span
                  aria-hidden="true"
                  className="invisible col-start-1 row-start-1 whitespace-pre"
                >
                  {draft.name || " "}
                </span>
                <input
                  ref={nameField}
                  aria-label="View name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  // Without this, the input's default width of about 20
                  // characters would widen the field past the name.
                  size={1}
                  // The name is checked against the same limit as the server.
                  maxLength={MAX_VIEW_NAME_LENGTH}
                  title={draft.name}
                  disabled={saving}
                  aria-invalid={nameProblem !== null}
                  aria-describedby={nameProblem ? nameErrorId : undefined}
                  className="col-start-1 row-start-1 w-full min-w-0 bg-transparent text-ellipsis outline-none disabled:opacity-50"
                />
              </span>
              <PencilSimpleIcon
                aria-hidden="true"
                className="size-6 shrink-0"
              />
            </span>
          </span>
        </label>
        <p className="row-start-2 text-xl leading-none font-medium text-muted-foreground">
          Drag cards to reorder
        </p>
        <div className="row-start-2 flex items-center gap-2.5 justify-self-end">
          {canDelete && (
            <button
              ref={deleteButton}
              type="button"
              onClick={() => setDeleteOpen(true)}
              disabled={saving}
              className="px-1 text-sm font-medium text-destructive hover:underline focus-visible:underline disabled:opacity-50"
            >
              Delete view
            </button>
          )}
          {canShare && (
            <ShareMenu
              value={draft.shareOption}
              onChange={(shareOption) => setDraft({ ...draft, shareOption })}
              disabled={saving}
            />
          )}
          {/* Takes the place of the Customize button, at the same width, so a
              double click on Customize can't land on anything destructive. */}
          <Button
            variant="outlinePrimary"
            size="toolbar"
            onClick={onExit}
            disabled={saving}
            className="w-37"
          >
            Cancel
          </Button>
        </div>
      </header>

      {/* The page's normal header is a flex column with a 0.75rem gap, and its
          line has a 1rem margin on top of that. */}
      <Separator className="mt-7" />

      {saveError && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {saveError}
        </p>
      )}

      {/* Starts right at the line, so cards scroll up to it through the top
          padding instead of stopping 2.5rem short. The side padding, offset by
          the negative margin, keeps the remove buttons that poke out past
          each card's corner from being clipped. */}
      <div className="-mx-4 min-h-75 flex-1 overflow-y-auto px-4 pt-10 pb-4">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={draft.cards} strategy={rectSortingStrategy}>
            <ul className="grid gap-12.5 md:grid-cols-3">
              {draft.cards.map((card) => (
                <SortableViewCard
                  key={card.id}
                  id={card.id}
                  name={card.chart.name}
                  width={chartWidth(card.chart)}
                  edit={{
                    onEdit: () => setDialogTarget(card.id),
                    onRemove: (event) => {
                      removeButton.current = event.currentTarget;
                      setRemovingId(card.id);
                    },
                    disabled: saving,
                  }}
                />
              ))}
              <AddAnalyticCard
                onClick={() => setDialogTarget("new")}
                disabled={saving}
              />
            </ul>
          </SortableContext>
        </DndContext>
      </div>

      <div className="mt-6 flex justify-end gap-3">
        <Button
          variant="outlinePrimary"
          size="toolbar"
          onClick={onExit}
          disabled={saving}
          className="w-20"
        >
          Cancel
        </Button>
        <Button
          size="toolbar"
          onClick={() => void save()}
          disabled={saving || nameProblem !== null}
          className="w-32.5"
        >
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </div>

      <ConfirmDialog
        open={removedCard !== undefined}
        onOpenChange={(open) => {
          if (!open) setRemovingId(null);
        }}
        onCloseAutoFocus={(event) => {
          // The dialog has no trigger element, so it would drop focus on the page.
          event.preventDefault();
          const opener = removeButton.current;
          (opener?.isConnected ? opener : nameField.current)?.focus();
        }}
        title="Remove analytic?"
        description={
          <>
            <span className="font-semibold">{removedCard?.chart.name}</span>{" "}
            will be taken out of this view when you save your changes.
          </>
        }
        confirmLabel="Remove analytic"
        destructive
        onConfirm={() => {
          if (removedCard) setDraft(removeCard(draft, removedCard.id));
          setRemovingId(null);
        }}
      />

      <DeleteViewDialog
        view={view}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          deleteButton.current?.focus();
        }}
        onDeleted={() => {
          onNotice(`Deleted ${view.name}.`);
          onExit();
        }}
      />

      <AnalyticDialog
        open={dialogTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDialogTarget(null);
        }}
        initialName={editedCard?.chart.name}
        onSave={(name) =>
          setDraft(
            editedCard
              ? renameCard(draft, editedCard.id, name)
              : addCard(draft, placeholderChart(name)),
          )
        }
      />
    </section>
  );
}

/** Styled like the view picker it replaces while customizing. */
function ShareMenu({
  value,
  onChange,
  disabled,
}: {
  value: ViewShareOption;
  onChange: (value: ViewShareOption) => void;
  disabled: boolean;
}) {
  const label = SHARE_OPTIONS.find((o) => o.value === value)?.label;
  return (
    <DropdownMenu>
      <PickerTrigger disabled={disabled} aria-label="Who can see this view">
        {label}
      </PickerTrigger>
      <DropdownMenuContent className={PICKER_CONTENT_CLASS}>
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => onChange(next as ViewShareOption)}
        >
          {SHARE_OPTIONS.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              className={PICKER_ITEM_CLASS}
            >
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// The chart editor modal (#84) will let users pick a chart kind and its
// params. Until then every added analytic is a list-size chart on a made-up
// list, so only the name is meaningful.
function placeholderChart(name: string): ChartDefinition {
  return {
    name,
    chartId: "EMAIL_LIST_SIZE",
    params: {
      emailListId: "placeholder",
      pointInTime: { type: "RELATIVE", anchor: "NOW" },
    },
  };
}

function nameError(name: string): string | null {
  if (cleanName(name)) return null;
  if (name.trim() === "") return "Name required";
  return "Name too long";
}
