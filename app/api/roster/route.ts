import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { isAdmin } from "@/lib/roles";
import { reopenRoster, RosterError, saveRoster } from "@/lib/roster-store";
import { verifySameOrigin } from "@/lib/security";

function failure(e: unknown) {
  if (e instanceof RosterError) {
    return NextResponse.json({ error: e.message }, { status: e.status });
  }
  // cleanRoster reports problems with the submitted names as plain errors
  return NextResponse.json(
    { error: e instanceof Error ? e.message : "บันทึกรายชื่อไม่สำเร็จ" },
    { status: 400 }
  );
}

/** Save a draft, or submit it. Submitting locks the roster. */
export async function PUT(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const user = await getServerSession();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  if (user.role !== "manager" || !user.managedOrg) {
    return NextResponse.json({ error: "เฉพาะผู้จัดการทีมเท่านั้นที่แก้ไขรายชื่อได้" }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      tournamentId?: string;
      athletes?: unknown;
      entries?: unknown;
      expectedVersion?: number;
      submit?: boolean;
    };
    const roster = await saveRoster({
      tournamentId: String(body.tournamentId ?? ""),
      org: user.managedOrg, // from the session, so managers only reach their own roster
      athletes: body.athletes,
      entries: body.entries,
      expectedVersion: Number.isInteger(body.expectedVersion) ? body.expectedVersion! : -1,
      submit: body.submit === true,
      actor: user.username,
      actorName: user.displayName,
    });
    return NextResponse.json({ roster });
  } catch (e) {
    return failure(e);
  }
}

/** Admin unlocks a submitted roster so the manager can correct it. */
export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const user = await getServerSession();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  if (!isAdmin(user.role)) {
    return NextResponse.json({ error: "เฉพาะ Admin เท่านั้นที่ปลดล็อกรายชื่อได้" }, { status: 403 });
  }
  try {
    const body = (await req.json()) as { action?: string; tournamentId?: string; org?: string };
    if (body.action !== "reopen") {
      return NextResponse.json({ error: "คำสั่งไม่ถูกต้อง" }, { status: 400 });
    }
    const roster = await reopenRoster(
      String(body.tournamentId ?? ""),
      String(body.org ?? ""),
      user.username
    );
    return NextResponse.json({ roster });
  } catch (e) {
    return failure(e);
  }
}
