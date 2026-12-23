import { NextResponse, type NextRequest } from "next/server";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  signInCmuUser,
  signSessionToken,
} from "@/lib/auth";
import {
  fetchCmuProfile,
  getCmuOAuthConfig,
  matchPendingLogin,
  OAUTH_COOKIE_NAME,
  OAUTH_COOKIE_PATH,
} from "@/lib/cmu-oauth";
import { publishRealtimeEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const config = getCmuOAuthConfig();
  if (!config) {
    return NextResponse.json(
      { error: "ยังไม่ได้ตั้งค่าการเข้าสู่ระบบด้วย CMU Account" },
      { status: 503 }
    );
  }

  // Redirect within our own registered origin; the login attempt is single use
  const finish = (path: string) => {
    const res = NextResponse.redirect(new URL(path, config.redirectUri));
    res.headers.set("Cache-Control", "no-store");
    res.cookies.set(OAUTH_COOKIE_NAME, "", {
      ...getSessionCookieOptions(),
      path: OAUTH_COOKIE_PATH,
      maxAge: 0,
    });
    return res;
  };

  const params = req.nextUrl.searchParams;
  const pending = matchPendingLogin(
    req.cookies.get(OAUTH_COOKIE_NAME)?.value,
    params.get("state")
  );
  if (!pending) return finish("/login?error=expired");
  const code = params.get("code");
  if (!code) return finish("/login?error=cancelled");

  try {
    const profile = await fetchCmuProfile(config, code, pending.verifier);
    const { user, created } = await signInCmuUser(profile);
    if (created) {
      publishRealtimeEvent({ type: "users_updated", timestamp: new Date().toISOString() });
    }
    const res = finish(pending.toCheckin ? "/checkin" : "/");
    res.cookies.set(SESSION_COOKIE_NAME, signSessionToken(user), getSessionCookieOptions());
    return res;
  } catch (e) {
    console.error("CMU login failed:", e instanceof Error ? e.message : "unknown error");
    return finish("/login?error=failed");
  }
}
