import { TRPCClientError } from "@trpc/client";

export function failureMessage(error: unknown): string {
  switch (trpcCode(error)) {
    case "NOT_FOUND":
      return "That view does not exist.";
    case "PAYLOAD_TOO_LARGE":
      return "This report is too large to save.";
    case "NOT_IMPLEMENTED":
      return "This is not available yet.";
    default:
      return error instanceof Error ? error.message : "Something went wrong.";
  }
}

export function trpcCode(error: unknown): string | undefined {
  return error instanceof TRPCClientError ? error.data?.code : undefined;
}
