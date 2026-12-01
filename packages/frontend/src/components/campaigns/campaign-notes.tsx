import { MAX_CAMPAIGN_NOTES_LENGTH } from "@repo/common";
import type { Campaign } from "@repo/common";
import { useMutation } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@frontend/components/ui/alert-dialog.tsx";
import { Button } from "@frontend/components/ui/button.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import { queryClient, trpc } from "@frontend/lib/trpc.ts";

const NotesEditor = lazy(async () => {
  const { NotesEditor } =
    await import("@frontend/components/campaigns/notes-editor.tsx");
  return { default: NotesEditor };
});

// Tailwind's `lg` breakpoint, where the notes sit beside the timeline and stick.
const WIDE_SCREEN = "(min-width: 64rem)";
// Matches the section's `top-6`.
const STICKY_TOP_REM = 1.5;
// Matches the page's `pb-10`. A sticky element can't go below the end of its
// grid, so a smaller gap would make the box slide up at the end of the scroll
// by the difference.
const PAGE_BOTTOM_REM = 2.5;
const MIN_BOX_HEIGHT_REM = 12;

const TOO_LONG = `Notes can be at most ${MAX_CAMPAIGN_NOTES_LENGTH.toLocaleString("en-US")} characters.`;

/**
 * The campaign's notes, saved with a button rather than as the user types:
 * every save bumps `updatedAt`, which reorders the campaign list.
 *
 * Mount it with `key={campaign.campaignId}` so moving to another campaign
 * starts from that campaign's notes.
 */
