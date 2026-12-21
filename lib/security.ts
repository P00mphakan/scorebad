import { NextResponse } from "next/server";

type Bucket = { count: number; resetAt: number };

const globalForRate = globalThis as unknown as {
  __cmuRateBuckets?: Map<string, Bucket>;
};

const buckets =
  globalForRate.__cmuRateBuckets ??
  (() => {
    const m = new Map<string, Bucket>();
    globalForRate.__cmuRateBuckets = m;
    return m;
  })();

export function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "local";
}

/**
 * Sliding-window rate limiter per IP + bucket name to stop brute-force & scraping.
 */
export function checkRateLimit(
  req: Request,
  bucketName: string,
  maxRequests: number,
  windowMs: number
): NextResponse | null {
  const ip = getClientIp(req);
  const key = `${bucketName}:${ip}`;
  const now = Date.now();
  const current = buckets.get(key);

  if (!current || now > current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }

  if (current.count >= maxRequests) {
    const retrySec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return NextResponse.json(
      { error: `ส่งคำขอถี่เกินไป กรุณารอ ${retrySec} วินาทีแล้วลองใหม่` },
      { status: 429, headers: { "Retry-After": String(retrySec) } }
    );
  }

  current.count++;
  // Prevent unbounded memory growth
  if (buckets.size > 5000) {
    for (const [k, v] of buckets.entries()) {
      if (now > v.resetAt) buckets.delete(k);
    }
  }
  return null;
}

/**
 * Same-Origin / CSRF check for state-mutating API endpoints.
 */
export function verifySameOrigin(req: Request): NextResponse | null {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) return null; // non-browser or same-origin navigation without Origin
  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      return NextResponse.json(
        { error: "ไม่อนุญาตให้ส่งคำขอข้ามโดเมน (CSRF Blocked)" },
        { status: 403 }
      );
    }
  } catch {
    return NextResponse.json({ error: "Invalid Origin header" }, { status: 403 });
  }
  return null;
}
