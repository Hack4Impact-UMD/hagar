import type { ReactNode } from "react";
import { Button } from "@frontend/components/ui/button.tsx";

/** A centred title, optional explanation and optional button filling the table body. */
export function StateMessage({
  testId,
  title,
  description,
  alert = false,
  children,
}: {
  testId: string;
  title: string;
  description?: string;
  alert?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      role={alert ? "alert" : "status"}
      data-testid={testId}
      className="flex flex-col items-center px-6 pt-16 pb-24 text-center"
    >
      <p className="text-xl leading-normal font-semibold text-[#1F1F1F]">
        {title}
      </p>
      {description ? (
        <p className="mt-2 text-[0.9375rem] text-[#6B6B6B]">{description}</p>
      ) : null}
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}

export function OutlineButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      variant="outline"
      onClick={onClick}
      className="h-9 cursor-pointer rounded-lg border-[#D9D4CE] bg-white px-4 text-[0.8125rem] font-normal text-[#1F1F1F]"
    >
      {children}
    </Button>
  );
}