export function CampaignNotes({
  campaign,
  canEdit,
}: {
  campaign: Campaign;
  canEdit: boolean;
}) {
  // `saved` is what the server holds, in the editor's normalized form, so
  // opening the notes without typing never counts as a change.
  const [saved, setSaved] = useState(campaign.notes);
  const [draft, setDraft] = useState(campaign.notes);
  // Set when the editor can't read the notes and shows them as plain text.
  // Saving then would overwrite notes the user never saw, so it's turned off.
  const [unreadable, setUnreadable] = useState(false);
  // MDXEditor only reads its notes when it mounts, so loading newer notes
  // means remounting it under a new key.
  const [editorKey, setEditorKey] = useState(0);
  // The server's notes as of the last time this component looked, to notice
  // when a background refetch brings in someone else's change.
  const [serverNotes, setServerNotes] = useState(campaign.notes);
  // Set when the server's notes changed while the user had unsaved edits.
  const [changedElsewhere, setChangedElsewhere] = useState(false);

  const save = useMutation(
    trpc.campaigns.setNotes.mutationOptions({
      onSuccess: async (updated, { notes }) => {
        const key = trpc.campaigns.get.queryKey({
          campaignId: campaign.campaignId,
        });
        // A fetch started before this save would land after it and put the
        // old notes back on screen.
        await queryClient.cancelQueries({ queryKey: key });
        setSaved(notes);
        setChangedElsewhere(false);
        queryClient.setQueryData(key, updated);
        void queryClient.invalidateQueries(trpc.campaigns.list.queryFilter());
      },
    }),
  );

  const sectionRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // The box fills the screen from wherever it starts down to the bottom edge,
  // so the Save button below it is always in view. It starts level with the
  // chart, so it is shorter there and grows as the page scrolls, until the
  // section sticks and the box reaches its full height.
  useEffect(() => {
    const fit = () => {
      const section = sectionRef.current;
      const box = boxRef.current;
      if (!section || !box) return;
      if (!window.matchMedia(WIDE_SCREEN).matches) {
        box.style.height = "";
        return;
      }
      // The browser measures in pixels, so work in them and convert to rem
      // when setting the height.
      const rem = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      );
      // What the section holds besides the box: the Save row, messages, gaps.
      const rest = section.offsetHeight - box.offsetHeight;
      const top = Math.max(
        section.getBoundingClientRect().top,
        STICKY_TOP_REM * rem,
      );
      const height = window.innerHeight - top - rest - PAGE_BOTTOM_REM * rem;
      box.style.height = `${Math.max(height / rem, MIN_BOX_HEIGHT_REM)}rem`;
    };
    fit();
    // Scroll events don't bubble, but they can be caught in the capture phase.
    // The page scrolls inside the layout, not the window.
    window.addEventListener("scroll", fit, { capture: true, passive: true });
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("scroll", fit, { capture: true });
      window.removeEventListener("resize", fit);
    };
  }, []);

  const tooLong = draft.length > MAX_CAMPAIGN_NOTES_LENGTH;
  const dirty = draft !== saved;

  // Unreadable notes can't be saved, and a read-only editor can't change them,
  // so there's nothing to lose in either case. The browser shows its own
  // prompt for closing the tab.
  const hasUnsavedChanges = canEdit && !unreadable && dirty;
  const blocker = useBlocker({
    shouldBlockFn: () => hasUnsavedChanges,
    enableBeforeUnload: hasUnsavedChanges,
    withResolver: true,
  });

  // Adjusting state during render, rather than in an effect, avoids showing
  // the old notes for a frame.
  if (campaign.notes !== serverNotes) {
    setServerNotes(campaign.notes);
    if (campaign.notes === saved) {
      // Our own save coming back: the editor already shows these notes.
    } else if (dirty) {
      // Keep the user's edits. Saving will replace the other change, so say so.
      setChangedElsewhere(true);
    } else {
      setSaved(campaign.notes);
      setDraft(campaign.notes);
      setUnreadable(false);
      setEditorKey((key) => key + 1);
    }
  }
  const error = tooLong
    ? TOO_LONG
    : save.isError
      ? // The campaign id comes from the URL and is never empty, so the only
        // input the server can reject is the notes' length.
        save.error.data?.code === "BAD_REQUEST"
        ? TOO_LONG
        : save.error.data?.code === "FORBIDDEN"
          ? "You don't have permission to edit these notes."
          : "Couldn't save the notes. Your changes are still here, so try again."
      : null;

  return (
    <section
      ref={sectionRef}
      aria-label="Notes"
      data-testid="campaign-notes"
      // Stays in view while the timeline scrolls past. `self-start` stops the
      // grid from stretching it to the timeline's height, which would leave
      // nothing to stick within.
      className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start"
    >
      {changedElsewhere ? (
        <p
          aria-live="polite"
          data-testid="notes-conflict"
          className="text-muted-foreground text-sm"
        >
          Someone else changed these notes while you were editing. Saving will
          replace their changes with yours.
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          data-testid="notes-error"
          className="text-destructive text-sm"
        >
          {error}
        </p>
      ) : null}
      {/* Sized by the effect above on wide screens; long notes scroll inside
          the editor. */}
      <div
        ref={boxRef}
        className="flex h-96 min-h-48 flex-col rounded-[0.625rem] border border-black/10 bg-card"
      >
        <Suspense fallback={<Skeleton className="h-48 w-full" />}>
          <NotesEditor
            key={editorKey}
            markdown={campaign.notes}
            readOnly={!canEdit}
            onChange={(markdown, normalized) => {
              if (normalized) setSaved(markdown);
              setDraft(markdown);
              // A failed save's message is about text that's now changed.
              if (save.isError) save.reset();
            }}
            onUnreadable={() => setUnreadable(true)}
          />
        </Suspense>
      </div>
      {canEdit && !unreadable ? (
        <div className="flex items-center justify-end gap-3">
          {save.isSuccess && !dirty ? (
            <span
              data-testid="notes-saved"
              className="text-muted-foreground text-sm"
            >
              Saved
            </span>
          ) : null}
          <Button
            data-testid="save-notes"
            disabled={!dirty || tooLong || save.isPending}
            onClick={() =>
              save.mutate({ campaignId: campaign.campaignId, notes: draft })
            }
          >
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      ) : null}
      <AlertDialog
        open={blocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Your notes will not be saved</AlertDialogTitle>
            <AlertDialogDescription>
              If you leave now, the changes you made to these notes will be
              lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(event) => {
                // Radix would also report the dialog closing, which would
                // undo the discard by cancelling the navigation.
                event.preventDefault();
                blocker.proceed?.();
              }}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
