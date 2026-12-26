import { NextResponse } from "next/server";
import { evaluateCheckinGate, getBangkokNowParts } from "@/lib/checkin-gate";
import { publishRealtimeEvent } from "@/lib/realtime";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import {
  getActiveCheckinDisplayMode,
  getActiveTournament,
  readCheckinGates,
  readCheckins,
  writeCheckin,
} from "@/lib/store";
import type { CategoryId, CheckinRecord, RubberType } from "@/lib/types";

/**
 * Public self-check-in endpoint for athletes & team members.
 * Anti-scraping: GET only returns sanitized status/timestamp without personal officer/reporter names.
 */
export async function GET(req: Request) {
  const limited = checkRateLimit(req, "public_checkin_get", 40, 60 * 1000);
  if (limited) return limited;
  const { searchParams } = new URL(req.url);
  const key = searchParams.get("key");
  const activeTournament = await getActiveTournament();
  if (activeTournament?.checkinClosedForTournament || activeTournament?.frozen) {
    return NextResponse.json(
      {
        checkins: {},
        checkinDisplayMode: activeTournament.checkinDisplayMode ?? "day_play",
        checkinGates: {},
        tournamentClosed: true,
      },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
    );
  }
  const [checkins, checkinDisplayMode, checkinGates] = await Promise.all([
    readCheckins(),
    getActiveCheckinDisplayMode(),
    readCheckinGates(),
  ]);
  if (key) {
    const rec = checkins[key];
    return NextResponse.json({
      record: rec
        ? { key: rec.key, status: rec.status, checkedInAt: rec.checkedInAt }
        : null,
      checkinDisplayMode,
      checkinGates,
    });
  }
  const sanitized: Record<string, { key: string; status: string; checkedInAt: string }> = {};
  for (const [k, v] of Object.entries(checkins)) {
    sanitized[k] = { key: v.key, status: v.status, checkedInAt: v.checkedInAt };
  }
  return NextResponse.json({ checkins: sanitized, checkinDisplayMode, checkinGates });
}

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const limited = checkRateLimit(req, "public_checkin_post", 15, 60 * 1000);
  if (limited) return limited;
  const body = (await req.json()) as {
    key?: string;
    category?: CategoryId;
    entryName?: string;
    org?: string;
    rubber?: RubberType;
    reporterName?: string;
    date?: string;
  };

  const activeTournament = await getActiveTournament();
  if (activeTournament?.checkinClosedForTournament || activeTournament?.frozen) {
    return NextResponse.json(
      {
        error: "ทัวร์นาเมนต์นี้จบการแข่งขันแล้ว ปิดรับรายงานตัวจนกว่าจะสร้างทัวร์นาเมนต์ใหม่",
        gateClosed: true,
        tournamentClosed: true,
      },
      { status: 403 }
    );
  }

  // Enforce per-day Check-in Power Switch / Auto-Schedule Gate (Default: CLOSED)
  const targetDate = (body.date ?? "").trim() || getBangkokNowParts().thaiDateStr;
  const gates = await readCheckinGates();
  const gateStatus = evaluateCheckinGate(targetDate, gates);
  if (!gateStatus.isOpen) {
    return NextResponse.json(
      { error: gateStatus.reason, gateClosed: true },
      { status: 403 }
    );
  }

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
