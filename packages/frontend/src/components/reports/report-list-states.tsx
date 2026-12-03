import {
  OutlineButton,
  StateMessage,
} from "@frontend/components/list/list-states.tsx";

export function ReportListError({ onRetry }: { onRetry: () => void }) {
  return (
    <StateMessage
      testId="report-list-error"
      title="Couldn't load reports"
      description="Something went wrong. Please try again."
      alert
    >
      <OutlineButton onClick={onRetry}>Try again</OutlineButton>
    </StateMessage>
  );
}

export function ReportListEmpty() {
  return (
    <StateMessage
      testId="report-list-empty"
      title="No reports yet"
      description="Reports you create will show up here."
    />
  );
}

export function ReportListNoMatches({ onClear }: { onClear: () => void }) {
  return (
    <StateMessage
      testId="report-list-no-matches"
      title="No reports match these filters"
      description="Try removing a filter or widening the date range."
    >
      <OutlineButton onClick={onClear}>Clear all filters</OutlineButton>
    </StateMessage>
  );
}
