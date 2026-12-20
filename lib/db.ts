import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), ".data");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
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
 * - Falls back cleanly to atomic local JSON files in `.data/` for zero-config local execution.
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

export async function dbGetJson<T>(key: string, fallback: T): Promise<T> {
  if (isUpstashConfigured()) {
    const raw = await upstashCommand<string | null>(["GET", `cmu-badminton:${key}`]);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  ensureDataDir();
  const filePath = path.join(DATA_DIR, `${key}.json`);
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

export async function dbSetJson<T>(key: string, value: T): Promise<void> {
  if (isUpstashConfigured()) {
    await upstashCommand(["SET", `cmu-badminton:${key}`, JSON.stringify(value)]);
    return;
  }
  ensureDataDir();
  const filePath = path.join(DATA_DIR, `${key}.json`);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(value, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
}

export function getDbBackendLabel(): "upstash" | "local" {
  return isUpstashConfigured() ? "upstash" : "local";
}
