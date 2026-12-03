import type { ReactNode } from "react";
import {
  OutlineButton,
  StateMessage,
} from "@frontend/components/list/list-states.tsx";

export function CampaignListError({ onRetry }: { onRetry: () => void }) {
  return (
    <StateMessage
      testId="campaign-list-error"
      title="Couldn't load campaigns"
      description="Something went wrong. Please try again."
      alert
    >
      <OutlineButton onClick={onRetry}>Try again</OutlineButton>
    </StateMessage>
  );
}

/** `action` is the Add campaign button, left out for Viewers. */
export function CampaignListEmpty({ action }: { action?: ReactNode }) {
  return (
    <StateMessage
      testId="campaign-list-empty"
      title="No campaigns yet"
      description="Campaigns you add will show up here."
    >
      {action}
    </StateMessage>
  );
}

export function CampaignListNoMatches({ onClear }: { onClear: () => void }) {
  return (
    <StateMessage
      testId="campaign-list-no-matches"
      title="No campaigns match these filters"
      description="Try removing a filter or widening the date range."
    >
      <OutlineButton onClick={onClear}>Clear all filters</OutlineButton>
    </StateMessage>
  );
}
