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

  const existingOverrides = await readOrgOverrides();
  let logoUrl = (body.logoUrl ?? "").trim();
  if (logoUrl.startsWith("/api/org-logo/")) {
    logoUrl = existingOverrides[code]?.logoUrl ?? "";
  }
  // Limit uploaded data URLs to ~600KB (client auto-resizes to 200x200px ~15-30KB)
  if (logoUrl.length > 1_200_000) {
    return NextResponse.json(
      { error: "ขนาดไฟล์โลโก้ใหญ่เกินไป กรุณาเลือกไฟล์ภาพใหม่" },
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
    ...mergeOrgMaps(overrides),
  });
}
