import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { evaluateCheckinGate } from "@/lib/checkin-gate";
import { loadMyCheckin } from "@/lib/my-checkin";
import { publishRealtimeEvent } from "@/lib/realtime";
import { loadSeason } from "@/lib/season";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import { readCheckinGates, writeCheckin } from "@/lib/store";
import type { CheckinRecord } from "@/lib/types";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** The signed-in player's own entries and check-ins. */
export async function GET() {
  const user = await getServerSession();
  if (!user) return fail("กรุณาเข้าสู่ระบบ", 401);
  const [mine, checkinGates] = await Promise.all([
    loadSeason().then((season) => loadMyCheckin(user, season)),
    readCheckinGates(),
  ]);
  return NextResponse.json({ ...mine, checkinGates });
}

/** Check in one of the player's own entries. Everything but the key comes from the server. */
export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const limited = checkRateLimit(req, "my_checkin_post", 60, 60 * 1000);
  if (limited) return limited;
  const user = await getServerSession();
  if (!user) return fail("กรุณาเข้าสู่ระบบ", 401);

  const { key } = (await req.json()) as { key?: string };
  const season = await loadSeason();
  const [{ entries, checkins, playDate }, gates] = await Promise.all([
    loadMyCheckin(user, season),
    readCheckinGates(),
  ]);
  const entry = entries.find((e) => e.key === key);
  if (!entry) return fail("รายการนี้ไม่ใช่รายการของคุณ", 403);
  const gate = evaluateCheckinGate(playDate, gates);
  if (!gate.isOpen) return fail(gate.reason, 403);
  if (!entry.canCheckin) return fail("รายการนี้ไม่มีแข่งในวันที่เปิดรายงานตัว", 400);

  const existing = checkins[entry.key];
  if (existing?.status === "checked_in") {
    return NextResponse.json(
      { error: `รายการนี้รายงานตัวไปแล้วโดย ${existing.checkedInByName}`, record: existing },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();
  const byName = `${user.cmuName ?? user.displayName} (รายงานตัวเอง)`;
  const record: CheckinRecord = {
    key: entry.key,
    category: entry.category,
    entryName: entry.entryName,
    org: entry.org,
    ...(entry.rubber ? { rubber: entry.rubber } : {}),
    status: "checked_in",
    checkedInAt: now,
    checkedInBy: user.username,
    checkedInByName: byName,
    history: [
      ...(existing?.history ?? []),
      { status: "checked_in", at: now, by: user.username, byName, note: "รายงานตัวผ่านหน้าเช็คอิน" },
    ],
  };
  await writeCheckin(season.id, record);
  publishRealtimeEvent({
    type: "checkin_updated",
    tournamentId: season.id,
    timestamp: now,
    payload: { key: record.key, status: record.status },
  });
  return NextResponse.json({ record });
}
