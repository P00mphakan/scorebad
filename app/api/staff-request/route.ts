import { NextResponse } from "next/server";
import { getServerSession, requestStaffRole } from "@/lib/auth";
import { publishRealtimeEvent } from "@/lib/realtime";
import { STAFF_DUTY_LABELS } from "@/lib/roles";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import type { StaffDuty } from "@/lib/types";

/** A general user applies to become staff or a team manager; it is decided in /admin/users. */
export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const limited = checkRateLimit(req, "staff_request", 30, 10 * 60 * 1000);
  if (limited) return limited;
  const user = await getServerSession();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  try {
    const body = (await req.json()) as { duty?: string; org?: unknown };
    if (!body.duty || !Object.hasOwn(STAFF_DUTY_LABELS, body.duty)) {
      return NextResponse.json({ error: "กรุณาเลือกหน้าที่ที่ต้องการสมัคร" }, { status: 400 });
    }
    const updated = await requestStaffRole(
      user.username,
      body.duty as StaffDuty,
      typeof body.org === "string" ? body.org : undefined
    );
    publishRealtimeEvent({ type: "users_updated", timestamp: new Date().toISOString() });
    return NextResponse.json({ user: updated });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "ส่งใบสมัครไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
