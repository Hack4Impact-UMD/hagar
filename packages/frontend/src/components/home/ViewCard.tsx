import {
  DotsSixVerticalIcon,
  PencilSimpleIcon,
  PlusCircleIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { chartWidth } from "@repo/common";
import type { ChartDefinition, ChartWidth } from "@repo/common";
import { cn } from "cn";
import type { ComponentProps, MouseEvent } from "react";
import { ChartBody } from "@frontend/components/charts/ChartCard.tsx";
import { SlidingText } from "@frontend/components/home/SlidingText.tsx";

/** What a card needs while its view is being customized. */
type EditControls = {
  onEdit: () => void;
  onRemove: (event: MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  /** Spread onto the drag handle; the handle is the only place a drag starts. */
  handleProps?: ComponentProps<"button">;
};

type ViewCardProps = {
  chart: ChartDefinition;
  /** Pass this while customizing to show the handle, caption and remove button. */
  edit?: EditControls;
  /** Lifts the card above its neighbours while it is being dragged. */
  dragging?: boolean;
  ref?: ComponentProps<"li">["ref"];
  style?: ComponentProps<"li">["style"];
};

// Written out in full so Tailwind finds the classes.
const COLUMN_SPAN: Record<ChartWidth, string> = {
  1: "md:col-span-1",
  2: "md:col-span-2",
  3: "md:col-span-3",
};

/**
 * One analytic in a view, spanning as many grid columns as its chart kind is
 * wide.
 */
export function ViewCard({ chart, edit, dragging, ref, style }: ViewCardProps) {
  const { name } = chart;
  return (
    <li
      ref={ref}
      style={style}
      className={cn(
        "relative flex h-67.5 flex-col gap-4 rounded-lg border border-field-border bg-background px-4.25 py-3.75 shadow-card",
        COLUMN_SPAN[chartWidth(chart)],
        dragging && "z-10 shadow-xl",
      )}
    >
      {edit ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={`Reorder ${name}`}
            disabled={edit.disabled}
            {...edit.handleProps}
            className="flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm bg-primary text-primary-foreground active:cursor-grabbing disabled:cursor-default disabled:opacity-50"
          >
            <DotsSixVerticalIcon weight="bold" className="size-4 shrink-0" />
          </button>
          <h2 className="min-w-0 flex-1">
            <button
              type="button"
              aria-label={`Edit ${name}`}
              onClick={edit.onEdit}
              disabled={edit.disabled}
              className="group/slide flex h-6 w-full items-center gap-1 rounded-[0.625rem] border border-border pr-1 pl-2 text-left hover:bg-muted disabled:opacity-50"
            >
              <span className="min-w-0 flex-1 text-sm leading-none">
                <SlidingText>{name}</SlidingText>
              </span>
              <PencilSimpleIcon
                aria-hidden="true"
                className="size-4 shrink-0"
              />
            </button>
          </h2>
        </div>
      ) : (
        <h2 className="group/slide text-base">
          <SlidingText>{name}</SlidingText>
        </h2>
      )}
      <div className="flex min-h-0 flex-1 flex-col">
        <ChartBody chart={chart} />
      </div>

      {/* Sits on the card's top-right corner, half outside the border. The
          white background hides the border line behind the icon. */}
      {edit && (
        <button
          type="button"
          aria-label={`Remove ${name}`}
          onClick={edit.onRemove}
          disabled={edit.disabled}
          className="absolute -top-4 -right-4 rounded-full bg-background hover:text-destructive disabled:opacity-50"
        >
          <XCircleIcon aria-hidden="true" size={36} />
        </button>
      )}
    </li>
  );
}

/** A card that can be dragged to a new place by its handle while customizing. */
export function SortableViewCard({
  id,
  edit,
  ...props
}: Omit<ViewCardProps, "edit" | "ref" | "style" | "dragging"> & {
  id: string;
  edit: Omit<EditControls, "handleProps">;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: edit.disabled });

  return (
    <ViewCard
      {...props}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      dragging={isDragging}
      edit={{
        ...edit,
        handleProps: { ref: setActivatorNodeRef, ...attributes, ...listeners },
      }}
    />
  );
}

/** The dashed tile that sits after the last card and adds a new analytic. */
export function AddAnalyticCard({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="flex h-67.5 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary bg-sidebar text-sm font-bold text-primary hover:brightness-95 disabled:opacity-50"
      >
        <PlusCircleIcon aria-hidden="true" size={48} />
        Add analytic
      </button>
    </li>
  );
}
