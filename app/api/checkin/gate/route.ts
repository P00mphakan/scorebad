import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { publishRealtimeEvent } from "@/lib/realtime";
import { verifySameOrigin } from "@/lib/security";
import { readCheckinGates, writeCheckinGate } from "@/lib/store";
import type { CheckinDayGate, CheckinGateMode } from "@/lib/types";

const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;

export async function GET() {
  const gates = await readCheckinGates();
  return NextResponse.json({ gates });
}

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const user = await getServerSession();
  if (!user || user.role !== "admin") {
    return NextResponse.json(
      { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ตั้งค่าเปิด/ปิด Check-in ได้" },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    date?: string;
    mode?: CheckinGateMode;
    openAt?: string;
    closeAt?: string;
  };

  const date = (body.date ?? "").trim();
  const mode = body.mode;
  if (!date || !mode || !["closed", "open", "scheduled"].includes(mode)) {
    return NextResponse.json(
      { error: "กรุณาระบุวันที่และสถานะเปิด/ปิด Check-in ให้ถูกต้อง" },
      { status: 400 }
    );
  }

  const openAt = (body.openAt ?? "").trim() || undefined;
  const closeAt = (body.closeAt ?? "").trim() || undefined;

  if (mode === "scheduled") {
    if (!openAt || !TIME_RE.test(openAt)) {
      return NextResponse.json(
        { error: "กรุณาระบุเวลาเปิดอัตโนมัติในรูปแบบ HH:MM (เช่น 17:00)" },
        { status: 400 }
      );
    }
    if (closeAt && !TIME_RE.test(closeAt)) {
      return NextResponse.json(
        { error: "กรุณาระบุเวลาปิดอัตโนมัติในรูปแบบ HH:MM (เช่น 21:00)" },
        { status: 400 }
      );
    }
  }

  const now = new Date().toISOString();
  const gate: CheckinDayGate = {
    date,
    mode,
    ...(openAt ? { openAt } : {}),
    ...(closeAt ? { closeAt } : {}),
    updatedAt: now,
    updatedBy: user.username,
  };

  const gates = await writeCheckinGate(gate);

  publishRealtimeEvent({
    type: "checkin_updated",
    tournamentId: "cmu-badminton-2569",
    timestamp: now,
    payload: { gateDate: date, mode, openAt, closeAt },
  });

  return NextResponse.json({ gate, gates });
}
