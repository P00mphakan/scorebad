import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookieOptions } from "@/lib/auth";
import {
  beginCmuLogin,
  getCmuOAuthConfig,
  OAUTH_COOKIE_NAME,
  OAUTH_COOKIE_PATH,
  OAUTH_TTL_SEC,
} from "@/lib/cmu-oauth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const config = getCmuOAuthConfig();
  if (!config) {
    return NextResponse.json(
      { error: "ยังไม่ได้ตั้งค่าการเข้าสู่ระบบด้วย CMU Account" },
      { status: 503 }
    );
  }
  const { url, cookie } = beginCmuLogin(config, req.nextUrl.searchParams.get("next") === "checkin");
  const res = NextResponse.redirect(url);
  res.headers.set("Cache-Control", "no-store");
  res.cookies.set(OAUTH_COOKIE_NAME, cookie, {
    ...getSessionCookieOptions(),
    path: OAUTH_COOKIE_PATH,
    maxAge: OAUTH_TTL_SEC,
  });
  return res;
}
