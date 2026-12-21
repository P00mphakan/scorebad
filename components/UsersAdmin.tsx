"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import type { CourtConfig, SessionUser } from "@/lib/types";

type PublicUser = SessionUser & { createdAt?: string; updatedAt?: string };

export default function UsersAdmin({
  currentUser,
  initialUsers,
  initialCourts,
}: {
  currentUser: SessionUser;
  initialUsers: PublicUser[];
  initialCourts?: CourtConfig[];
}) {
  const courtNums = (initialCourts ?? [1, 2, 3, 4, 5, 6].map((n) => ({ number: n, name: `สนาม ${n}`, active: true }))).map(
    (c) => c.number
  );
  const [users, setUsers] = useState<PublicUser[]>(initialUsers);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [organization, setOrganization] = useState("");
  const [role, setRole] = useState<"admin" | "referee">("referee");
  const [courts, setCourts] = useState<number[]>(courtNums);
  const [msg, setMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  function toggleCourt(c: number, list: number[], setter: (v: number[]) => void) {
    if (list.includes(c)) setter(list.filter((x) => x !== c));
    else setter([...list, c].sort((a, b) => a - b));
  }

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          displayName,
          password,
          organization,
          role,
          assignedCourts: courts,
        }),
      });
      const data = (await res.json()) as { users?: PublicUser[]; error?: string };
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "เพิ่มผู้ใช้ไม่สำเร็จ" });
        setBusy(false);
        return;
      }
      if (data.users) setUsers(data.users);
      setEmail("");
      setDisplayName("");
      setPassword("");
      setOrganization("");
      setMsg({ type: "ok", text: "เพิ่มผู้ใช้งานใหม่เรียบร้อยแล้ว" });
    } catch {
      setMsg({ type: "error", text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdate(
    targetUsername: string,
    patch: { role?: "admin" | "referee" | "pending"; assignedCourts?: number[] }
  ) {
    setMsg(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: targetUsername, ...patch }),
      });
      const data = (await res.json()) as { users?: PublicUser[]; error?: string };
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "แก้ไขสิทธิ์ไม่สำเร็จ" });
        return;
      }
      if (data.users) setUsers(data.users);
      setMsg({ type: "ok", text: `อัปเดตสิทธิ์ของ "${targetUsername}" เรียบร้อยแล้ว` });
    } catch {
      setMsg({ type: "error", text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    }
  }

  async function handleDelete(targetUsername: string) {
    setMsg(null);
    try {
      const res = await fetch(
        `/api/admin/users?username=${encodeURIComponent(targetUsername)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { users?: PublicUser[]; error?: string };
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "ลบผู้ใช้ไม่สำเร็จ" });
        return;
      }
      if (data.users) setUsers(data.users);
      setMsg({ type: "ok", text: `ลบผู้ใช้ "${targetUsername}" แล้ว` });
    } catch {
      setMsg({ type: "error", text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <p className="text-[11px] font-bold text-purple-700">
                ADMIN ONLY · CMU Badminton
              </p>
              <h1 className="text-lg font-black">จัดการผู้ใช้งานและสิทธิ์ (admin / referee)</h1>
            </div>
          </div>
          <Link
            href="/admin/checkin"
            className="rounded-xl bg-purple-700 px-3.5 py-2 text-xs font-bold text-white"
          >
            ไปหน้ารายงานตัวนักกีฬา
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1280px] space-y-6 p-4 md:p-8">
        {msg && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
              msg.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {msg.text}
          </div>
        )}

        {/* Add user form */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-base font-black">
            <UserPlus className="h-5 w-5 text-purple-700" />
            เพิ่มบุคคล / ผู้ใช้งานใหม่
          </h2>
          <form onSubmit={handleAdd} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="อีเมล (เช่น ref1@cmu.ac.th)"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-purple-500 focus:bg-white"
            />
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="ชื่อ-นามสกุล"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-purple-500 focus:bg-white"
            />
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="รหัสผ่าน (อย่างน้อย 4 ตัว)"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-purple-500 focus:bg-white"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "admin" | "referee")}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold"
            >
              <option value="referee">สิทธิ์: referee (กรรมการสนาม)</option>
              <option value="admin">สิทธิ์: admin (ผู้ดูแลระบบ)</option>
            </select>
            <input
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="หน่วยงาน (ไม่บังคับ)"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-purple-500 focus:bg-white"
            />

            <div className="flex flex-wrap items-center gap-2 md:col-span-2 lg:col-span-3">
              <span className="text-xs font-bold text-slate-600">สนามที่รับผิดชอบ:</span>
              {courtNums.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCourt(c, courts, setCourts)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    courts.includes(c)
                      ? "bg-purple-700 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  สนาม {c}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy ? "กำลังเพิ่ม..." : "+ เพิ่มผู้ใช้"}
            </button>
          </form>
        </section>

        {/* Users table */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="flex items-center gap-2 text-base font-black">
              <Users className="h-5 w-5 text-purple-700" />
              รายชื่อผู้ใช้งานทั้งหมด ({users.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="p-3 font-bold">อีเมล / บัญชี</th>
                  <th className="p-3 font-bold">ชื่อ-นามสกุล / หน่วยงาน</th>
                  <th className="p-3 font-bold">สิทธิ์ (Role)</th>
                  <th className="p-3 font-bold">สนามที่ดูแล</th>
                  <th className="p-3 font-bold text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const userCourts = u.assignedCourts ?? courtNums;
                  return (
                    <tr
                      key={u.username}
                      className={`border-b border-slate-100 ${
                        u.role === "pending" ? "bg-amber-50/70" : ""
                      }`}
                    >
                      <td className="p-3">
                        <div className="font-mono font-bold text-slate-900">
                          {u.email}
                          {u.username === currentUser.username && (
                            <span className="ml-1.5 rounded bg-purple-100 px-1.5 py-0.5 font-sans text-[10px] text-purple-700">
                              คุณ
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500">@{u.username}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{u.displayName}</div>
                        <div className="text-[10px] text-slate-500">
                          {[u.organization, u.phone].filter(Boolean).join(" · ") || "-"}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Shield className="h-3.5 w-3.5 text-purple-600" />
                          <select
                            value={u.role}
                            onChange={(e) =>
                              handleUpdate(u.username, {
                                role: e.target.value as "admin" | "referee" | "pending",
                              })
                            }
                            className={`rounded-lg border px-2 py-1 text-xs font-bold ${
                              u.role === "pending"
                                ? "border-amber-300 bg-amber-100 text-amber-900"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <option value="pending">pending (รออนุมัติ)</option>
                            <option value="referee">referee (กรรมการ)</option>
                            <option value="admin">admin (ผู้ดูแล)</option>
                          </select>
                          {u.role === "pending" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdate(u.username, {
                                  role: "referee",
                                  assignedCourts: [1, 3, 4, 6],
                                })
                              }
                              className="rounded-lg bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white"
                            >
                              อนุมัติ
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          {courtNums.map((c) => {
                            const active = userCourts.includes(c);
                            return (
                              <button
                                key={c}
                                type="button"
                                onClick={() => {
                                  const next = active
                                    ? userCourts.filter((x) => x !== c)
                                    : [...userCourts, c].sort((a, b) => a - b);
                                  handleUpdate(u.username, { assignedCourts: next });
                                }}
                                className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                                  active
                                    ? "bg-purple-700 text-white"
                                    : "border border-slate-200 bg-slate-50 text-slate-400"
                                }`}
                              >
                                {c}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          disabled={u.username === currentUser.username}
                          onClick={() => handleDelete(u.username)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          ลบ
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
