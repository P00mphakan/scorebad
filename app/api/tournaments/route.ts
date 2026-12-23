import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { isAdmin } from "@/lib/roles";
import { getDbBackendLabel } from "@/lib/db";
import { isFullyScheduled } from "@/lib/draw";
import { publishRealtimeEvent } from "@/lib/realtime";
import { BUILT_IN_TOURNAMENT_ID, usesRoster } from "@/lib/roster";
import { readDraw, summarizeSeason } from "@/lib/season";
import { verifySameOrigin } from "@/lib/security";
import {
  readCourts,
  readTournaments,
  saveTournaments,
} from "@/lib/store";
import {
  CATEGORIES,
  ORG_NAMES,
  type CheckinDisplayMode,
  type PlayBlock,
  type TournamentRecord,
} from "@/lib/types";

type SettingsInput = {
  name?: unknown;
  entryOpenAt?: unknown; // "YYYY-MM-DDTHH:MM" in Bangkok time
  entryCloseAt?: unknown;
  entryCloseByOrg?: unknown; // organization code -> later deadline
  teamDates?: unknown; // "YYYY-MM-DD"
  pairDates?: unknown;
  play?: Partial<Record<"team" | "pair", Partial<Record<keyof PlayBlock, unknown>>>>;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const moment = (v: unknown) =>
  new Date(typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? `${v}:00+07:00` : NaN);

function parsePeriod(input: SettingsInput): { open: Date; close: Date } | string {
  const open = moment(input.entryOpenAt);
  const close = moment(input.entryCloseAt);
  if (isNaN(open.getTime()) || isNaN(close.getTime())) return "กรุณากำหนดวันเวลาเปิดและปิดรับรายชื่อ";
  if (close <= open) return "เวลาปิดรับรายชื่อต้องอยู่หลังเวลาเปิดรับ";
  return { open, close };
}

function parseSettings(input: SettingsInput): Partial<TournamentRecord> | string {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 200) return "กรุณาระบุชื่อรายการ";
  const period = parsePeriod(input);
  if (typeof period === "string") return period;
  const { open, close } = period;

  const entryCloseByOrg: Record<string, string> = {};
  let lastClose = close;
  for (const [org, value] of Object.entries(input.entryCloseByOrg ?? {})) {
    if (!value) continue;
    const at = moment(value);
    if (!Object.hasOwn(ORG_NAMES, org) || isNaN(at.getTime())) return "เวลาปิดรับเฉพาะคณะไม่ถูกต้อง";
    if (at <= close) return `${org}: เวลาปิดรับเฉพาะคณะต้องอยู่หลังเวลาปิดรับปกติ`;
    entryCloseByOrg[org] = at.toISOString();
    if (at > lastClose) lastClose = at;
  }

  const days = (v: unknown): string[] | null => {
    if (!Array.isArray(v) || v.length > 31) return null;
    const list = [...new Set(v.map(String))].sort();
    return list.every((d) => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d))) ? list : null;
  };
  const team = days(input.teamDates);
  const pair = days(input.pairDates);
  if (!team || !pair) return "วันแข่งไม่ถูกต้อง";
  if (team.some((d) => pair.includes(d))) return "วันแข่งประเภททีมและประเภทคู่ต้องไม่ซ้ำกัน";
  const first = [...team, ...pair].sort()[0];
  if (first && new Date(`${first}T00:00:00+07:00`) < lastClose) return "วันแข่งวันแรกต้องอยู่หลังวันปิดรับรายชื่อ";

  const play = {} as Record<"team" | "pair", PlayBlock>;
  for (const kind of ["team", "pair"] as const) {
    const b = input.play?.[kind];
    const start = String(b?.start ?? "");
    const end = String(b?.end ?? "");
    const minutes = Number(b?.minutes);
    const courts = Number(b?.courts);
    if (!TIME.test(start) || !TIME.test(end) || end < start) return "เวลาเริ่มแข่งไม่ถูกต้อง";
    if (!Number.isInteger(minutes) || minutes < 10 || minutes > 240) return "เวลาต่อแมตช์ต้องอยู่ระหว่าง 10–240 นาที";
    if (!Number.isInteger(courts) || courts < 1 || courts > 30) return "จำนวนสนามต้องอยู่ระหว่าง 1–30";
    play[kind] = { start, end, minutes, courts };
  }

  const thai = (d: string) => {
    const [y, m, day] = d.split("-");
    return `${day}/${m}/${Number(y) + 543}`;
  };
  return {
    name,
    entryOpenAt: open.toISOString(),
    entryCloseAt: close.toISOString(),
    entryCloseByOrg,
    teamDates: team.map(thai),
    pairDates: pair.map(thai),
    play,
  };
}

