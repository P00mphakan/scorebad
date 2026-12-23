import { NextResponse } from "next/server";
import {
  createUserAccount,
  deleteUserAccount,
  getServerSession,
  listPublicUsers,
  updateUserAccount,
} from "@/lib/auth";
import { publishRealtimeEvent } from "@/lib/realtime";
import { loadMatches, loadSeason } from "@/lib/season";
import { getPlayerEntries } from "@/lib/team-entries";
import { assignableRoles, canManageRole, isAdmin, isStaff } from "@/lib/roles";
import { verifySameOrigin } from "@/lib/security";
import type { SessionUser, UserRole } from "@/lib/types";

async function requireStaff(req?: Request) {
  const csrf = req ? verifySameOrigin(req) : null;
  if (csrf) return { error: csrf };
  const user = await getServerSession();
  if (!user) return { error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }) };
  if (!isStaff(user.role)) {
    return { error: NextResponse.json({ error: "เฉพาะเจ้าหน้าที่และ Admin เท่านั้น" }, { status: 403 }) };
  }
  return { user };
}

/** Staff only see the accounts they can appoint, without phone numbers. */
async function listUsersFor(actor: SessionUser) {
  const users = await listPublicUsers();
  if (isAdmin(actor.role)) return users;
  return users
    .filter((u) => canManageRole(actor.role, u.role))
    .map(({ phone: _phone, ...rest }) => rest);
}

export async function GET() {
  const auth = await requireStaff();
  if ("error" in auth) return auth.error;
  return NextResponse.json({ users: await listUsersFor(auth.user) });
}

export async function POST(req: Request) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  if (!isAdmin(auth.user.role)) {
    return NextResponse.json({ error: "เฉพาะ Admin เท่านั้นที่เพิ่มบัญชีได้" }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      username?: string;
      email?: string;
      displayName?: string;
      password?: string;
      organization?: string;
      phone?: string;
      role?: UserRole;
      assignedCourts?: number[];
    };
    const role = body.role ?? "referee";
    // Managers are appointed from the list, where their organization is chosen
    if (role === "manager" || !assignableRoles(auth.user.role).includes(role)) {
      return NextResponse.json({ error: "คุณไม่มีสิทธิ์กำหนดสิทธิ์ระดับนี้" }, { status: 403 });
    }
    const created = await createUserAccount(
      {
        username: body.username,
        email: body.email ?? "",
        displayName: body.displayName ?? "",
        password: body.password,
        organization: body.organization,
        phone: body.phone,
        role,
        assignedCourts: body.assignedCourts,
      },
      auth.user
    );
    publishRealtimeEvent({ type: "users_updated", timestamp: new Date().toISOString() });
    return NextResponse.json({ user: created, users: await listUsersFor(auth.user) }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "เพิ่มผู้ใช้ไม่สำเร็จ" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  try {
    const body = (await req.json()) as {
      username?: string;
      displayName?: string;
      email?: string;
      organization?: string;
      phone?: string;
      role?: UserRole;
      assignedCourts?: number[];
      password?: string;
      cmuAccount?: string;
      playerName?: string;
      managedOrg?: string;
      rejectStaffRequest?: boolean;
    };
    if (!body.username) {
      return NextResponse.json({ error: "กรุณาระบุชื่อผู้ใช้" }, { status: 400 });
    }
    if (body.playerName?.trim()) {
      const matches = await loadMatches(await loadSeason());
      if (getPlayerEntries(matches, [body.playerName]).length === 0) {
        return NextResponse.json({ error: "ไม่พบชื่อนี้ในสายแข่ง กรุณาตรวจตัวสะกด" }, { status: 400 });
      }
    }
    const updated = await updateUserAccount(
      body.username,
      {
        displayName: body.displayName,
        email: body.email,
        organization: body.organization,
        phone: body.phone,
        role: body.role,
        assignedCourts: body.assignedCourts,
        password: body.password,
        cmuAccount: body.cmuAccount,
        playerName: body.playerName,
        managedOrg: body.managedOrg,
        rejectStaffRequest: body.rejectStaffRequest,
      },
      auth.user
    );
    publishRealtimeEvent({ type: "users_updated", timestamp: new Date().toISOString() });
    return NextResponse.json({ user: updated, users: await listUsersFor(auth.user) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "แก้ไขผู้ใช้ไม่สำเร็จ" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await requireStaff(req);
  if ("error" in auth) return auth.error;
  try {
    const { searchParams } = new URL(req.url);
    const username = searchParams.get("username") ?? "";
    if (!username) {
      return NextResponse.json({ error: "กรุณาระบุชื่อผู้ใช้" }, { status: 400 });
    }
    await deleteUserAccount(username, auth.user);
    publishRealtimeEvent({ type: "users_updated", timestamp: new Date().toISOString() });
    return NextResponse.json({ users: await listUsersFor(auth.user) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "ลบผู้ใช้ไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
