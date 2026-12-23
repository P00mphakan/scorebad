import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { isAdmin } from "@/lib/roles";
import { loadMatches, loadSeason } from "@/lib/season";
import { publishRealtimeEvent } from "@/lib/realtime";
import { verifySameOrigin } from "@/lib/security";
import { readCourts, saveCourts } from "@/lib/store";

async function requireAdmin(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return { error: csrf };
  const user = await getServerSession();
  if (!user) return { error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }) };
  if (!isAdmin(user.role)) {
    return { error: NextResponse.json({ error: "เฉพาะ Admin เท่านั้น" }, { status: 403 }) };
  }
  return { user };
}

export async function GET() {
  const courts = await readCourts();
  return NextResponse.json({ courts });
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;

  const body = (await req.json()) as { number?: number; name?: string };
  const num = Number(body.number);
  if (!Number.isInteger(num) || num < 1 || num > 99) {
    return NextResponse.json({ error: "เลขสนามต้องเป็นจำนวนเต็ม 1–99" }, { status: 400 });
  }
  const courts = await readCourts();
  if (courts.some((c) => c.number === num)) {
    return NextResponse.json({ error: `สนาม ${num} มีอยู่ในระบบแล้ว` }, { status: 409 });
  }
  const name = body.name?.trim() || `สนาม ${num}`;
  const updated = await saveCourts([...courts, { number: num, name, active: true }]);
  publishRealtimeEvent({ type: "courts_updated", timestamp: new Date().toISOString() });
  return NextResponse.json({ courts: updated }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;

  const body = (await req.json()) as {
    number?: number;
    name?: string;
    active?: boolean;
  };
  const num = Number(body.number);
  const courts = await readCourts();
  const idx = courts.findIndex((c) => c.number === num);
  if (idx === -1) {
    return NextResponse.json({ error: `ไม่พบสนาม ${num}` }, { status: 404 });
  }

  // Safety check: warn if disabling a court that has an active LIVE match
  if (body.active === false) {
    const matches = await loadMatches(await loadSeason());
    const hasLive = matches.some((m) => m.court === num && m.status === "live");
    if (hasLive) {
      return NextResponse.json(
        { error: `ไม่สามารถปิดสนาม ${num} ได้ เพราะมีแมตช์กำลังแข่งขัน (LIVE) อยู่ กรุณาย้ายสนามหรือจบแมตช์ก่อน` },
        { status: 409 }
      );
    }
  }

  const next = [...courts];
  next[idx] = {
    ...next[idx],
    ...(body.name?.trim() ? { name: body.name.trim() } : {}),
    ...(typeof body.active === "boolean" ? { active: body.active } : {}),
  };
  const updated = await saveCourts(next);
  publishRealtimeEvent({ type: "courts_updated", timestamp: new Date().toISOString() });
  return NextResponse.json({ courts: updated });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(req.url);
  const num = Number(searchParams.get("number"));
  const courts = await readCourts();
  if (!courts.some((c) => c.number === num)) {
    return NextResponse.json({ error: `ไม่พบสนาม ${num}` }, { status: 404 });
  }
  if (courts.length <= 1) {
    return NextResponse.json({ error: "ต้องมีสนามอย่างน้อย 1 สนามในระบบ" }, { status: 400 });
  }

  const matches = await loadMatches(await loadSeason());
  const hasLive = matches.some((m) => m.court === num && m.status === "live");
  if (hasLive) {
    return NextResponse.json(
      { error: `ไม่สามารถลบสนาม ${num} ได้ เพราะมีแมตช์กำลังแข่งขัน (LIVE) อยู่` },
      { status: 409 }
    );
  }

  const updated = await saveCourts(courts.filter((c) => c.number !== num));
  publishRealtimeEvent({ type: "courts_updated", timestamp: new Date().toISOString() });
  return NextResponse.json({ courts: updated });
}
