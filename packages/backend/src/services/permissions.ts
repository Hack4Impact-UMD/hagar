import {
  canAssignRole,
  canChangeRegion,
  canEditInRegion,
  canManage,
} from "@repo/common";
import type {
  Actor,
  RegionEditor,
  Target,
  UserRegion,
  UserRole,
} from "@repo/common";
import { TRPCError } from "@trpc/server";

/**
 * Throws unless `actor` may change `target` (see `canManage`). Read both in
 * the same transaction as the write. Otherwise two Global Admins could demote
 * each other at the same moment and leave none.
 */
export function assertCanManage(actor: Actor, target: Target): void {
  if (!canManage(actor, target)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have permission to manage this user.",
    });
  }
}

export function assertCanAssignRole(actor: Actor, role: UserRole): void {
  if (!canAssignRole(actor, role)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `You do not have permission to assign the ${role} role.`,
    });
  }
}

/**
 * Throws unless `actor` may change an email or campaign in `region` (see
 * `canEditInRegion`). Read the region from the document in the same
 * transaction as the write, so a region change can't slip in between.
 */
export function assertCanEditInRegion(
  actor: RegionEditor,
  region: UserRegion,
): void {
  if (!canEditInRegion(actor, region)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You can only change emails and campaigns in your own region.",
    });
  }
}

/** Throws unless `actor` may move an email or campaign to another region. */
export function assertCanChangeRegion(actor: RegionEditor): void {
  if (!canChangeRegion(actor)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only a Global Admin can change an email or campaign's region.",
    });
  }
}
