import { MAX_USER_INFO } from "@repo/common";
import type { UserInfo } from "@repo/common";
import { useQueries } from "@tanstack/react-query";
import { trpc } from "@frontend/lib/trpc.ts";

export function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    result.push(items.slice(start, start + size));
  }
  return result;
}

/**
 * Looks up users by uid. `users.info` takes at most MAX_USER_INFO ids per
 * call, so bigger lists are split across several queries. Users it can't find
 * are left out of the map.
 */
export function useUserInfo(uids: readonly string[]) {
  return useQueries({
    queries: chunks([...new Set(uids)], MAX_USER_INFO).map((batch) =>
      trpc.users.info.queryOptions({ uids: batch }),
    ),
    combine: (results) =>
      new Map<string, UserInfo>(
        results.flatMap((result) =>
          (result.data ?? []).map((user) => [user.uid, user]),
        ),
      ),
  });
}
