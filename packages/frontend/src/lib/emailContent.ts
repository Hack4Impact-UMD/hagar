import { queryOptions } from "@tanstack/react-query";
import { getBlob, ref } from "firebase/storage";
import { storage } from "@frontend/lib/firebase.ts";

/**
 * Loads an email's HTML from Cloud Storage, to show with `<iframe srcDoc>`.
 * Reading the bytes from the browser needs CORS set up on the Storage bucket,
 * as for report downloads: if this fails with a network error, that is the
 * likely cause.
 */
export function emailContentOptions(contentPath: string) {
  return queryOptions({
    queryKey: ["emailContent", contentPath],
    queryFn: async () => {
      const blob = await getBlob(ref(storage, contentPath));
      return blob.text();
    },
    // An email's HTML doesn't change once it has been sent.
    staleTime: Infinity,
  });
}
