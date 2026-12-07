import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import {
  EmailCard,
  EmailCardTitle,
} from "@frontend/components/emails/email-card.tsx";
import { Button } from "@frontend/components/ui/button.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import { emailContentOptions } from "@frontend/lib/emailContent.ts";

/** The email as recipients saw it, from the HTML stored at `contentPath`. */
export function EmailPreview({
  name,
  contentPath,
  className,
}: {
  name: string;
  contentPath: string;
  className?: string;
}) {
  const content = useQuery(emailContentOptions(contentPath));

  return (
    <EmailCard
      data-testid="email-preview"
      // Stacked, the card has a fixed height. Side by side, it stretches to
      // match the cards beside it.
      className={cn("flex h-[40rem] flex-col gap-5 xl:h-auto", className)}
    >
      <EmailCardTitle>Email Preview</EmailCardTitle>
      {content.isPending ? (
        <Skeleton className="min-h-0 flex-1" />
      ) : content.isError ? (
        <div
          role="alert"
          data-testid="email-preview-error"
          className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-3 text-center"
        >
          <p>Couldn&apos;t load this email&apos;s content.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void content.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : (
        <iframe
          title={`Preview of ${name}`}
          // Links open in a new tab, so clicking one doesn't replace the
          // preview with a site that may refuse to be framed. A leading
          // `<base>` is parsed into the document's head.
          srcDoc={`<base target="_blank">${content.data}`}
          // Scripts stay blocked and the email gets an opaque origin, so its
          // HTML can't touch this page or the user's session. Popups are
          // allowed only so links can open, and escape the sandbox so the
          // linked site loads normally.
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          className="min-h-0 w-full flex-1 rounded-lg border"
        />
      )}
    </EmailCard>
  );
}
