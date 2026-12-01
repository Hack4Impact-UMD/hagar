import { CaretDownIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import type { ComponentProps } from "react";
import { DropdownMenuTrigger } from "@frontend/components/ui/dropdown-menu.tsx";

// The pieces the view picker and the share menu have in common, so the two
// dropdowns beside the page title look like one family.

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
