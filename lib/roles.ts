import type { StaffDuty, UserRole } from "./types";

/**
 * Permission rules shared by the API and the UI. Every check is an allow-list, so a role
 * that is unknown or added later starts with no access.
 *
 * "referee" (staff) and "pending" (general user) keep their original stored ids.
 */
export const ROLE_LABELS: Record<UserRole, string> = {
  superadmin: "Superadmin",
  admin: "Admin จัดการแข่ง",
  referee: "เจ้าหน้าที่",
  manager: "ผู้จัดการทีม",
  pending: "ผู้ใช้ทั่วไป",
};

export const STAFF_DUTY_LABELS: Record<StaffDuty, string> = {
  manager: "ผู้จัดการทีม",
  referee: "กรรมการสนาม (นักศึกษา)",
  team_check: "เจ้าหน้าที่ตรวจสอบทีม",
};

type MaybeRole = UserRole | null | undefined;

export function isAdmin(role: MaybeRole): boolean {
  return role === "superadmin" || role === "admin";
}

/** Tournament staff: scoring, athlete check-in and appointing team managers. */
export function isStaff(role: MaybeRole): boolean {
  return isAdmin(role) || role === "referee";
}

/** Roles each level may grant. Superadmin is never granted here: it comes from SUPERADMIN_ACCOUNTS. */
const ASSIGNABLE: Partial<Record<UserRole, UserRole[]>> = {
  superadmin: ["admin", "referee", "manager", "pending"],
  admin: ["referee", "manager", "pending"],
  referee: ["manager", "pending"],
};

export function assignableRoles(actor: MaybeRole): UserRole[] {
  return (actor && ASSIGNABLE[actor]) || [];
}

/** You can only manage accounts whose current role you could have granted. */
export function canManageRole(actor: MaybeRole, target: UserRole): boolean {
  return assignableRoles(actor).includes(target);
}

/** Staff may approve team managers; staff applications are for admins only. */
export function canDecideRequest(actor: MaybeRole, duty: StaffDuty): boolean {
  return canManageRole(actor, duty === "manager" ? "manager" : "referee");
}

export function sameOrg(a: string | undefined, b: string | undefined): boolean {
  return Boolean(a && b) && a!.toUpperCase() === b!.toUpperCase();
}
