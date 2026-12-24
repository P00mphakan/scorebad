import fs from "fs";
import os from "os";
import path from "path";
import { NextResponse } from "next/server";

const REDIS_KEY = "cmu-badminton:overlay-downloads";
const LOCAL_DATA_DIR =
  process.env.VERCEL === "1"
    ? path.join(os.tmpdir(), "cmu-badminton-data")
    : path.join(process.cwd(), ".data");
const LOCAL_FILE = path.join(LOCAL_DATA_DIR, "overlay-downloads.json");

function getUpstashCreds(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) return { url, token };
  return null;
}

async function upstashCmd<T = unknown>(command: unknown[]): Promise<T> {
  const creds = getUpstashCreds();
  if (!creds) throw new Error("No Upstash credentials");
  const res = await fetch(creds.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${creds.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  const json = (await res.json()) as { result: T; error?: string };
  if (json.error) throw new Error(json.error);
  return json.result;
}

function readLocalCount(): number {
  try {
    if (!fs.existsSync(LOCAL_FILE)) return 0;
    const data = JSON.parse(fs.readFileSync(LOCAL_FILE, "utf8")) as {
      count?: number;
    };
    return typeof data.count === "number" && Number.isFinite(data.count)
      ? Math.max(0, Math.floor(data.count))
      : 0;
  } catch {
    return 0;
  }
}

function writeLocalCount(count: number): void {
  try {
    if (!fs.existsSync(LOCAL_DATA_DIR)) {
      fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_FILE, JSON.stringify({ count }), "utf8");
  } catch {
    // Ignore local fs write failure
  }
}

export async function GET() {
  let count = 0;
  if (getUpstashCreds()) {
    try {
      const raw = await upstashCmd<string | number | null>(["GET", REDIS_KEY]);
      const parsed = Number(raw ?? 0);
      count = Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
    } catch {
      count = readLocalCount();
    }
  } else {
    count = readLocalCount();
  }

  return NextResponse.json(
    { count },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST() {
  let count = 0;
  if (getUpstashCreds()) {
    try {
      const raw = await upstashCmd<number | string>(["INCR", REDIS_KEY]);
      const parsed = Number(raw ?? 1);
      count = Number.isFinite(parsed) ? Math.max(1, Math.floor(parsed)) : 1;
    } catch {
      count = readLocalCount() + 1;
      writeLocalCount(count);
    }
  } else {
    count = readLocalCount() + 1;
    writeLocalCount(count);
  }

  return NextResponse.json(
    { count },
    { headers: { "Cache-Control": "no-store" } }
  );
}
