import type { CheckinDayGate, CheckinGateMode, CheckinRecord } from "./types";

export function makeDayCheckinKey(dateStr: string | undefined, baseKey: string): string {
  return dateStr ? `${dateStr}|${baseKey}` : baseKey;
}

export function getCheckinRecordForDay(
  checkins: Record<string, CheckinRecord>,
  dateStr: string | undefined,
  baseKey: string
): CheckinRecord | undefined {
  if (!dateStr) return checkins[baseKey];
  const dayKey = `${dateStr}|${baseKey}`;
  if (checkins[dayKey]) return checkins[dayKey];
  // Legacy fallback: only match records without date prefix if checkedInAt falls on the exact same Thai date
  const legacy = checkins[baseKey];
  if (legacy?.checkedInAt) {
    const recDate = getBangkokNowParts(new Date(legacy.checkedInAt)).thaiDateStr;
    if (recDate === dateStr) return legacy;
  }
  return undefined;
}

export function parseThaiDateNum(dateStr: string): number {
  const [dd, mm, yyyy] = dateStr.split("/").map(Number);
  return (yyyy || 0) * 10000 + (mm || 0) * 100 + (dd || 0);
}

export function getBangkokNowParts(now: Date = new Date()): {
  thaiDateStr: string;
  thaiDateNum: number;
  minutesOfDay: number;
  timeStr: string;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const dd = get("day");
  const mm = get("month");
  const yyyyCE = Number(get("year"));
  const yyyyBE = yyyyCE + 543;
  const hh = Number(get("hour")) % 24;
  const min = Number(get("minute"));
  const thaiDateStr = `${dd}/${mm}/${yyyyBE}`;
  return {
    thaiDateStr,
    thaiDateNum: parseThaiDateNum(thaiDateStr),
    minutesOfDay: hh * 60 + min,
    timeStr: `${String(hh).padStart(2, "0")}:${String(min).padStart(2, "0")}`,
  };
}

function parseTimeToMinutes(hhmm?: string): number | null {
  if (!hhmm) return null;
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export type GateEvaluation = {
  isOpen: boolean;
  mode: CheckinGateMode;
  reason: string;
  openAt?: string;
  closeAt?: string;
};

/**
 * Evaluates whether public check-in is currently open for a given Thai BE date ("DD/MM/YYYY").
 * Default when no gate is configured: CLOSED (Admin must turn on Power Switch or schedule it).
 */
export function evaluateCheckinGate(
  dateStr: string,
  gates: Record<string, CheckinDayGate>,
  now: Date = new Date()
): GateEvaluation {
  const gate = dateStr ? gates[dateStr] : undefined;
  if (!gate || gate.mode === "closed") {
    return {
      isOpen: false,
      mode: "closed",
      reason: "ระบบยังปิดรับเช็กอินอยู่ (รอ Admin เปิดระบบ Check-in)",
    };
  }

  if (gate.mode === "open") {
    return {
      isOpen: true,
      mode: "open",
      reason: "เปิดรับเช็กอินแล้ว (Admin เปิดระบบ)",
      openAt: gate.openAt,
      closeAt: gate.closeAt,
    };
  }

  // mode === "scheduled"
  const openMin = parseTimeToMinutes(gate.openAt);
  const closeMin = parseTimeToMinutes(gate.closeAt);
  if (openMin === null) {
    return {
      isOpen: false,
      mode: "scheduled",
      reason: "ยังไม่ได้ระบุเวลาเปิดเช็กอินอัตโนมัติ",
    };
  }

  const bkk = getBangkokNowParts(now);
  const targetNum = parseThaiDateNum(dateStr);

  if (bkk.thaiDateNum < targetNum) {
    return {
      isOpen: false,
      mode: "scheduled",
      openAt: gate.openAt,
      closeAt: gate.closeAt,
      reason: `ระบบจะเปิดให้เช็กอินอัตโนมัติวันที่ ${dateStr} เวลา ${gate.openAt} น.`,
    };
  }

  if (bkk.thaiDateNum > targetNum) {
    return {
      isOpen: false,
      mode: "scheduled",
      openAt: gate.openAt,
      closeAt: gate.closeAt,
      reason: `ปิดรับเช็กอินแล้ว (ผ่านวันที่ ${dateStr})`,
    };
  }

  if (bkk.minutesOfDay < openMin) {
    return {
      isOpen: false,
      mode: "scheduled",
      openAt: gate.openAt,
      closeAt: gate.closeAt,
      reason: `ระบบจะเปิดให้เช็กอินอัตโนมัติ เวลา ${gate.openAt} น. (ขณะนี้ ${bkk.timeStr} น.)`,
    };
  }

  if (closeMin !== null && bkk.minutesOfDay >= closeMin) {
    return {
      isOpen: false,
      mode: "scheduled",
      openAt: gate.openAt,
      closeAt: gate.closeAt,
      reason: `ปิดรับเช็กอินอัตโนมัติแล้ว (ปิดเวลา ${gate.closeAt} น.)`,
    };
  }

  return {
    isOpen: true,
    mode: "scheduled",
    openAt: gate.openAt,
    closeAt: gate.closeAt,
    reason: gate.closeAt
      ? `เปิดรับเช็กอินอัตโนมัติ (${gate.openAt}–${gate.closeAt} น.)`
      : `เปิดรับเช็กอินอัตโนมัติ (ตั้งแต่ ${gate.openAt} น.)`,
  };
}
