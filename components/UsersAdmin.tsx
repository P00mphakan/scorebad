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
import {
  assignableRoles,
  canManageRole,
  isAdmin,
  isStaff,
  ROLE_LABELS,
  canDecideRequest,
  STAFF_DUTY_LABELS,
} from "@/lib/roles";
import { ORG_NAMES, ORG_OPTIONS } from "@/lib/types";
import type { CourtConfig, SessionUser, UserRole } from "@/lib/types";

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
  const admin = isAdmin(currentUser.role);
  const grantable = assignableRoles(currentUser.role);
  const [users, setUsers] = useState<PublicUser[]>(initialUsers);
  // Account being made a team manager, until its organization is chosen
  const [pickingOrgFor, setPickingOrgFor] = useState<string | null>(null);
  // Applications first, then the original order
  const canDecide = (u: PublicUser) =>
    Boolean(u.staffRequest) && canDecideRequest(currentUser.role, u.staffRequest!.duty);
  const sortedUsers = [...users].sort((a, b) => Number(canDecide(b)) - Number(canDecide(a)));
  const requestCount = users.filter(canDecide).length;
  const managersOf = (org: string | undefined) =>
    org ? users.filter((u) => u.role === "manager" && u.managedOrg === org).map((u) => u.displayName) : [];
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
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
    patch: {
      role?: UserRole;
      assignedCourts?: number[];
      cmuAccount?: string;
      playerName?: string;
      managedOrg?: string;
      rejectStaffRequest?: boolean;
    }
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

  function handleLinkCmu(u: PublicUser) {
    const input = window.prompt(
      `CMU Account ของ "${u.displayName}" (เช่น name@cmu.ac.th)\nตรวจสอบให้แน่ใจว่าเป็นเจ้าของบัญชีนี้จริง หากต้องการยกเลิกการผูกให้เว้นว่าง`,
      u.cmuAccount ?? ""
    );
    if (input === null || input.trim() === (u.cmuAccount ?? "")) return;
    handleUpdate(u.username, { cmuAccount: input });
  }

  function handleLinkPlayer(u: PublicUser) {
    const input = window.prompt(
      `ชื่อในสายแข่งของ ${u.cmuAccount}\nใช้เมื่อชื่อในสายต่างจากชื่อใน CMU Account หากต้องการยกเลิกให้เว้นว่าง`,
      u.playerName ?? ""
    );
    if (input === null || input.trim() === (u.playerName ?? "")) return;
    handleUpdate(u.username, { playerName: input });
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
                {ROLE_LABELS[currentUser.role]} · CMU Badminton
              </p>
              <h1 className="text-lg font-black">{admin ? "จัดการผู้ใช้งานและสิทธิ์" : "แต่งตั้งผู้จัดการทีม"}</h1>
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

        {!admin && (
          <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
            ผู้ใช้ใหม่ให้เข้าสู่ระบบด้วย CMU Account ก่อนหนึ่งครั้ง แล้วรายชื่อจะขึ้นด้านล่างให้กำหนดสิทธิ์
          </p>
        )}

        {/* Add user form */}
        {admin && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-base font-black">
            <UserPlus className="h-5 w-5 text-purple-700" />
            เพิ่มบุคคล / ผู้ใช้งานใหม่
          </h2>
          <p className="-mt-2 mb-4 text-sm text-slate-600">
            ใส่ CMU Account ของเจ้าตัว เมื่อล็อกอินด้วยบัญชีนี้จะได้สิทธิ์ที่กำหนดทันที
          </p>
          <form onSubmit={handleAdd} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="CMU Account (name@cmu.ac.th)"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-purple-500 focus:bg-white"
            />
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="ชื่อ-นามสกุล"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-purple-500 focus:bg-white"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "admin" | "referee")}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold"
            >
              <option value="referee">สิทธิ์: {ROLE_LABELS.referee}</option>
              {grantable.includes("admin") && (
                <option value="admin">สิทธิ์: {ROLE_LABELS.admin}</option>
              )}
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
        )}

        {/* Users table */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="flex items-center gap-2 text-base font-black">
              <Users className="h-5 w-5 text-purple-700" />
              รายชื่อผู้ใช้งาน ({users.length})
              {requestCount > 0 && (
                <span className="text-sm font-bold text-amber-800">
                  รออนุมัติ {requestCount} คน
                </span>
              )}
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
                {sortedUsers.map((u) => {
                  const userCourts = u.assignedCourts ?? courtNums;
                  const isSelf = u.username === currentUser.username;
                  const manageable = !isSelf && canManageRole(currentUser.role, u.role);
                  const pickingOrg = pickingOrgFor === u.username;
                  return (
                    <tr
                      key={u.username}
                      className={`border-b border-slate-100 ${
                        u.staffRequest ? "bg-amber-50/70" : ""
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
                        {admin && (manageable || isSelf) ? (
                          <button
                            type="button"
                            onClick={() => handleLinkCmu(u)}
                            className="mt-1 text-[11px] font-bold text-purple-700 hover:underline"
                          >
                            {u.cmuAccount ? `CMU: ${u.cmuAccount}` : "ผูก CMU Account"}
                          </button>
                        ) : (
                          u.cmuAccount && (
                            <div className="mt-1 text-[11px] text-slate-600">CMU: {u.cmuAccount}</div>
                          )
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{u.displayName}</div>
                        <div className="text-[10px] text-slate-500">
                          {[u.organization, u.phone].filter(Boolean).join(" · ") || "-"}
                        </div>
                        {admin && u.cmuAccount && (manageable || isSelf) && (
                          <button
                            type="button"
                            onClick={() => handleLinkPlayer(u)}
                            className="mt-1 text-[11px] font-bold text-purple-700 hover:underline"
                          >
                            {u.playerName ? `ชื่อในสาย: ${u.playerName}` : "ผูกชื่อในสายแข่ง"}
                          </button>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Shield className="h-3.5 w-3.5 text-purple-600" />
                          <select
                            aria-label={`สิทธิ์ของ ${u.displayName}`}
                            value={pickingOrg ? "manager" : u.role}
                            disabled={!manageable}
                            onChange={(e) => {
                              const next = e.target.value as UserRole;
                              if (next === "manager") {
                                setPickingOrgFor(u.username);
                                return;
                              }
                              setPickingOrgFor(null);
                              if (next !== u.role) handleUpdate(u.username, { role: next });
                            }}
                            className={`rounded-lg border px-2 py-1 text-xs font-bold ${
                              u.staffRequest
                                ? "border-amber-300 bg-amber-100 text-amber-900"
                                : "border-slate-200 bg-white"
                            } disabled:opacity-70`}
                          >
                            {!grantable.includes(u.role) && (
                              <option value={u.role}>{ROLE_LABELS[u.role]}</option>
                            )}
                            {grantable.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                          {(pickingOrg || u.role === "manager") && (
                            <select
                              aria-label={`คณะที่ ${u.displayName} ดูแล`}
                              value={u.managedOrg ?? ""}
                              disabled={!manageable}
                              onChange={(e) => {
                                setPickingOrgFor(null);
                                handleUpdate(u.username, {
                                  role: "manager",
                                  managedOrg: e.target.value,
                                });
                              }}
                              className="max-w-[180px] rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                            >
                              <option value="" disabled>
                                เลือกคณะ/หน่วยงาน
                              </option>
                              {ORG_OPTIONS.map(([code, name]) => (
                                <option key={code} value={code}>
                                  {code} - {name}
                                </option>
                              ))}
                            </select>
                          )}
                          {u.staffRequest && canDecide(u) && (
                            <>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdate(
                                  u.username,
                                  u.staffRequest!.duty === "manager"
                                    ? { role: "manager", managedOrg: u.staffRequest!.org }
                                    : { role: "referee", assignedCourts: [1, 3, 4, 6] }
                                )
                              }
                              className="rounded-lg bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white"
                            >
                              อนุมัติ
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdate(u.username, { rejectStaffRequest: true })}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700"
                            >
                              ไม่อนุมัติ
                            </button>
                            </>
                          )}
                        </div>
                        {u.staffRequest && (
                          <p className="mt-1 text-[11px] text-amber-900">
                            สมัครเป็น{STAFF_DUTY_LABELS[u.staffRequest.duty]}
                            {u.staffRequest.org && ` ${ORG_NAMES[u.staffRequest.org]} (${u.staffRequest.org})`}
                            {managersOf(u.staffRequest.org).length > 0 && (
                              <span className="block">
                                หน่วยงานนี้มีผู้จัดการทีมแล้ว: {managersOf(u.staffRequest.org).join(", ")}
                              </span>
                            )}
                          </p>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          {!isStaff(u.role) && <span className="text-slate-500">-</span>}
                          {isStaff(u.role) && courtNums.map((c) => {
                            const active = userCourts.includes(c);
                            return (
                              <button
                                key={c}
                                type="button"
                                disabled={!admin || !(manageable || isSelf)}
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
                        {admin && (
                        <button
                          disabled={!manageable}
                          onClick={() => handleDelete(u.username)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          ลบ
                        </button>
                        )}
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
