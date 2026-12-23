import { NextResponse } from "next/server";
import { isPasswordLoginEnabled, registerOrganizerAccount } from "@/lib/auth";
import { publishRealtimeEvent } from "@/lib/realtime";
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
  const limited = checkRateLimit(req, "auth_register", 6, 10 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      displayName?: string;
      organization?: string;
      phone?: string;
    };
    const user = await registerOrganizerAccount({
      email: body.email ?? "",
      password: body.password ?? "",
      displayName: body.displayName ?? "",
      organization: body.organization,
      phone: body.phone,
    });
    publishRealtimeEvent({
      type: "users_updated",
      timestamp: new Date().toISOString(),
    });
    return NextResponse.json(
      {
        user,
        message:
          "สมัครสมาชิกสำเร็จ! บัญชีของคุณอยู่ในสถานะรออนุมัติสิทธิ์จากผู้ดูแลระบบ (Admin)",
      },
      { status: 201 }
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "สมัครสมาชิกไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
