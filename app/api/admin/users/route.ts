import { NextResponse } from "next/server";
import {
  createUserAccount,
  deleteUserAccount,
  getServerSession,
  listPublicUsers,
  updateUserAccount,
} from "@/lib/auth";
import { publishRealtimeEvent } from "@/lib/realtime";

async function requireAdmin() {
  const user = await getServerSession();
  if (!user) return { error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }) };
  if (user.role !== "admin") {
    return { error: NextResponse.json({ error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น" }, { status: 403 }) };
  }
  return { user };
}

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  return NextResponse.json({ users: await listPublicUsers() });
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  try {
    const body = (await req.json()) as {
      username?: string;
      email?: string;
      displayName?: string;
      password?: string;
      organization?: string;
      phone?: string;
      role?: "admin" | "referee" | "pending";
      assignedCourts?: number[];
    };
    const created = await createUserAccount({
      username: body.username,
      email: body.email ?? "",
      displayName: body.displayName ?? "",
      password: body.password ?? "",
      organization: body.organization,
      phone: body.phone,
      role: body.role === "admin" ? "admin" : body.role === "pending" ? "pending" : "referee",
      assignedCourts: body.assignedCourts,
    });
    publishRealtimeEvent({ type: "users_updated", timestamp: new Date().toISOString() });
    return NextResponse.json({ user: created, users: await listPublicUsers() }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "เพิ่มผู้ใช้ไม่สำเร็จ" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  try {
    const body = (await req.json()) as {
      username?: string;
      displayName?: string;
      email?: string;
      organization?: string;
      phone?: string;
      role?: "admin" | "referee" | "pending";
      assignedCourts?: number[];
      password?: string;
    };
    if (!body.username) {
      return NextResponse.json({ error: "กรุณาระบุชื่อผู้ใช้" }, { status: 400 });
    }
    const updated = await updateUserAccount(body.username, {
      displayName: body.displayName,
      email: body.email,
      organization: body.organization,
      phone: body.phone,
      role: body.role,
      assignedCourts: body.assignedCourts,
      password: body.password,
    });
    publishRealtimeEvent({ type: "users_updated", timestamp: new Date().toISOString() });
    return NextResponse.json({ user: updated, users: await listPublicUsers() });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "แก้ไขผู้ใช้ไม่สำเร็จ" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  try {
    const { searchParams } = new URL(req.url);
    const username = searchParams.get("username") ?? "";
    if (!username) {
      return NextResponse.json({ error: "กรุณาระบุชื่อผู้ใช้" }, { status: 400 });
    }
    await deleteUserAccount(username, auth.user.username);
    publishRealtimeEvent({ type: "users_updated", timestamp: new Date().toISOString() });
    return NextResponse.json({ users: await listPublicUsers() });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "ลบผู้ใช้ไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
