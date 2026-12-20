import { NextResponse } from "next/server";
import { publishRealtimeEvent } from "@/lib/realtime";
import { readCheckins, writeCheckin } from "@/lib/store";
import type { CategoryId, CheckinRecord, RubberType } from "@/lib/types";

/**
 * Public self-check-in endpoint for athletes & team members.
 * No login required; records server timestamp + reporter name and prevents duplicates.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const key = searchParams.get("key");
  const checkins = await readCheckins();
  if (key) {
    return NextResponse.json({ record: checkins[key] ?? null });
  }
  // Return status-only summary map (key -> status/timestamp/reporter)
  return NextResponse.json({ checkins });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    key?: string;
    category?: CategoryId;
    entryName?: string;
    org?: string;
    rubber?: RubberType;
    reporterName?: string;
  };

  if (!body.key || !body.category || !body.entryName || !body.org) {
    return NextResponse.json(
      { error: "ข้อมูลทีมหรือคู่แข่งขันไม่ครบถ้วน" },
      { status: 400 }
    );
  }

  const reporter = (body.reporterName ?? "").trim();
  if (reporter.length < 2) {
    return NextResponse.json(
      { error: "กรุณากรอกชื่อ-นามสกุลผู้รายงานตัว (อย่างน้อย 2 ตัวอักษร)" },
      { status: 400 }
    );
  }

  const current = await readCheckins();
  const existing = current[body.key];

  // Duplicate check-in protection
  if (existing && existing.status === "checked_in") {
    return NextResponse.json(
      {
        error: `รายการนี้รายงานตัวไปแล้วเมื่อ ${new Date(
          existing.checkedInAt
        ).toLocaleString("th-TH")} โดย ${existing.checkedInByName}`,
        duplicate: true,
        existing,
      },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();
  const record: CheckinRecord = {
    key: body.key,
    category: body.category,
    entryName: body.entryName,
    org: body.org,
    ...(body.rubber ? { rubber: body.rubber } : {}),
    status: "checked_in",
    checkedInAt: now,
    checkedInBy: "self-checkin",
    checkedInByName: `${reporter} (ลงชื่อด้วยตนเอง)`,
    history: [
      ...(existing?.history ?? []),
      {
        status: "checked_in",
        at: now,
        by: "self-checkin",
        byName: `${reporter} (ลงชื่อด้วยตนเอง)`,
        note: "รายงานตัวผ่านลิงก์/QR สาธารณะ",
      },
    ],
  };

  await writeCheckin(record);

  // Immediately push real-time event so /admin/checkin updates live!
  publishRealtimeEvent({
    type: "checkin_updated",
    tournamentId: "cmu-badminton-2569",
    timestamp: now,
    payload: { key: record.key, status: record.status, reporter },
  });

  return NextResponse.json({ record });
}
