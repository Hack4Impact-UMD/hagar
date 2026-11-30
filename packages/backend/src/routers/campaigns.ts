import {
  createCampaignInput,
  getCampaignInput,
  linkedItemInput,
  setCampaignNotesInput,
  utmCodeInput,
  updateCampaignInput,
} from "@repo/common";
import {
  activeProcedure,
  editorProcedure,
  router,
} from "@backend/trpc/init.ts";
import {
  addLinkedItem,
  addUtmCode,
  createCampaign,
  deleteCampaign,
  getCampaign,
  listCampaigns,
  removeLinkedItem,
  removeUtmCode,
  setCampaignNotes,
  updateCampaign,
} from "@backend/services/campaigns.ts";

// Viewers can read campaigns but not change them.
export const campaignsRouter = router({
  list: activeProcedure.query(({ ctx }) => listCampaigns(ctx.db, ctx.profile)),

  get: activeProcedure
    .input(getCampaignInput)
    .query(({ ctx, input }) => getCampaign(ctx.db, ctx.profile, input)),

  create: editorProcedure
    .input(createCampaignInput)
    .mutation(({ ctx, input }) => createCampaign(ctx.db, ctx.profile, input)),

  delete: editorProcedure
    .input(getCampaignInput)
    .mutation(({ ctx, input }) => deleteCampaign(ctx.db, ctx.profile, input)),

  update: editorProcedure
    .input(updateCampaignInput)
    .mutation(({ ctx, input }) => updateCampaign(ctx.db, ctx.profile, input)),

  setNotes: editorProcedure
    .input(setCampaignNotesInput)
    .mutation(({ ctx, input }) => setCampaignNotes(ctx.db, ctx.profile, input)),

  addLinkedItem: editorProcedure
    .input(linkedItemInput)
    .mutation(({ ctx, input }) => addLinkedItem(ctx.db, ctx.profile, input)),

  removeLinkedItem: editorProcedure
    .input(linkedItemInput)
    .mutation(({ ctx, input }) => removeLinkedItem(ctx.db, ctx.profile, input)),

  addUtmCode: editorProcedure
    .input(utmCodeInput)
    .mutation(({ ctx, input }) => addUtmCode(ctx.db, ctx.profile, input)),

  removeUtmCode: editorProcedure
    .input(utmCodeInput)
    .mutation(({ ctx, input }) => removeUtmCode(ctx.db, ctx.profile, input)),
});
