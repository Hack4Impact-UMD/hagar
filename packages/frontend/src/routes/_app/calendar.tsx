import { createFileRoute, Link } from "@tanstack/react-router";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
// import { AppSidebar } from "@frontend/components/app-sidebar.tsx";

export const Route = createFileRoute("/_app/calendar")({
  head: () => pageTitle("Calendar"),
  component: Calendar,
});

function Calendar() {
  return (
    <main className="flex flex-col gap-4 px-8 pt-10 pb-6 md:px-14">
      <h1 data-testid="calendar">Calendar</h1>
      <p>Placeholder for the calendar.</p>
      <Link to="/" className="underline">
        Back to homepage
      </Link>
    </main>
  );
}
