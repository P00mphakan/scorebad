import crypto from "crypto";
import fs from "fs";
import path from "path";
import { cookies } from "next/headers";
import { normalizeCmuAccount, type CmuProfile } from "./cmu-oauth";
import { dbGetJson, dbGetJsonStrict, dbSetJson, isUpstashConfigured } from "./db";
import { assignableRoles, canDecideRequest, canManageRole, isAdmin, ROLE_LABELS } from "./roles";
import { ORG_NAMES } from "./types";
import type { SessionUser, StaffDuty, StaffRequest, UserRole } from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const SECRET_FILE = path.join(DATA_DIR, "session-secret");
export const SESSION_COOKIE_NAME = "btms_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 12; // 12 hours
const RESET_TTL_MS = 15 * 60 * 1000; // 15 minutes

export type StoredUser = {
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  organization?: string;
  phone?: string;
  assignedCourts?: number[];
  cmuAccount?: string;
  cmuName?: string;
  playerName?: string;
  managedOrg?: string;
  staffRequest?: StaffRequest;
  salt: string;
  passwordHash: string; // empty for accounts that only sign in through CMU
  createdAt?: string;
  updatedAt?: string;
};

type ResetTokenRecord = {
  tokenHash: string;
  email: string;
  expiresAt: number;
  used: boolean;
};

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // read-only serverless fs
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function getSessionSecret(): string {
  if (process.env.BTMS_SESSION_SECRET && process.env.BTMS_SESSION_SECRET.length >= 16) {
    return process.env.BTMS_SESSION_SECRET;
  }
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (upstashToken) {
    return crypto
      .createHash("sha256")
      .update(`cmu-badminton-session:${upstashToken}`)
      .digest("hex");
  }
  ensureDataDir();
  if (fs.existsSync(SECRET_FILE)) {
    const existing = fs.readFileSync(SECRET_FILE, "utf8").trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString("hex");
  try {
    fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
  } catch {
    // ignore read-only fs
  }
  return generated;
}

/** Set PASSWORD_LOGIN=off once CMU sign-in is confirmed to work for an admin. */
export function isPasswordLoginEnabled(): boolean {
  return (process.env.PASSWORD_LOGIN ?? "").trim().toLowerCase() !== "off";
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function buildSeedUsers(): StoredUser[] {
  const adminPass = process.env.BTMS_ADMIN_PASSWORD || "btms2026";
  const refPass = process.env.BTMS_REFEREE_PASSWORD || "ref2026";
  const adminSalt = crypto.randomBytes(16).toString("hex");
  const refSalt = crypto.randomBytes(16).toString("hex");
  const now = new Date().toISOString();
  return [
    {
      username: "admin",
      email: process.env.BTMS_ADMIN_EMAIL || "admin@cmu.ac.th",
      displayName: "ผู้ดูแลระบบ CMU Badminton",
      role: "admin",
      organization: "OOU",
      assignedCourts: [1, 2, 3, 4, 5, 6],
      salt: adminSalt,
      passwordHash: hashPassword(adminPass, adminSalt),
      createdAt: now,
    },
    {
      username: "referee",
      email: process.env.BTMS_REFEREE_EMAIL || "referee@cmu.ac.th",
      displayName: "กรรมการผู้ตัดสิน",
      role: "referee",
      organization: "OOU",
      assignedCourts: [1, 2, 3, 4, 5, 6],
      salt: refSalt,
      passwordHash: hashPassword(refPass, refSalt),
      createdAt: now,
    },
  ];
}

function toPublicUser(u: StoredUser): SessionUser & { createdAt?: string; updatedAt?: string } {
  return {
    username: u.username,
    email: u.email || `${u.username}@cmu.ac.th`,
    displayName: u.displayName,
    role: u.role,
    organization: u.organization,
    phone: u.phone,
    assignedCourts: u.assignedCourts ?? [1, 2, 3, 4, 5, 6],
    cmuAccount: u.cmuAccount,
    cmuName: u.cmuAccount ? u.cmuName : undefined,
    playerName: u.cmuAccount ? u.playerName : undefined,
    hasPassword: Boolean(u.passwordHash),
    managedOrg: u.role === "manager" ? u.managedOrg : undefined,
    staffRequest: u.role === "pending" ? u.staffRequest : undefined,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function getSuperadminAccounts(): string[] {
  return (process.env.SUPERADMIN_ACCOUNTS ?? "")
    .split(",")
    .filter((a) => a.trim())
    .map(normalizeCmuAccount);
}

/**
 * Superadmin follows SUPERADMIN_ACCOUNTS and nothing else: it cannot be granted, removed
 * or kept through stored data.
 */
function applySuperadmins(users: StoredUser[]): StoredUser[] {
  const accounts = getSuperadminAccounts();
  return users.map((u) => {
    if (u.cmuAccount && accounts.includes(u.cmuAccount)) return { ...u, role: "superadmin" };
    return u.role === "superadmin" ? { ...u, role: "pending" } : u;
  });
}

/**
 * Throws when the read fails: treating an outage as "no users yet" would seed over every
 * real account and role.
 */
export async function loadUsers(): Promise<StoredUser[]> {
  const users = (await dbGetJsonStrict<StoredUser[]>("users")) ?? [];
  if (users.length === 0) {
    const seed = buildSeedUsers();
    try {
      await dbSetJson("users", seed);
    } catch {
      // ignore if fs read-only without Upstash
    }
    return seed;
  }
  // Backfill email for legacy users that only had username
  return applySuperadmins(users).map((u) => ({
    ...u,
    email: u.email || (u.username === "admin" ? "admin@cmu.ac.th" : u.username === "referee" ? "referee@cmu.ac.th" : `${u.username}@cmu.ac.th`),
  }));
}

async function saveUsers(users: StoredUser[]): Promise<void> {
  await dbSetJson("users", users);
}

export async function listPublicUsers() {
  const users = await loadUsers();
  return users.map(toPublicUser);
}

export async function findUserByIdentifier(identifier: string): Promise<StoredUser | null> {
  const q = identifier.trim().toLowerCase();
  if (!q) return null;
  const users = await loadUsers();
  // CMU-only accounts have no password to check and may share an email with an older account
  return (
    users.find(
      (u) => u.passwordHash && (u.email.toLowerCase() === q || u.username.toLowerCase() === q)
    ) ?? null
  );
}

export async function registerOrganizerAccount(input: {
  email: string;
  password: string;
  displayName: string;
  organization?: string;
  phone?: string;
}): Promise<SessionUser> {
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    throw new Error("กรุณากรอกอีเมลให้ถูกต้อง (เช่น name@cmu.ac.th)");
  }
  if (!input.displayName.trim()) {
    throw new Error("กรุณากรอกชื่อ-นามสกุล");
  }
  if (!input.password || input.password.length < 6) {
    throw new Error("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
  }

  const users = await loadUsers();
  if (users.some((u) => u.email.toLowerCase() === email)) {
    throw new Error(`อีเมล "${email}" ถูกใช้งานไปแล้ว`);
  }

  const baseUsername = email
    .split("@")[0]
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, 20) || "user";
  let username = baseUsername;
  let counter = 1;
  while (users.some((u) => u.username.toLowerCase() === username)) {
    username = `${baseUsername}${counter++}`;
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const now = new Date().toISOString();
  const newUser: StoredUser = {
    username,
    email,
    displayName: input.displayName.trim(),
    role: "pending",
    staffRequest: { duty: "referee", at: now }, // this form is the staff application
    organization: input.organization?.trim() || undefined,
    phone: input.phone?.trim() || undefined,
    assignedCourts: [],
    salt,
    passwordHash: hashPassword(input.password, salt),
    createdAt: now,
    updatedAt: now,
  };
  users.push(newUser);
  await saveUsers(users);
  return toPublicUser(newUser);
}

/**
 * Finds or creates the account for a verified CMU identity. Matches on cmuAccount only:
 * email is self-declared, so a matching email does not prove it is the same person.
 */
export async function signInCmuUser(
  profile: CmuProfile
): Promise<{ user: SessionUser; created: boolean }> {
  const users = await loadUsers();
  const now = new Date().toISOString();

  const idx = users.findIndex((u) => u.cmuAccount === profile.cmuAccount);
  if (idx !== -1) {
    if (users[idx].cmuName !== profile.displayName) {
      users[idx] = { ...users[idx], cmuName: profile.displayName, updatedAt: now };
      await saveUsers(users);
    }
    return { user: toPublicUser(users[idx]), created: false };
  }

  const baseUsername = profile.cmuAccount.split("@")[0];
  let username = baseUsername;
  let counter = 1;
  while (users.some((u) => u.username.toLowerCase() === username)) {
    username = `${baseUsername}${counter++}`;
  }
  const newUser: StoredUser = {
    username,
    email: profile.cmuAccount,
    displayName: profile.displayName,
    role: "pending",
    organization: profile.organization,
    assignedCourts: [],
    cmuAccount: profile.cmuAccount,
    cmuName: profile.displayName,
    salt: "",
    passwordHash: "",
    createdAt: now,
    updatedAt: now,
  };
  const [withRole] = applySuperadmins([newUser]);
  await saveUsers([...users, withRole]);
  return { user: toPublicUser(withRole), created: true };
}

export async function requestStaffRole(
  username: string,
  duty: StaffDuty,
  org?: string
): Promise<SessionUser> {
  if (duty === "manager" && !Object.hasOwn(ORG_NAMES, org ?? "")) {
    throw new Error("กรุณาเลือกคณะ/หน่วยงานที่จะดูแล");
  }
  const users = await loadUsers();
  const idx = users.findIndex((u) => u.username === username);
  if (idx === -1) throw new Error("ไม่พบบัญชีผู้ใช้");
  if (users[idx].role !== "pending") throw new Error("บัญชีนี้มีสิทธิ์ในระบบแล้ว");
  const now = new Date().toISOString();
  const staffRequest = duty === "manager" ? { duty, org, at: now } : { duty, at: now };
  users[idx] = { ...users[idx], staffRequest, updatedAt: now };
  await saveUsers(users);
  return toPublicUser(users[idx]);
}

/** Without a password the email is the person's CMU account, and they sign in with CMU only. */
export async function createUserAccount(input: {
  username?: string;
  email?: string;
  displayName: string;
  password?: string;
  role: UserRole;
  organization?: string;
  phone?: string;
  assignedCourts?: number[];
}, actor: SessionUser): Promise<SessionUser> {
  const email = normalizeEmail(input.email || (input.username ? `${input.username}@cmu.ac.th` : ""));
  if (!isValidEmail(email)) {
    throw new Error("กรุณากรอกอีเมลให้ถูกต้อง");
  }
  const username = (input.username || email.split("@")[0])
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
  if (username.length < 2) {
    throw new Error("ชื่อผู้ใช้ไม่ถูกต้อง");
  }
  if (!input.displayName.trim()) {
    throw new Error("กรุณากรอกชื่อ-นามสกุลผู้ใช้งาน");
  }
  if (input.password && input.password.length < 4) {
    throw new Error("รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร");
  }
  const cmuAccount = input.password ? undefined : normalizeCmuAccount(email);
  if (cmuAccount && actor.role !== "superadmin" && getSuperadminAccounts().includes(cmuAccount)) {
    throw new Error("เฉพาะ Superadmin เท่านั้นที่เพิ่มบัญชีนี้ได้");
  }
  const users = await loadUsers();
  if (
    users.some(
      (u) =>
        u.username.toLowerCase() === username ||
        u.email.toLowerCase() === email ||
        (cmuAccount && u.cmuAccount === cmuAccount)
    )
  ) {
    throw new Error(`อีเมลหรือชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว`);
  }
  const salt = input.password ? crypto.randomBytes(16).toString("hex") : "";
  const now = new Date().toISOString();
  const newUser: StoredUser = {
    username,
    email,
    cmuAccount,
    displayName: input.displayName.trim(),
    role: input.role,
    organization: input.organization?.trim() || undefined,
    phone: input.phone?.trim() || undefined,
    assignedCourts: input.assignedCourts?.length ? input.assignedCourts : [1, 2, 3, 4, 5, 6],
    salt,
    passwordHash: input.password ? hashPassword(input.password, salt) : "",
    createdAt: now,
    updatedAt: now,
  };
  const [withRole] = applySuperadmins([newUser]);
  await saveUsers([...users, withRole]);
  return toPublicUser(withRole);
}

function assertCanPatchUser(
  actor: SessionUser,
  target: StoredUser,
  patch: Parameters<typeof updateUserAccount>[1]
): void {
  const isSelf = actor.username === target.username;
  if (!canManageRole(actor.role, target.role) && !(isSelf && isAdmin(actor.role))) {
    throw new Error(`คุณไม่มีสิทธิ์แก้ไขบัญชีระดับ ${ROLE_LABELS[target.role]}`);
  }
  if (patch.role !== undefined && patch.role !== target.role) {
    if (isSelf) throw new Error("ไม่สามารถเปลี่ยนสิทธิ์ของตัวเองได้");
    if (!assignableRoles(actor.role).includes(patch.role)) {
      throw new Error("คุณไม่มีสิทธิ์กำหนดสิทธิ์ระดับนี้");
    }
  }
  if (!isAdmin(actor.role)) {
    // Staff appoint team managers and nothing else
    const allowed = ["role", "managedOrg"];
    if (target.staffRequest && canDecideRequest(actor.role, target.staffRequest.duty)) {
      allowed.push("rejectStaffRequest");
    }
    if (Object.entries(patch).some(([k, v]) => v !== undefined && !allowed.includes(k))) {
      throw new Error("เจ้าหน้าที่แก้ไขได้เฉพาะสิทธิ์ผู้จัดการทีม");
    }
  }
  if (
    patch.cmuAccount?.trim() &&
    actor.role !== "superadmin" &&
    getSuperadminAccounts().includes(normalizeCmuAccount(patch.cmuAccount))
  ) {
    throw new Error("เฉพาะ Superadmin เท่านั้นที่ผูก CMU Account นี้ได้");
  }
}

export async function updateUserAccount(
  usernameInput: string,
  patch: {
    displayName?: string;
    email?: string;
    organization?: string;
    phone?: string;
    role?: UserRole;
    assignedCourts?: number[];
    password?: string;
    cmuAccount?: string; // "" unlinks
    playerName?: string; // "" unlinks
    managedOrg?: string;
    rejectStaffRequest?: boolean;
  },
  actor?: SessionUser // omit only when users edit their own profile fields
): Promise<SessionUser> {
  const username = usernameInput.trim().toLowerCase();
  const users = await loadUsers();
  const idx = users.findIndex((u) => u.username.toLowerCase() === username);
  if (idx === -1) {
    throw new Error("ไม่พบผู้ใช้งานที่ต้องการแก้ไข");
  }
  const target = users[idx];
  if (actor) assertCanPatchUser(actor, target, patch);
  const nextRole = patch.role ?? target.role;
  let nextManagedOrg = nextRole === "manager" ? target.managedOrg : undefined;
  if (nextRole === "manager" && patch.managedOrg !== undefined) nextManagedOrg = patch.managedOrg;
  if (nextRole === "manager" && !Object.hasOwn(ORG_NAMES, nextManagedOrg ?? "")) {
    throw new Error("กรุณาเลือกคณะ/หน่วยงานของผู้จัดการทีม");
  }
  if (patch.role && isAdmin(target.role) && !isAdmin(patch.role)) {
    const adminCount = users.filter((u) => isAdmin(u.role)).length;
    if (adminCount <= 1) {
      throw new Error("ไม่สามารถลดสิทธิ์ผู้ดูแลระบบคนสุดท้ายได้");
    }
  }
  let nextCmuAccount = target.cmuAccount;
  if (patch.cmuAccount !== undefined) {
    nextCmuAccount = patch.cmuAccount.trim() ? normalizeCmuAccount(patch.cmuAccount) : undefined;
    if (nextCmuAccount && users.some((u, i) => i !== idx && u.cmuAccount === nextCmuAccount)) {
      throw new Error("CMU Account นี้ผูกกับบัญชีอื่นแล้ว กรุณาลบบัญชีที่ซ้ำก่อน");
    }
    if (!nextCmuAccount && !target.passwordHash) {
      throw new Error("บัญชีนี้ไม่มีรหัสผ่าน หากยกเลิกการผูกจะเข้าสู่ระบบไม่ได้");
    }
  }
  let nextEmail = target.email;
  if (patch.email && normalizeEmail(patch.email) !== target.email?.toLowerCase()) {
    const normalized = normalizeEmail(patch.email);
    if (!isValidEmail(normalized)) {
      throw new Error("รูปแบบอีเมลไม่ถูกต้อง");
    }
    if (
      users.some(
        (u, i) => i !== idx && u.email.toLowerCase() === normalized
      )
    ) {
      throw new Error("อีเมลนี้ถูกใช้งานโดยบัญชีอื่นแล้ว");
    }
    nextEmail = normalized;
  }
  const next: StoredUser = {
    ...target,
    email: nextEmail,
    cmuAccount: nextCmuAccount,
    cmuName: nextCmuAccount === target.cmuAccount ? target.cmuName : undefined,
    playerName:
      patch.playerName !== undefined
        ? patch.playerName.trim() || undefined
        : nextCmuAccount === target.cmuAccount
          ? target.playerName
          : undefined,
    ...(patch.displayName?.trim() ? { displayName: patch.displayName.trim() } : {}),
    ...(patch.organization !== undefined ? { organization: patch.organization.trim() || undefined } : {}),
    ...(patch.phone !== undefined ? { phone: patch.phone.trim() || undefined } : {}),
    role: nextRole,
    managedOrg: nextManagedOrg,
    staffRequest: patch.role || patch.rejectStaffRequest ? undefined : target.staffRequest,
    ...(patch.assignedCourts ? { assignedCourts: patch.assignedCourts } : {}),
    updatedAt: new Date().toISOString(),
  };
  if (patch.password && patch.password.length >= 4) {
    const salt = crypto.randomBytes(16).toString("hex");
    next.salt = salt;
    next.passwordHash = hashPassword(patch.password, salt);
  }
  users[idx] = next;
  await saveUsers(users);
  return toPublicUser(next);
}

export async function changeOwnPassword(
  username: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  if (!newPassword || newPassword.length < 6) {
    throw new Error("รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร");
  }
  const users = await loadUsers();
  const idx = users.findIndex((u) => u.username.toLowerCase() === username.toLowerCase());
  if (idx === -1) throw new Error("ไม่พบบัญชีผู้ใช้");
  const user = users[idx];
  const computed = Buffer.from(hashPassword(currentPassword, user.salt), "hex");
  const expected = Buffer.from(user.passwordHash, "hex");
  if (computed.length !== expected.length || !crypto.timingSafeEqual(computed, expected)) {
    throw new Error("รหัสผ่านปัจจุบันไม่ถูกต้อง");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  users[idx] = {
    ...user,
    salt,
    passwordHash: hashPassword(newPassword, salt),
    updatedAt: new Date().toISOString(),
  };
  await saveUsers(users);
}

export async function deleteUserAccount(
  usernameInput: string,
  actor: SessionUser
): Promise<void> {
  const username = usernameInput.trim().toLowerCase();
  if (username === actor.username.toLowerCase()) {
    throw new Error("ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้");
  }
  const users = await loadUsers();
  const target = users.find((u) => u.username.toLowerCase() === username);
  if (!target) {
    throw new Error("ไม่พบผู้ใช้งานที่ต้องการลบ");
  }
  if (!isAdmin(actor.role) || !canManageRole(actor.role, target.role)) {
    throw new Error(`คุณไม่มีสิทธิ์ลบบัญชีระดับ ${ROLE_LABELS[target.role]}`);
  }
  await saveUsers(users.filter((u) => u.username.toLowerCase() !== username));
}

export async function verifyCredentials(
  identifier: string,
  password: string
): Promise<SessionUser | null> {
  const user = await findUserByIdentifier(identifier);
  if (!user || !password) return null;

  const computed = Buffer.from(hashPassword(password, user.salt), "hex");
  const expected = Buffer.from(user.passwordHash, "hex");
  if (computed.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(computed, expected)) return null;

  return toPublicUser(user);
}

export async function createPasswordResetToken(
  emailInput: string
): Promise<{ token: string; email: string; expiresAt: number } | null> {
  const email = normalizeEmail(emailInput);
  const user = (await loadUsers()).find(
    (u) => u.passwordHash && u.email.toLowerCase() === email
  );
  if (!user) return null;

  const token = crypto.randomBytes(20).toString("hex");
  const tokenHash = sha256Hex(token);
  const expiresAt = Date.now() + RESET_TTL_MS;

  const tokens = await dbGetJson<ResetTokenRecord[]>("reset-tokens", []);
  const active = tokens.filter((t) => !t.used && t.expiresAt > Date.now());
  active.push({ tokenHash, email: user.email.toLowerCase(), expiresAt, used: false });
  await dbSetJson("reset-tokens", active.slice(-50));

  return { token, email: user.email, expiresAt };
}

export async function resetPasswordWithToken(
  token: string,
  newPassword: string
): Promise<void> {
  if (!token || token.trim().length < 8) {
    throw new Error("รหัส/โทเค็นรีเซ็ตไม่ถูกต้อง");
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error("รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร");
  }
  const tokenHash = sha256Hex(token.trim());
  const tokens = await dbGetJson<ResetTokenRecord[]>("reset-tokens", []);
  const idx = tokens.findIndex(
    (t) => t.tokenHash === tokenHash && !t.used && t.expiresAt > Date.now()
  );
  if (idx === -1) {
    throw new Error("ลิงก์/โทเค็นรีเซ็ตไม่ถูกต้องหรือหมดอายุแล้ว (อายุ 15 นาที)");
  }
  const targetEmail = tokens[idx].email;
  const users = await loadUsers();
  const uIdx = users.findIndex(
    (u) => u.passwordHash && u.email.toLowerCase() === targetEmail
  );
  if (uIdx === -1) {
    throw new Error("ไม่พบบัญชีผู้ใช้ที่เชื่อมกับอีเมลนี้");
  }

  const salt = crypto.randomBytes(16).toString("hex");
  users[uIdx] = {
    ...users[uIdx],
    salt,
    passwordHash: hashPassword(newPassword, salt),
    updatedAt: new Date().toISOString(),
  };
  await saveUsers(users);

  tokens[idx] = { ...tokens[idx], used: true };
  await dbSetJson("reset-tokens", tokens);
}

export function signSessionToken(user: SessionUser): string {
  const payload = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined
): Promise<SessionUser | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionUser & {
      exp?: number;
    };
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!parsed.username || !parsed.role) return null;
    const users = await loadUsers();
    const liveUser = users.find(
      (u) => u.username.toLowerCase() === parsed.username.toLowerCase()
    );
    if (!liveUser) return null;
    return toPublicUser(liveUser);
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
    secure: process.env.COOKIE_SECURE === "true" || isUpstashConfigured() || process.env.VERCEL === "1",
  };
}
