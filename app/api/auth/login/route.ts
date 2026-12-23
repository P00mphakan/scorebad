import { NextResponse } from "next/server";
import {
  getSessionCookieOptions,
  isPasswordLoginEnabled,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyCredentials,
} from "@/lib/auth";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

export async function POST(req: Request) {
  if (!isPasswordLoginEnabled()) {
    return NextResponse.json(
      { error: "ปิดการใช้รหัสผ่านแล้ว กรุณาเข้าสู่ระบบด้วย CMU Account" },
      { status: 403 }
    );
  }
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const limited = checkRateLimit(req, "auth_login", 12, 5 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = (await req.json()) as {
      email?: string;
      username?: string;
      password?: string;
    };
    const identifier =
      typeof body.email === "string" && body.email.trim()
        ? body.email
        : typeof body.username === "string"
        ? body.username
        : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!identifier.trim() || !password) {
      return NextResponse.json(
        { error: "กรุณากรอกอีเมลและรหัสผ่าน" },
        { status: 400 }
      );
    }

    const user = await verifyCredentials(identifier, password);
    if (!user) {
      return NextResponse.json(
        { error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 }
      );
    }

    const token = signSessionToken(user);
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return res;
  } catch {
    return NextResponse.json({ error: "ไม่สามารถเข้าสู่ระบบได้" }, { status: 500 });
  }
}
