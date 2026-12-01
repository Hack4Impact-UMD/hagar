import { type } from "arktype";

/**
 * An id a client may send for a Firestore document. Firestore throws on an id
 * with a `/`, on `.` and `..`, and on `__name__`, which would reach the caller
 * as a server error instead of "not found". The 128-character cap also fits the
 * folder segment in `reportPath`.
 */
export const firestoreDocId = type(
  new RegExp(`^(?!\\.{1,2}$)(?!__.*__$)[^/]{1,128}$`),
);
