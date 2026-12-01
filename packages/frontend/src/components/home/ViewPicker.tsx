import type { View } from "@repo/common";
import {
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusCircleIcon,
} from "@phosphor-icons/react";
import { canEditView } from "@repo/common";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactElement } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@frontend/components/ui/dropdown-menu.tsx";
import { PICKER_ITEM_CLASS } from "@frontend/components/home/PickerMenu.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@frontend/components/ui/tooltip.tsx";
import { SlidingText } from "@frontend/components/home/SlidingText.tsx";
import { ProfileAvatar } from "@frontend/components/profile/ProfileAvatar.tsx";
import { trpc } from "@frontend/lib/trpc.ts";
import { filterViewsByName } from "@frontend/lib/viewSearch.ts";

type ViewPickerProps = {
  views: View[];
  selectedId: string;
  /** Who is looking, to mark the views they can edit. Unmarked until known. */
  user: Parameters<typeof canEditView>[0] | undefined;
  onSelect: (viewId: string) => void;
  onNewView: () => void;
  disabled?: boolean;
  /** The button that opens the menu. It gets the menu's ARIA attributes. */
  children: ReactElement;
};

export function ViewPicker({
  views,
  selectedId,
  user,
  onSelect,
  onNewView,
  disabled,
  children,
}: ViewPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const shown = filterViewsByName(views, query, Infinity);

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <DropdownMenuTrigger asChild disabled={disabled}>
        {children}
      </DropdownMenuTrigger>
      {/* A fixed width, since the trigger is as wide as the view's name. */}
      <DropdownMenuContent
        align="start"
        className="w-96 rounded-lg p-0 shadow-lg"
      >
        <label className="m-2 flex items-center gap-2 rounded-md border px-2.5 py-1.5">
          <MagnifyingGlassIcon aria-hidden="true" className="size-4 shrink-0" />
          <input
            // The menu focuses itself right after it mounts, which would leave
            // nowhere to type. Waiting a frame lets the search field have it.
            ref={(el) => {
              if (el) requestAnimationFrame(() => el.focus());
            }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search views"
            // The menu jumps to the row starting with a typed letter, which
            // would pull focus out of this field, so keys stay here. Escape
            // still closes the menu. The menu only moves focus on ArrowDown
            // when it has focus itself, not a field inside it, so that move is
            // made here.
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                e.currentTarget
                  .closest<HTMLElement>('[role="menu"]')
                  ?.querySelector<HTMLElement>('[role="menuitemradio"]')
                  ?.focus();
              } else if (e.key !== "Escape") {
                e.stopPropagation();
              }
            }}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-foreground"
          />
        </label>
        <div className="max-h-60 overflow-y-auto">
          <DropdownMenuRadioGroup value={selectedId} onValueChange={onSelect}>
            {shown.map((view) => (
              <DropdownMenuRadioItem
                key={view.viewId}
                value={view.viewId}
                // The radio circle is drawn here, so the menu item's own check
                // mark at the right is hidden.
                className={`${PICKER_ITEM_CLASS} group/slide gap-2.5 pl-3 [&>[data-slot=dropdown-menu-radio-item-indicator]]:hidden`}
              >
                <span
                  aria-hidden="true"
                  className="size-4 shrink-0 rounded-full border border-primary group-data-[state=checked]/slide:bg-primary group-data-[state=checked]/slide:shadow-[inset_0_0_0_0.1875rem_var(--background)]"
                />
                <SlidingText>{view.name}</SlidingText>
                {user && canEditView(user, view) && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="shrink-0">
                        <PencilSimpleIcon
                          aria-label="You have permission to edit this view"
                          className="size-4!"
                        />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={6}>
                      You have permission to edit this view.
                    </TooltipContent>
                  </Tooltip>
                )}
                <Author uid={view.authorUid} />
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          {shown.length === 0 && (
            <p className="px-3 py-2 text-sm text-muted-foreground">
              No views found
            </p>
          )}
        </div>
        <DropdownMenuSeparator className="mx-0 my-0" />
        <DropdownMenuItem
          onSelect={onNewView}
          className={`${PICKER_ITEM_CLASS} justify-between text-primary focus:text-primary`}
        >
          New view
          <PlusCircleIcon className="size-4 text-primary" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Who made the view. The lookup waits until the row is on screen, so a long
 * list only loads the authors being looked at, and not at all while the menu
 * is closed. Nothing shows until their details have loaded.
 */
function Author({ uid }: { uid: string }) {
  const [visible, setVisible] = useState(false);
  const info = useQuery({
    ...trpc.users.info.queryOptions({ uids: [uid] }),
    enabled: visible,
  });
  const user = info.data?.[0];

  return (
    // Held closed until the author has loaded, so there is never an empty bubble.
    <Tooltip open={user ? undefined : false}>
      <TooltipTrigger asChild>
        <span
          ref={(el) => {
            if (!el || visible) return;
            // Rows scrolled out of the list's clipped area don't count as visible.
            const observer = new IntersectionObserver(([entry]) => {
              if (entry?.isIntersecting) {
                setVisible(true);
                observer.disconnect();
              }
            });
            observer.observe(el);
            return () => observer.disconnect();
          }}
          className="size-4 shrink-0"
        >
          {user && (
            <ProfileAvatar
              photoPath={user.photoPath}
              firstName={user.firstName}
              lastName={user.lastName}
              className="size-4 text-[0.4375rem]"
            />
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>
        Made by {user?.firstName} {user?.lastName}
      </TooltipContent>
    </Tooltip>
  );
}
