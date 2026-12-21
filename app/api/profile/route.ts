import { NextResponse } from "next/server";
import {
  changeOwnPassword,
  getServerSession,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  signSessionToken,
  updateUserAccount,
} from "@/lib/auth";

export async function GET() {
  const user = await getServerSession();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  return NextResponse.json({ user });
}

export async function PATCH(req: Request) {
  const user = await getServerSession();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  try {
    const body = (await req.json()) as {
      action?: "profile" | "password";
      displayName?: string;
      email?: string;
      organization?: string;
      phone?: string;
      currentPassword?: string;
      newPassword?: string;
    };

    if (body.action === "password") {
      await changeOwnPassword(
        user.username,
        body.currentPassword ?? "",
        body.newPassword ?? ""
      );
      return NextResponse.json({ ok: true, message: "เปลี่ยนรหัสผ่านเรียบร้อยแล้ว" });
    }

    const updated = await updateUserAccount(user.username, {
      displayName: body.displayName,
      email: body.email,
      organization: body.organization,
      phone: body.phone,
    });
    const token = signSessionToken(updated);
    const res = NextResponse.json({
      user: updated,
      message: "บันทึกข้อมูลโปรไฟล์เรียบร้อยแล้ว",
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return res;
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "อัปเดตโปรไฟล์ไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
