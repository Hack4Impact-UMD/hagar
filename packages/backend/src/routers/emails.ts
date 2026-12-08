import {
  getEmailCampaignInput,
  listEmailCampaignsInput,
  updateEmailCampaignInput,
} from "@repo/common";
import {
  activeProcedure,
  editorProcedure,
  router,
} from "@backend/trpc/init.ts";
import {
  getEmailCampaign,
  listAllEmailCampaigns,
  listEmailCampaigns,
  listEmailLists,
  updateEmailCampaign,
} from "@backend/services/emails.ts";

// Viewers build their own views too, so any approved user can list emails.
// Only editors can change them.
export const emailsRouter = router({
  campaigns: activeProcedure
    .input(listEmailCampaignsInput)
    .query(({ ctx, input }) => listEmailCampaigns(ctx.db, ctx.profile, input)),

  get: activeProcedure
    .input(getEmailCampaignInput)
    .query(({ ctx, input }) => getEmailCampaign(ctx.db, ctx.profile, input)),

  lists: activeProcedure.query(({ ctx }) =>
    listEmailLists(ctx.db, ctx.profile),
  ),

  list: activeProcedure.query(({ ctx }) =>
    listAllEmailCampaigns(ctx.db, ctx.profile),
  ),

  update: editorProcedure
    .input(updateEmailCampaignInput)
    .mutation(({ ctx, input }) =>
      updateEmailCampaign(ctx.db, ctx.profile, input),
    ),
});
