import crypto from "crypto";
import fs from "fs";
import path from "path";
import { cookies } from "next/headers";
import { dbGetJson, dbSetJson, isUpstashConfigured } from "./db";
import type { SessionUser } from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const SECRET_FILE = path.join(DATA_DIR, "session-secret");
export const SESSION_COOKIE_NAME = "btms_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 12; // 12 hours

export type StoredUser = {
  username: string;
  displayName: string;
  role: "admin" | "referee";
  assignedCourts?: number[];
  salt: string;
  passwordHash: string;
  createdAt?: string;
  updatedAt?: string;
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

function getSessionSecret(): string {
  if (process.env.BTMS_SESSION_SECRET && process.env.BTMS_SESSION_SECRET.length >= 16) {
    return process.env.BTMS_SESSION_SECRET;
  }
  // On Vercel/Upstash without explicit BTMS_SESSION_SECRET, derive deterministically from token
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

function buildSeedUsers(): StoredUser[] {
  const adminPass = process.env.BTMS_ADMIN_PASSWORD || "btms2026";
  const refPass = process.env.BTMS_REFEREE_PASSWORD || "ref2026";
  const adminSalt = crypto.randomBytes(16).toString("hex");
  const refSalt = crypto.randomBytes(16).toString("hex");
  const now = new Date().toISOString();
  return [
    {
      username: "admin",
      displayName: "ผู้ดูแลระบบ CMU Badminton",
      role: "admin",
      assignedCourts: [1, 3, 4, 6],
      salt: adminSalt,
      passwordHash: hashPassword(adminPass, adminSalt),
      createdAt: now,
    },
    {
      username: "referee",
      displayName: "กรรมการผู้ตัดสิน",
      role: "referee",
      assignedCourts: [1, 3, 4, 6],
      salt: refSalt,
      passwordHash: hashPassword(refPass, refSalt),
      createdAt: now,
    },
  ];
}

export async function loadUsers(): Promise<StoredUser[]> {
  const users = await dbGetJson<StoredUser[]>("users", []);
  if (users.length === 0) {
    const seed = buildSeedUsers();
    try {
      await dbSetJson("users", seed);
    } catch {
      // ignore if fs read-only without Upstash
    }
    return seed;
  }
  return users;
}

async function saveUsers(users: StoredUser[]): Promise<void> {
  await dbSetJson("users", users);
}

export async function listPublicUsers(): Promise<
  (SessionUser & { createdAt?: string; updatedAt?: string })[]
> {
  const users = await loadUsers();
  return users.map((u) => ({
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    assignedCourts: u.assignedCourts ?? [1, 3, 4, 6],
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  }));
}

export async function createUserAccount(input: {
  username: string;
  displayName: string;
  password: string;
  role: "admin" | "referee";
  assignedCourts?: number[];
}): Promise<SessionUser> {
  const username = input.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    throw new Error("ชื่อผู้ใช้ต้องเป็นตัวอักษรภาษาอังกฤษ/ตัวเลข 3–32 ตัว (a-z, 0-9, ., _, -)");
  }
  if (!input.displayName.trim()) {
    throw new Error("กรุณากรอกชื่อ-นามสกุลผู้ใช้งาน");
  }
  if (!input.password || input.password.length < 4) {
    throw new Error("รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร");
  }
  const users = await loadUsers();
  if (users.some((u) => u.username.toLowerCase() === username)) {
    throw new Error(`ชื่อผู้ใช้ "${username}" มีอยู่ในระบบแล้ว`);
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const now = new Date().toISOString();
  const newUser: StoredUser = {
    username,
    displayName: input.displayName.trim(),
    role: input.role,
    assignedCourts: input.assignedCourts?.length ? input.assignedCourts : [1, 3, 4, 6],
    salt,
    passwordHash: hashPassword(input.password, salt),
    createdAt: now,
    updatedAt: now,
  };
  users.push(newUser);
  await saveUsers(users);
  return {
    username: newUser.username,
    displayName: newUser.displayName,
    role: newUser.role,
    assignedCourts: newUser.assignedCourts,
  };
}

export async function updateUserAccount(
  usernameInput: string,
  patch: {
    displayName?: string;
    role?: "admin" | "referee";
    assignedCourts?: number[];
    password?: string;
  }
): Promise<SessionUser> {
  const username = usernameInput.trim().toLowerCase();
  const users = await loadUsers();
  const idx = users.findIndex((u) => u.username.toLowerCase() === username);
  if (idx === -1) {
    throw new Error("ไม่พบผู้ใช้งานที่ต้องการแก้ไข");
  }
  const target = users[idx];
  if (patch.role && target.role === "admin" && patch.role !== "admin") {
    const adminCount = users.filter((u) => u.role === "admin").length;
    if (adminCount <= 1) {
      throw new Error("ไม่สามารถลดสิทธิ์ผู้ดูแลระบบคนสุดท้ายได้");
    }
  }
  const next: StoredUser = {
    ...target,
    ...(patch.displayName?.trim() ? { displayName: patch.displayName.trim() } : {}),
    ...(patch.role ? { role: patch.role } : {}),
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
  return {
    username: next.username,
    displayName: next.displayName,
    role: next.role,
    assignedCourts: next.assignedCourts,
  };
}

export async function deleteUserAccount(
  usernameInput: string,
  actorUsername: string
): Promise<void> {
  const username = usernameInput.trim().toLowerCase();
  if (username === actorUsername.trim().toLowerCase()) {
    throw new Error("ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้");
  }
  const users = await loadUsers();
  const target = users.find((u) => u.username.toLowerCase() === username);
  if (!target) {
    throw new Error("ไม่พบผู้ใช้งานที่ต้องการลบ");
  }
  if (target.role === "admin" && users.filter((u) => u.role === "admin").length <= 1) {
    throw new Error("ไม่สามารถลบผู้ดูแลระบบคนสุดท้ายได้");
  }
  await saveUsers(users.filter((u) => u.username.toLowerCase() !== username));
}

export async function verifyCredentials(
  username: string,
  password: string
): Promise<SessionUser | null> {
  const normalized = username.trim().toLowerCase();
  if (!normalized || !password) return null;
  const users = await loadUsers();
  const user = users.find((u) => u.username.toLowerCase() === normalized);
  if (!user) return null;

  const computed = Buffer.from(hashPassword(password, user.salt), "hex");
  const expected = Buffer.from(user.passwordHash, "hex");
  if (computed.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(computed, expected)) return null;

  return {
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    assignedCourts: user.assignedCourts ?? [1, 3, 4, 6],
  };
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
    return {
      username: liveUser.username,
      displayName: liveUser.displayName,
      role: liveUser.role,
      assignedCourts: liveUser.assignedCourts ?? [1, 3, 4, 6],
    };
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
