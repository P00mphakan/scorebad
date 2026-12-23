import crypto from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { dbCompareAndSetJson } from "@/lib/db";
import { buildDraw, drawEntries, scheduleDraw, type Draw } from "@/lib/draw";
import { isAdmin } from "@/lib/roles";
import { allEntriesClosed, playSettings, usesRoster } from "@/lib/roster";
import { readRosters } from "@/lib/roster-store";
import { drawKey, readDraw } from "@/lib/season";
import { verifySameOrigin } from "@/lib/security";
import { readTournaments } from "@/lib/store";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Admin: draw the brackets, reschedule them, or clear the draw. Only before the year is opened. */
export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const user = await getServerSession();
  if (!user || !isAdmin(user.role)) return fail("เฉพาะ Admin เท่านั้นที่แบ่งสายได้", 403);

  const body = (await req.json()) as {
    tournamentId?: string;
    action?: "draw" | "schedule" | "clear";
    seeds?: Record<string, unknown>;
    expectedVersion?: number;
  };
  const tournament = (await readTournaments()).find((t) => t.id === body.tournamentId);
  if (!tournament) return fail("ไม่พบปีการแข่งขัน", 404);
  if (!usesRoster(tournament)) return fail("ปีนี้เปิดแข่งหรือปิดไปแล้ว แบ่งสายใหม่ไม่ได้", 409);

  const current = await readDraw(tournament.id);
  const version = current?.version ?? 0;
  if (body.expectedVersion !== version) {
    return fail("สายแข่งเพิ่งถูกแก้ไขจากที่อื่น กรุณารีเฟรชหน้าก่อน", 409);
  }

  let result: Pick<Draw, "matches" | "warnings" | "scheduleWarnings">;
  try {
    if (body.action === "draw") {
      if (!allEntriesClosed(tournament)) {
        return fail("แบ่งสายได้หลังปิดรับรายชื่อครบทุกหน่วยงานแล้วเท่านั้น", 409);
      }
      const entries = drawEntries(await readRosters(tournament.id));
      const seeds: Record<string, number> = {};
      const taken = new Set<string>();
      for (const [id, rank] of Object.entries(body.seeds ?? {})) {
        const entry = entries.find((e) => e.id === id);
        if (!entry || !Number.isInteger(rank) || Number(rank) < 1 || Number(rank) > 16) {
          return fail("ข้อมูลมือวางไม่ถูกต้อง กรุณารีเฟรชหน้าก่อน", 400);
        }
        if (taken.has(`${entry.category}:${rank}`)) return fail(`มือวางอันดับ ${rank} ซ้ำกันในประเภทเดียวกัน`, 400);
        taken.add(`${entry.category}:${rank}`);
        seeds[id] = Number(rank);
      }
      const drawn = buildDraw(tournament.season, entries, seeds, (max) => crypto.randomInt(max));
      if (drawn.matches.length === 0) return fail("ยังไม่มีประเภทใดที่ส่งรายชื่อถึง 2 รายการ", 400);
      const scheduled = scheduleDraw(drawn.matches, playSettings(tournament));
      result = {
        matches: scheduled.matches,
        warnings: drawn.warnings,
        scheduleWarnings: scheduled.warnings,
      };
    } else if (body.action === "schedule") {
      if (!current?.matches.length) return fail("ยังไม่ได้แบ่งสาย", 409);
      const scheduled = scheduleDraw(current.matches, playSettings(tournament));
      result = {
        matches: scheduled.matches,
        warnings: current.warnings,
        scheduleWarnings: scheduled.warnings,
      };
    } else if (body.action === "clear") {
      result = { matches: [], warnings: [], scheduleWarnings: [] };
    } else {
      return fail("คำสั่งไม่ถูกต้อง", 400);
    }
  } catch (e) {
    return fail(e instanceof Error ? e.message : "แบ่งสายไม่สำเร็จ", 400);
  }

  const draw: Draw = {
    tournamentId: tournament.id,
    version: version + 1,
    ...result,
    updatedAt: new Date().toISOString(),
    updatedBy: user.username,
  };
  if (!(await dbCompareAndSetJson(drawKey(tournament.id), version, draw))) {
    return fail("สายแข่งเพิ่งถูกแก้ไขจากที่อื่น กรุณารีเฟรชหน้าก่อน", 409);
  }
  return NextResponse.json({ draw });
}
