/** For emails whose platform reports no stats, such as Virtuous. */
export function NoEmailStats() {
  return (
    <p data-testid="email-no-stats" className="text-muted-foreground mt-6">
      This email&apos;s platform doesn&apos;t report stats.
    </p>
  );
}
