import { useEffect, useSyncExternalStore } from "react";
import { titleText } from "@frontend/lib/pageTitle.ts";

/*
 * A route's `head` can't see data the page loads for itself, such as a
 * campaign's name. A page like that publishes its title here instead, and the
 * root layout, which is the only thing that writes `document.title`, shows it
 * in place of the route's own title while the page is mounted.
 */

let current: string | undefined;
const listeners = new Set<() => void>();

/** Called with no title to take the published one back. */
function publish(title?: string) {
  current = title;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Titles the tab "<page> – Hagar" once `page` is known, and follows it as it changes. */
export function useDataPageTitle(page: string | undefined) {
  useEffect(() => {
    if (page === undefined) return;
    publish(titleText(page));
    return () => publish();
  }, [page]);
}

/** The title a mounted page published, if any. For the root layout. */
export function usePublishedPageTitle(): string | undefined {
  return useSyncExternalStore(subscribe, () => current);
}
