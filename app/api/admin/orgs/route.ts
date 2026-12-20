import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { mergeOrgMaps } from "@/lib/orgs";
import { publishRealtimeEvent } from "@/lib/realtime";
import { readOrgOverrides, writeOrgOverride } from "@/lib/store";

export async function GET() {
  const overrides = await readOrgOverrides();
  return NextResponse.json({
    overrides,
    ...mergeOrgMaps(overrides),
  });
}

export async function POST(req: Request) {
  const user = await getServerSession();
  if (!user || user.role !== "admin") {
    return NextResponse.json(
      { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขข้อมูลหน่วยงานได้" },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    code?: string;
    shortName?: string;
    name?: string;
    logoUrl?: string;
  };

  const code = (body.code ?? "").trim();
  if (!code) {
    return NextResponse.json({ error: "กรุณาระบุรหัสหน่วยงาน" }, { status: 400 });
  }

  const logoUrl = (body.logoUrl ?? "").trim();
  // Limit uploaded data URLs to ~2MB so JSON/Upstash stays fast
  if (logoUrl.length > 2_800_000) {
    return NextResponse.json(
      { error: "ขนาดไฟล์โลโก้ใหญ่เกินไป (กรุณาใช้ไฟล์ไม่เกิน 2MB)" },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const overrides = await writeOrgOverride({
    code,
    shortName: body.shortName?.trim() || undefined,
    name: body.name?.trim() || undefined,
    logoUrl: logoUrl || undefined,
    updatedAt: now,
    updatedBy: user.username,
  });

  publishRealtimeEvent({
    type: "orgs_updated",
    tournamentId: "cmu-badminton-2569",
    timestamp: now,
    payload: { code },
  });

  return NextResponse.json({
    overrides,
    ...mergeOrgMaps(overrides),
  });
}
