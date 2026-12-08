import type {
  EmailCampaignRecord,
  UpdateEmailCampaignInput,
} from "@repo/common";
import { useMutation } from "@tanstack/react-query";
import type { EmailEdits } from "@frontend/components/emails/edit-email-dialog.tsx";
import { queryClient, trpc } from "@frontend/lib/trpc.ts";

/**
 * The procedure replaces every detail it's given, so edits to one or two
 * fields are laid over the email's current details. An edit that sets a field
 * to `undefined` clears it.
 */
function updateInput(
  email: EmailCampaignRecord,
  edits: Partial<EmailEdits>,
): UpdateEmailCampaignInput {
  const next = { ...email, ...edits };
  return {
    emailCampaignId: email.emailCampaignId,
    region: next.region,
    ...(next.sentAt === undefined ? {} : { sentAt: next.sentAt }),
    ...(next.sent === undefined ? {} : { sent: next.sent }),
    utmCodes: next.utmCodes,
    notes: next.notes,
    ...(edits.counts ? { counts: edits.counts } : {}),
  };
}

/**
 * Other loaded data is built from emails: the pickers' summaries and the
 * charts' numbers. They're marked stale so they refetch when next shown.
 */
function invalidateDerivedData() {
  void queryClient.invalidateQueries({
    queryKey: trpc.emails.campaigns.pathKey(),
  });
  void queryClient.invalidateQueries({ queryKey: trpc.charts.pathKey() });
}

/**
 * Saves edits to an email. Resolves once they're stored and rejects if they
 * couldn't be, so callers can keep their form open. Every loaded copy of the
 * email is replaced with the saved one, which carries any new snapshot.
 */
export function useUpdateEmail() {
  const update = useMutation(
    trpc.emails.update.mutationOptions({
      onSuccess: (saved) => {
        queryClient.setQueryData(
          trpc.emails.get.queryKey({ emailCampaignId: saved.emailCampaignId }),
          saved,
        );
        queryClient.setQueryData(trpc.emails.list.queryKey(), (prev) =>
          prev?.map((other) =>
            other.emailCampaignId === saved.emailCampaignId ? saved : other,
          ),
        );
        invalidateDerivedData();
      },
    }),
  );
  return (email: EmailCampaignRecord, edits: Partial<EmailEdits>) =>
    update.mutateAsync(updateInput(email, edits));
}
