import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { evaluateCheckinGate, getBangkokNowParts } from "@/lib/checkin-gate";
import { publishRealtimeEvent } from "@/lib/realtime";
import { isStaff } from "@/lib/roles";
import { loadMatches, loadSeason } from "@/lib/season";
import { verifySameOrigin } from "@/lib/security";
import { readCheckinGates, readCheckins, writeCheckin } from "@/lib/store";
import { getTeamEntries } from "@/lib/team-entries";
import type { CategoryId, CheckinRecord, RubberType } from "@/lib/types";

async function requireStaff() {
  const user = await getServerSession();
  if (!user) return { error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }) };
  if (!isStaff(user.role)) {
    return {
      error: NextResponse.json(
        { error: "ระบบรายงานตัวนักกีฬาเข้าใช้งานได้เฉพาะเจ้าหน้าที่และ Admin เท่านั้น" },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function GET() {
  const auth = await requireStaff();
  if ("error" in auth) return auth.error;
  const { id, tournament } = await loadSeason();
  const [checkins, checkinGates] = await Promise.all([readCheckins(id), readCheckinGates()]);
  const checkinDisplayMode = tournament.checkinDisplayMode ?? "day_play";
  return NextResponse.json({ checkins, checkinDisplayMode, checkinGates });
}

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const session = await getServerSession();
  const isManager = session?.role === "manager" && Boolean(session.managedOrg);
  const auth = isManager ? { user: session! } : await requireStaff();
  if ("error" in auth) return auth.error;

  let body = (await req.json()) as {
    key?: string;
    category?: CategoryId;
    entryName?: string;
    org?: string;
    rubber?: RubberType;
    status?: "checked_in" | "absent";
    reporterName?: string; // ชื่อผู้รายงานตัว
    allowOverwrite?: boolean;
    note?: string;
  };

  const season = await loadSeason();

  // Managers check in their own organization on match day while check-in is open.
  // Entry details come from the draw, never from the request.
  if (isManager) {
    const today = getBangkokNowParts().thaiDateStr;
    const gate = evaluateCheckinGate(today, await readCheckinGates());
    if (!gate.isOpen) {
      return NextResponse.json({ error: gate.reason, gateClosed: true }, { status: 403 });
    }
    const entry = getTeamEntries(await loadMatches(season), auth.user.managedOrg!).find(
      (e) => e.key === body.key
    );
    if (!entry) {
      return NextResponse.json({ error: "รายการนี้ไม่ใช่ทีมที่คุณดูแล" }, { status: 403 });
    }
    if (!entry.matches.some((m) => m.date === today)) {
      return NextResponse.json({ error: "รายการนี้ไม่มีแข่งวันนี้" }, { status: 400 });
    }
    body = {
      key: entry.key,
      category: entry.category,
      entryName: entry.entryName,
      org: entry.org,
      rubber: entry.rubber,
    };
  }

  if (!body.key || !body.category || !body.entryName || !body.org) {
    return NextResponse.json({ error: "ข้อมูลการรายงานตัวไม่ครบถ้วน" }, { status: 400 });
  }

  const current = await readCheckins(season.id);
  const existing = current[body.key];
  const nextStatus = body.status ?? "checked_in";

  // Duplicate check-in protection
  if (
    existing &&
    existing.status === "checked_in" &&
    nextStatus === "checked_in" &&
    !body.allowOverwrite
  ) {
    return NextResponse.json(
      {
        error: `รายงานตัวซ้ำ! "${body.entryName}" เช็กอินไปแล้วเมื่อ ${new Date(
          existing.checkedInAt
        ).toLocaleString("th-TH")} โดย ${existing.checkedInByName}`,
        duplicate: true,
        existing,
      },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();
  const officerName = body.reporterName?.trim()
    ? `${body.reporterName.trim()} (บันทึกโดย ${auth.user.displayName})`
    : auth.user.displayName;

  const history = [
    ...(existing?.history ?? []),
    {
      status: nextStatus,
      at: now,
      by: auth.user.username,
      byName: officerName,
      note: body.note ?? (nextStatus === "checked_in" ? "รายงานตัวสำเร็จ" : "ปรับเป็นยังไม่มา"),
    },
  ];

  const record: CheckinRecord = {
    key: body.key,
    category: body.category,
    entryName: body.entryName,
    org: body.org,
    ...(body.rubber ? { rubber: body.rubber } : {}),
    status: nextStatus,
    checkedInAt: now,
    checkedInBy: auth.user.username,
    checkedInByName: officerName,
    history,
  };

  const nextMap = await writeCheckin(season.id, record);

  publishRealtimeEvent({
    type: "checkin_updated",
    tournamentId: season.id,
    timestamp: now,
    payload: { key: record.key, status: record.status },
  });

  return NextResponse.json(isManager ? { record } : { record, checkins: nextMap });
}