export async function GET() {
  const [tournaments, courts] = await Promise.all([readTournaments(), readCourts()]);
  return NextResponse.json({
    backend: getDbBackendLabel(),
    courts,
    tournaments,
    categories: CATEGORIES,
    scoringRule: {
      minScore: 0,
      maxScore: 30,
      teamBestOf: 3,
      teamOrder: ["MD", "WD", "XD"],
    },
  });
}

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const user = await getServerSession();
  if (!user || !isAdmin(user.role)) {
    return NextResponse.json({ error: "เฉพาะ Admin เท่านั้น" }, { status: 403 });
  }

  const body = (await req.json()) as { season?: string } & SettingsInput;
  const season = body.season?.trim() ?? "";
  if (!/^25\d\d$/.test(season)) {
    return NextResponse.json({ error: "กรุณาระบุปีการแข่งขันเป็น พ.ศ. 4 หลัก เช่น 2570" }, { status: 400 });
  }
  const period = parsePeriod(body);
  if (typeof period === "string") return NextResponse.json({ error: period }, { status: 400 });
  const existing = await readTournaments();
  if (existing.some((t) => t.season === season)) {
    return NextResponse.json({ error: `มีปีการแข่งขัน ${season} อยู่แล้ว` }, { status: 409 });
  }

  const created: TournamentRecord = {
    id: `cmu-badminton-${season}`,
    name:
      (typeof body.name === "string" && body.name.trim().slice(0, 200)) ||
      `การแข่งขันกีฬาแบดมินตันบุคลากร มหาวิทยาลัยเชียงใหม่ ประจำปี ${season}`,
    season,
    status: "draft", // opened only after entries are drawn into brackets
    entryOpenAt: period.open.toISOString(),
    entryCloseAt: period.close.toISOString(),
    teamDates: [],
    pairDates: [],
    checkinDisplayMode: "day_play",
    createdAt: new Date().toISOString(),
  };
  const next = [created, ...existing];

  await saveTournaments(next);
  publishRealtimeEvent({ type: "tournaments_updated", timestamp: new Date().toISOString() });
  return NextResponse.json({ tournament: created, tournaments: next }, { status: 201 });
}

export async function PATCH(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const user = await getServerSession();
  if (!user || !isAdmin(user.role)) {
    return NextResponse.json({ error: "เฉพาะ Admin เท่านั้น" }, { status: 403 });
  }

  const body = (await req.json()) as {
    id?: string;
    action?: "activate" | "archive" | "set_checkin_mode" | "settings";
    checkinDisplayMode?: CheckinDisplayMode;
  } & SettingsInput;
  if (!body.id) {
    return NextResponse.json({ error: "กรุณาระบุรหัสรายการ" }, { status: 400 });
  }

  const existing = await readTournaments();
  const target = existing.find((t) => t.id === body.id);
  if (!target) {
    return NextResponse.json({ error: "ไม่พบรายการแข่งขัน" }, { status: 404 });
  }

  const now = new Date().toISOString();
  let next: TournamentRecord[];

  if (body.action === "set_checkin_mode") {
    const mode = body.checkinDisplayMode;
    if (mode !== "day_play" && mode !== "all") {
      return NextResponse.json(
        { error: "รูปแบบการแสดงผล Check-in ไม่ถูกต้อง" },
        { status: 400 }
      );
    }
    next = existing.map((t) =>
      t.id === body.id ? { ...t, checkinDisplayMode: mode } : t
    );
  } else if (body.action === "settings") {
    if (!usesRoster(target)) {
      return NextResponse.json({ error: "ปีนี้เปิดแข่งหรือปิดไปแล้ว แก้ไขไม่ได้" }, { status: 409 });
    }
    const parsed = parseSettings(body);
    if (typeof parsed === "string") return NextResponse.json({ error: parsed }, { status: 400 });
    next = existing.map((t) => (t.id === body.id ? { ...t, ...parsed } : t));
  } else if (body.action === "archive") {
    if (target.status !== "active") {
      return NextResponse.json({ error: "ปิดได้เฉพาะปีที่กำลังใช้งาน" }, { status: 409 });
    }
    const summary = await summarizeSeason(target);
    next = existing.map((t) =>
      t.id === body.id ? { ...t, status: "archived" as const, archivedAt: now, summary } : t
    );
  } else if (body.action === "activate") {
    if (target.id !== BUILT_IN_TOURNAMENT_ID) {
      const draw = await readDraw(target.id);
      if (!draw || !isFullyScheduled(draw.matches)) {
        return NextResponse.json(
          { error: "ต้องแบ่งสายและจัดวันเวลาแข่งให้ครบก่อนเปิดใช้งานปีนี้" },
          { status: 409 }
        );
      }
    }
    next = await Promise.all(
      existing.map(async (t) =>
        t.id === body.id
          ? { ...t, status: "active" as const }
          : t.status === "active"
          ? { ...t, status: "archived" as const, archivedAt: now, summary: await summarizeSeason(t) }
          : t
      )
    );
  } else {
    return NextResponse.json({ error: "คำสั่งไม่ถูกต้อง" }, { status: 400 });
  }

  await saveTournaments(next);
  publishRealtimeEvent({ type: "tournaments_updated", timestamp: now });
  return NextResponse.json({ tournaments: next });
}
