import type { View } from "@repo/common";
import {
  CaretDownIcon,
  MagnifyingGlassIcon,
  PlusCircleIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { useState } from "react";
import type { ComponentProps } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@frontend/components/ui/dropdown-menu.tsx";
import { ProfileAvatar } from "@frontend/components/profile/ProfileAvatar.tsx";
import { trpc } from "@frontend/lib/trpc.ts";
import { filterViewsByName } from "@frontend/lib/viewSearch.ts";

/** Rows of the dropdowns next to the page title; the check sits at the right. */
export const PICKER_ITEM_CLASS =
  "rounded-none px-3 py-2 text-sm focus:bg-sidebar data-[state=checked]:bg-sidebar [&_svg]:size-5 [&_svg]:text-primary";

/** Matches the trigger's width so the menu reads as one control with it. */
export const PICKER_CONTENT_CLASS =
  "w-(--radix-dropdown-menu-trigger-width) rounded-lg p-0 shadow-lg";

/** The outlined button that opens the view picker and the share menu. */
export function PickerTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof DropdownMenuTrigger>) {
  return (
    <DropdownMenuTrigger
      className={cn(
        "group flex h-8 w-52 items-center justify-center gap-1 rounded-sm border border-primary bg-background px-2.5 text-sm font-medium text-primary transition-colors disabled:opacity-50 data-[state=open]:bg-sidebar-accent",
        className,
      )}
      {...props}
    >
      <span className="truncate">{children}</span>
      <CaretDownIcon
        weight="bold"
        className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-180"
      />
    </DropdownMenuTrigger>
  );
}

type ViewPickerProps = {
  views: View[];
  selectedId: string;
  onSelect: (viewId: string) => void;
  onNewView: () => void;
  disabled?: boolean;
};

export function ViewPicker({
  views,
  selectedId,
  onSelect,
  onNewView,
  disabled,
}: ViewPickerProps) {
  const selected = views.find((v) => v.viewId === selectedId);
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
      <PickerTrigger disabled={disabled} aria-label="Choose a view">
        {selected?.name}
      </PickerTrigger>
      <DropdownMenuContent className={PICKER_CONTENT_CLASS}>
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
                  className="size-4 shrink-0 rounded-full border border-primary group-data-[state=checked]/slide:bg-primary group-data-[state=checked]/slide:shadow-[inset_0_0_0_3px_var(--background)]"
                />
                <SlidingText>{view.name}</SlidingText>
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
          New View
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
      title={user && `${user.firstName} ${user.lastName}`}
      className="ml-auto size-4 shrink-0"
    >
      {user && (
        <ProfileAvatar
          photoPath={user.photoPath}
          firstName={user.firstName}
          lastName={user.lastName}
          className="size-4 text-[7px]"
        />
      )}
    </span>
  );
}

// Slow enough to read the text while it moves.
const SLIDE_PIXELS_PER_SECOND = 90;

/**
 * Text that never widens or wraps its container, so cards and rows keep one
 * height and width. One that doesn't fit fades out at the right edge, and while
 * an ancestor marked `group/slide` is hovered, focused or highlighted it slides left
 * until its end shows, then eases back.
 *
 * The span is a size container, so `100cqw` is the room available and `100%` in
 * a translate is the text's own width. A name that fits gets a positive
 * difference, which `min` turns into no movement.
 *
 * CSS can't turn a distance into a time, so the duration is set from the
 * measured overflow, which makes every name slide at the same speed: a fixed
 * time would send a long title across the page far faster than a short name
 * crosses a card. The way back needs no reading, so it takes half that time.
 */
export function SlidingText({ children }: { children: string }) {
  return (
    <span className="-my-1 block min-w-0 flex-1 py-1 [container-type:inline-size] overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,black_calc(100%-1rem),transparent)] group-hover/slide:[mask-image:none] group-focus-visible/slide:[mask-image:none] group-data-[highlighted]/slide:[mask-image:none]">
      <span
        ref={(inner) => {
          const outer = inner?.parentElement;
          if (!inner || !outer) return;
          const update = () => {
            const overflow = Math.max(0, inner.offsetWidth - outer.clientWidth);
            inner.style.setProperty(
              "--slide-duration",
              `${overflow / SLIDE_PIXELS_PER_SECOND}s`,
            );
          };
          // The room changes with the window and while a menu settles to its
          // width, so it is measured again whenever either box resizes.
          const observer = new ResizeObserver(update);
          observer.observe(inner);
          observer.observe(outer);
          return () => observer.disconnect();
        }}
        className="inline-block transition-transform ease-in-out [transition-duration:calc(var(--slide-duration)*0.5)] group-hover/slide:[transition-duration:var(--slide-duration)] group-hover/slide:[translate:min(0px,calc(100cqw_-_100%))] group-focus-visible/slide:[transition-duration:var(--slide-duration)] group-focus-visible/slide:[translate:min(0px,calc(100cqw_-_100%))] group-data-[highlighted]/slide:[transition-duration:var(--slide-duration)] group-data-[highlighted]/slide:[translate:min(0px,calc(100cqw_-_100%))]"
      >
        {children}
      </span>
    </span>
  );
}
