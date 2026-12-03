const RESULT_LIMIT = 8;

/**
 * Filters views the caller can already see. The backend has no search option,
 * so the pages do this themselves and keep the list's order. The report
 * preview's combobox shows a short list; a dropdown that scrolls passes
 * `Infinity` so no view is out of reach.
 */
export function filterViewsByName<T extends { name: string }>(
  views: readonly T[],
  query: string,
  limit = RESULT_LIMIT,
): T[] {
  const needle = query.trim().toLocaleLowerCase();
  const matched = needle
    ? views.filter((view) => view.name.toLocaleLowerCase().includes(needle))
    : [...views];
  return matched.slice(0, limit);
}
