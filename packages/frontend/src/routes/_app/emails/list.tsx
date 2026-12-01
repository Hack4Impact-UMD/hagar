import { createFileRoute, Link } from "@tanstack/react-router";
import { pageTitle } from "@frontend/lib/pageTitle.ts";

export const Route = createFileRoute("/_app/emails/list")({
  head: () => pageTitle("Emails"),
  component: Emails,
});

function Emails() {
  return (
    <main className="flex flex-col gap-4 p-6">
      <h1 data-testid="campaigns">Campaigns</h1>
      <p>Placeholder for campaigns.</p>
      <Link to="/" className="underline">
        Back to homepage
      </Link>
    </main>
  );
}
