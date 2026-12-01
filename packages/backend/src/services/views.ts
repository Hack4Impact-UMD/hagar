import {
  MAX_VIEW_NAME_LENGTH,
  canDeleteView,
  canEditView,
  canSeeView,
  canShareView,
  nowUtc,
  reportFolder,
  storedView,
} from "@repo/common";
import type {
  ActiveUserProfile,
  CopyViewInput,
  CreateViewInput,
  DeleteViewInput,
  GetViewInput,
  SetViewShareOptionInput,
  StoredView,
  UpdateViewInput,
  View,
} from "@repo/common";
import { TRPCError } from "@trpc/server";
import { getStorage } from "firebase-admin/storage";
import type {
  QueryDocumentSnapshot,
  Firestore,
} from "firebase-admin/firestore";

export const COLLECTION = "views";

// Drops any stray fields in the document so they never reach the client.
export const parseStoredView = storedView.onUndeclaredKey("delete");

/** Turns a `views/{id}` document into the shape procedures return. */
export function toView(id: string, data: unknown): View {
  return { viewId: id, ...parseStoredView.assert(data) };
}

/**
 * Thrown for a view that does not exist and for one the caller may not see.
 * The two look the same, so nobody can tell whether a private view exists.
 */
export function viewNotFound(): TRPCError {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "That view does not exist.",
  });
}

/** Throws `NOT_FOUND` unless `actor` may see `stored`. */
export function assertCanSeeView(
  actor: ActiveUserProfile,
  stored: StoredView,
): void {
  if (!canSeeView(actor, stored)) throw viewNotFound();
}

/**
 * Throws `FORBIDDEN` unless `actor` may edit `stored`. Call
 * `assertCanSeeView` first, so a view the caller can't see is `NOT_FOUND`.
 */
export function assertCanEditView(
  actor: ActiveUserProfile,
  stored: StoredView,
): void {
  if (!canEditView(actor, stored)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have permission to edit this view.",
    });
  }
}

/** Throws `FORBIDDEN` unless `actor` may change who `stored` is shared with. */
export function assertCanShareView(
  actor: ActiveUserProfile,
  stored: StoredView,
): void {
  if (!canShareView(actor, stored)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only the author can change who a view is shared with.",
    });
  }
}

/** Throws `FORBIDDEN` unless `actor` may delete `stored`. */
export function assertCanDeleteView(
  actor: ActiveUserProfile,
  stored: StoredView,
): void {
  if (!canDeleteView(actor, stored)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only the author or a Global Admin can delete a view.",
    });
  }
}

/**
 * Throws `NOT_FOUND` if `viewId` contains "/" because .doc() reads the argument as a path
 * and it should be a single document name, not a path into another collection or subcollection.
 */
export function assertValidViewId(viewId: string): void {
  if (viewId.includes("/")) throw viewNotFound();
}

/**
 * Lists every view `actor` can see: their own, and everyone else's that are
 * shared. A Global Admin sees every view. Most recently updated first. No
 * pagination.
 */
export async function listViews(
  db: Firestore,
  actor: ActiveUserProfile,
): Promise<View[]> {
  const views = db.collection(COLLECTION);

  let docs: QueryDocumentSnapshot[];
  if (actor.role === "Global Admin") {
    const snapshots = await views.orderBy("updatedAt", "desc").get();
    docs = snapshots.docs;
  } else {
    const [mine, shared] = await Promise.all([
      views
        .where("authorUid", "==", actor.uid)
        .orderBy("updatedAt", "desc")
        .get(),
      views
        .where("shareOption", "in", ["ANYONE_VIEW", "ANYONE_EDIT"])
        .orderBy("updatedAt", "desc")
        .get(),
    ]);
    const idMapping = new Map<string, QueryDocumentSnapshot>();
    for (const doc of [...mine.docs, ...shared.docs]) {
      idMapping.set(doc.id, doc);
    }
    docs = [...idMapping.values()];
  }

  // The queries already narrow to visible views. Checking again means a query
  // that is later widened cannot leak a private view.
  const results = docs
    .map((doc) => toView(doc.id, doc.data()))
    .filter((view) => canSeeView(actor, view));
  results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return results;
}

/** Returns one view, or throws `NOT_FOUND` if it is missing or not visible. */
export async function getView(
  db: Firestore,
  actor: ActiveUserProfile,
  input: GetViewInput,
): Promise<View> {
  assertValidViewId(input.viewId);
  const entry = await db.collection(COLLECTION).doc(input.viewId).get();
  if (!entry.exists) throw viewNotFound();

  const view = toView(entry.id, entry.data());
  assertCanSeeView(actor, view);
  return view;
}

/**
 * Creates a view owned by `actor`. It starts private with no charts unless the
 * input says otherwise. Anyone may, Viewers included.
 */
export async function createView(
  db: Firestore,
  actor: ActiveUserProfile,
  input: CreateViewInput,
): Promise<View> {
  const ref = db.collection(COLLECTION).doc();
  const stored: StoredView = {
    name: input.name,
    authorUid: actor.uid,
    shareOption: input.shareOption ?? "PRIVATE",
    charts: input.charts ?? [],
    updatedAt: nowUtc(),
  };
  // `create` fails on an id clash instead of overwriting an existing view.
  await ref.create(stored);
  return toView(ref.id, stored);
}

