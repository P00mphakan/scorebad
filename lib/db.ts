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

export function getDbBackendLabel(): "upstash" | "local" {
  return isUpstashConfigured() ? "upstash" : "local";
}
