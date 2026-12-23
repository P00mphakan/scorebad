import { NextResponse } from "next/server";
import { isPasswordLoginEnabled, resetPasswordWithToken } from "@/lib/auth";

export async function POST(req: Request) {
  if (!isPasswordLoginEnabled()) {
    return NextResponse.json(
      { error: "ปิดการใช้รหัสผ่านแล้ว กรุณาเข้าสู่ระบบด้วย CMU Account" },
      { status: 403 }
    );
  }
  try {
    const body = (await req.json()) as { token?: string; newPassword?: string };
    await resetPasswordWithToken(body.token ?? "", body.newPassword ?? "");
    return NextResponse.json({
      ok: true,
      message: "รีเซ็ตรหัสผ่านสำเร็จแล้ว! กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่",
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "รีเซ็ตรหัสผ่านไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