/**
 * Makes a copy of a view the actor can see, owned by the actor. The copy is
 * named "Copy of <name>", has the same charts, and starts private whatever the
 * original's share option is. Anyone may, Viewers included.
 */
export function copyView(
  db: Firestore,
  actor: ActiveUserProfile,
  input: CopyViewInput,
): Promise<View> {
  // A transaction keeps the copy from reading a view the author has just made
  // private.
  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(db.collection(COLLECTION).doc(input.viewId));
    if (!snapshot.exists) throw viewNotFound();
    const original = parseStoredView.assert(snapshot.data());
    assertCanSeeView(actor, original);

    // The limit counts UTF-16 units, so the cut can land between the two halves
    // of an emoji. A lone leading half is not valid Unicode and is lost when
    // stored as UTF-8, so it is dropped too.
    let name = `Copy of ${original.name}`.slice(0, MAX_VIEW_NAME_LENGTH);
    if (/[\uD800-\uDBFF]$/.test(name)) name = name.slice(0, -1);

    const ref = db.collection(COLLECTION).doc();
    const copy: StoredView = {
      name,
      authorUid: actor.uid,
      // A copy never inherits the original's sharing.
      shareOption: "PRIVATE",
      charts: original.charts,
      updatedAt: nowUtc(),
    };
    tx.create(ref, copy);
    return toView(ref.id, copy);
  });
}

/**
 * Changes a view's name and/or charts. Allowed for its author, or for any
 * non-Viewer when it is shared as `ANYONE_EDIT`. A Viewer can edit only
 * their own views.
 */
export function updateView(
  db: Firestore,
  actor: ActiveUserProfile,
  input: UpdateViewInput,
): Promise<View> {
  return db.runTransaction(async (tx) => {
    assertValidViewId(input.viewId);
    const ref = db.collection(COLLECTION).doc(input.viewId);
    const snap = await tx.get(ref);
    if (!snap.exists) throw viewNotFound();
    const view = toView(snap.id, snap.data());

    assertCanSeeView(actor, view);
    assertCanEditView(actor, view);

    const changes: { name?: string; charts?: StoredView["charts"] } = {};
    if (input.name !== undefined) changes.name = input.name;
    if (input.charts !== undefined) changes.charts = input.charts;

    const updatedAt = nowUtc();
    tx.update(ref, { ...changes, updatedAt });

    return toView(ref.id, { ...view, ...changes, updatedAt });
  });
}

// The collection `services/reports.ts` stores reports in. It is written out here
// because importing it would make the two services import each other.
const REPORTS_COLLECTION = "reports";

/**
 * Deletes a view along with every report taken from it: the report records, and
 * afterwards their PDFs. Only the author or a Global Admin may.
 *
 * The records go in the same transaction as the view, so a failure leaves both
 * or neither. The PDFs can't join a transaction. If removing them fails, the
 * view and its reports are still gone and the files are only left unreachable,
 * so the failure is logged instead of failing a delete that already happened.
 */
export async function deleteView(
  db: Firestore,
  actor: ActiveUserProfile,
  input: DeleteViewInput,
): Promise<void> {
  // A transaction makes the permission check use the view as it is when deleted.
  await db.runTransaction(async (tx) => {
    assertValidViewId(input.viewId);
    const ref = db.collection(COLLECTION).doc(input.viewId);
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) throw viewNotFound();
    const stored = parseStoredView.assert(snapshot.data());
    // Seeing comes first so a private view reads as missing, not forbidden.
    assertCanSeeView(actor, stored);
    assertCanDeleteView(actor, stored);

    // Reads must come before writes in a transaction.
    const reports = await tx.get(
      db.collection(REPORTS_COLLECTION).where("viewId", "==", input.viewId),
    );
    for (const report of reports.docs) tx.delete(report.ref);
    tx.delete(ref);
  });

  try {
    await getStorage()
      .bucket()
      .deleteFiles({ prefix: reportFolder(input.viewId) });
  } catch (error) {
    console.error(
      `Couldn't delete the report PDFs of view ${input.viewId}.`,
      error,
    );
  }
}

/** Changes who a view is shared with. Only its author may. */
export function setViewShareOption(
  db: Firestore,
  actor: ActiveUserProfile,
  input: SetViewShareOptionInput,
): Promise<View> {
  // A transaction makes the author check use the view as it is when written.
  return db.runTransaction(async (tx) => {
    const ref = db.collection(COLLECTION).doc(input.viewId);
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) throw viewNotFound();
    const stored = parseStoredView.assert(snapshot.data());
    // Seeing comes first so a private view reads as missing, not forbidden.
    assertCanSeeView(actor, stored);
    assertCanShareView(actor, stored);

    // Saving the same option again still counts as an update.
    const changes = { shareOption: input.shareOption, updatedAt: nowUtc() };
    tx.update(ref, changes);
    return toView(ref.id, { ...stored, ...changes });
  });
}
