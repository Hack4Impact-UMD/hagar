import type { ComponentProps } from "react";
import { cn } from "cn";

/** The rounded, bordered panel each section of the email page sits in. */
export function EmailCard({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "bg-card rounded-[1.25rem] border border-black/20 px-6 py-7",
        className,
      )}
      {...props}
    />
  );
}

export function EmailCardTitle({
  className,
  children,
  ...props
}: ComponentProps<"h2">) {
  return (
    <h2 className={cn("text-xl leading-none font-bold", className)} {...props}>
      {children}
    </h2>
  );
}
