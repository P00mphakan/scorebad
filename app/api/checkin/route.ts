import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { publishRealtimeEvent } from "@/lib/realtime";
import {
  getActiveCheckinDisplayMode,
  readCheckinGates,
  readCheckins,
  writeCheckin,
} from "@/lib/store";
import type { CategoryId, CheckinRecord, RubberType } from "@/lib/types";

async function requireAdmin() {
  const user = await getServerSession();
  if (!user) return { error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }) };
  if (user.role !== "admin") {
    return {
      error: NextResponse.json(
        { error: "ระบบรายงานตัวนักกีฬาเข้าใช้งานได้เฉพาะ Admin เท่านั้น" },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const [checkins, checkinDisplayMode, checkinGates] = await Promise.all([
    readCheckins(),
    getActiveCheckinDisplayMode(),
    readCheckinGates(),
  ]);
  return NextResponse.json({ checkins, checkinDisplayMode, checkinGates });
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const body = (await req.json()) as {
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

  if (!body.key || !body.category || !body.entryName || !body.org) {
    return NextResponse.json({ error: "ข้อมูลการรายงานตัวไม่ครบถ้วน" }, { status: 400 });
  }

  const current = await readCheckins();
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

  const nextMap = await writeCheckin(record);

  publishRealtimeEvent({
    type: "checkin_updated",
    tournamentId: "cmu-badminton-2569",
    timestamp: now,
    payload: { key: record.key, status: record.status },
  });

  return NextResponse.json({ record, checkins: nextMap });
}
