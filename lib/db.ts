import fs from "fs";
import os from "os";
import path from "path";

const LOCAL_DATA_DIR =
  process.env.VERCEL === "1"
    ? path.join(os.tmpdir(), "cmu-badminton-data")
    : path.join(process.cwd(), ".data");

function ensureDataDir(): boolean {
  try {
    if (!fs.existsSync(LOCAL_DATA_DIR)) {
      fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

function getUpstashCreds(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) return { url, token };
  return null;
}

export function isUpstashConfigured(): boolean {
  return Boolean(getUpstashCreds());
}

/**
 * Unified storage adapter:
 * - Uses Upstash Redis REST API automatically when UPSTASH_REDIS_REST_URL/TOKEN or KV_REST_API_URL/TOKEN are set.
 * - Falls back cleanly to `.data/` locally (or `/tmp/cmu-badminton-data` on serverless if Upstash isn't connected yet).
 */
async function upstashCommand<T = unknown>(command: unknown[]): Promise<T> {
  const creds = getUpstashCreds();
  if (!creds) throw new Error("Upstash Redis credentials are not configured");
  const res = await fetch(creds.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${creds.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Upstash Redis error: HTTP ${res.status}`);
  }
  const data = (await res.json()) as { result: T; error?: string };
  if (data.error) throw new Error(data.error);
  return data.result;
}

// Short per-instance hot cache for mostly-static metadata keys (invalidated on write)
const HOT_CACHE_TTL_MS: Record<string, number> = {
  orgs: 15_000,
  courts: 15_000,
  tournaments: 15_000,
};

const hotCache = new Map<string, { value: unknown; expiresAt: number }>();

export async function dbGetJson<T>(key: string, fallback: T): Promise<T> {
  const ttl = HOT_CACHE_TTL_MS[key];
  if (ttl) {
    const cached = hotCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as T;
    }
  }

  let result: T = fallback;
  if (isUpstashConfigured()) {
    try {
      const raw = await upstashCommand<string | null>(["GET", `cmu-badminton:${key}`]);
      if (raw) {
        result = JSON.parse(raw) as T;
      }
    } catch {
      return fallback;
    }
  } else {
    if (!ensureDataDir()) return fallback;
    const filePath = path.join(LOCAL_DATA_DIR, `${key}.json`);
    if (fs.existsSync(filePath)) {
      try {
        result = JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
      } catch {
        return fallback;
      }
    }
  }

  if (ttl) {
    hotCache.set(key, { value: result, expiresAt: Date.now() + ttl });
  }
  return result;
}

/**
 * Like dbGetJson, but throws when the read fails instead of returning a fallback.
 * Use before a read-modify-write so an outage cannot be mistaken for empty data.
 */
export async function dbGetJsonStrict<T>(key: string): Promise<T | null> {
  if (isUpstashConfigured()) {
    const raw = await upstashCommand<string | null>(["GET", `cmu-badminton:${key}`]);
    return raw ? (JSON.parse(raw) as T) : null;
  }
  const filePath = path.join(LOCAL_DATA_DIR, `${key}.json`);
  return fs.existsSync(filePath) ? (JSON.parse(fs.readFileSync(filePath, "utf8")) as T) : null;
}

/** Reads many keys in one request; throws when the read fails. */
export async function dbGetManyJsonStrict<T>(keys: string[]): Promise<(T | null)[]> {
  if (!isUpstashConfigured()) return Promise.all(keys.map((k) => dbGetJsonStrict<T>(k)));
  const rows = await upstashCommand<(string | null)[]>([
    "MGET",
    ...keys.map((k) => `cmu-badminton:${k}`),
  ]);
  return rows.map((raw) => (raw ? (JSON.parse(raw) as T) : null));
}

const COMPARE_AND_SET = `
local cur = redis.call('GET', KEYS[1])
local version = 0
if cur then version = cjson.decode(cur).version or 0 end
if version ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
return 1`;

/** Writes only if the stored record is still at expectedVersion (0 = not created yet). */
export async function dbCompareAndSetJson<T extends { version: number }>(
  key: string,
  expectedVersion: number,
  value: T
): Promise<boolean> {
  if (isUpstashConfigured()) {
    const result = await upstashCommand<number>([
      "EVAL",
      COMPARE_AND_SET,
      1,
      `cmu-badminton:${key}`,
      String(expectedVersion),
      JSON.stringify(value),
    ]);
    return result === 1;
  }
  // Local files: no await between the read and the write, so nothing can run in between
  if (!ensureDataDir()) return false;
  const filePath = path.join(LOCAL_DATA_DIR, `${key}.json`);
  const current = fs.existsSync(filePath)
    ? (JSON.parse(fs.readFileSync(filePath, "utf8")) as T)
    : null;
  if ((current?.version ?? 0) !== expectedVersion) return false;
  fs.writeFileSync(`${filePath}.tmp`, JSON.stringify(value, null, 2), "utf8");
  fs.renameSync(`${filePath}.tmp`, filePath);
  return true;
}

export async function dbSetJson<T>(key: string, value: T): Promise<void> {
  if (HOT_CACHE_TTL_MS[key]) {
    hotCache.set(key, { value, expiresAt: Date.now() + HOT_CACHE_TTL_MS[key] });
  } else {
    hotCache.delete(key);
  }
  if (isUpstashConfigured()) {
    await upstashCommand(["SET", `cmu-badminton:${key}`, JSON.stringify(value)]);
    return;
  }
  if (!ensureDataDir()) return;
  const filePath = path.join(LOCAL_DATA_DIR, `${key}.json`);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(value, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
}

export async function dbDelete(key: string): Promise<void> {
  if (isUpstashConfigured()) {
    await upstashCommand(["DEL", `cmu-badminton:${key}`]);
    return;
  }
  fs.rmSync(path.join(LOCAL_DATA_DIR, `${key}.json`), { force: true });
}

export function getDbBackendLabel(): "upstash" | "local" {
  return isUpstashConfigured() ? "upstash" : "local";
}
