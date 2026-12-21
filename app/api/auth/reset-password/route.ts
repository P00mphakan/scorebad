import { NextResponse } from "next/server";
import { resetPasswordWithToken } from "@/lib/auth";

export async function POST(req: Request) {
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
