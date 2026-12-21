"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, CheckCircle2, Lock, Mail, Phone, Save, User } from "lucide-react";
import type { SessionUser } from "@/lib/types";

export default function ProfileEditor({ initialUser }: { initialUser: SessionUser }) {
  const router = useRouter();
  const [user, setUser] = useState(initialUser);
  const [displayName, setDisplayName] = useState(initialUser.displayName);
  const [email, setEmail] = useState(initialUser.email);
  const [organization, setOrganization] = useState(initialUser.organization ?? "");
  const [phone, setPhone] = useState(initialUser.phone ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [passMsg, setPassMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPass, setSavingPass] = useState(false);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "profile",
          displayName,
          email,
          organization,
          phone,
        }),
      });
      const data = (await res.json()) as { user?: SessionUser; message?: string; error?: string };
      if (!res.ok) {
        setProfileMsg({ type: "error", text: data.error ?? "บันทึกข้อมูลไม่สำเร็จ" });
        setSavingProfile(false);
        return;
      }
      if (data.user) setUser(data.user);
      setProfileMsg({ type: "ok", text: data.message ?? "บันทึกเรียบร้อยแล้ว" });
      router.refresh();
    } catch {
      setProfileMsg({ type: "error", text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    setPassMsg(null);
    if (newPassword !== confirmPassword) {
      setPassMsg({ type: "error", text: "รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน" });
      return;
    }
    setSavingPass(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "password",
          currentPassword,
          newPassword,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setPassMsg({ type: "error", text: data.error ?? "เปลี่ยนรหัสผ่านไม่สำเร็จ" });
        setSavingPass(false);
        return;
      }
      setPassMsg({ type: "ok", text: data.message ?? "เปลี่ยนรหัสผ่านเรียบร้อยแล้ว" });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      setPassMsg({ type: "error", text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    } finally {
      setSavingPass(false);
    }
  }

  const roleLabel =
    user.role === "admin"
      ? "ผู้ดูแลระบบ (admin)"
      : user.role === "referee"
      ? "กรรมการสนาม (referee)"
      : "รออนุมัติสิทธิ์ (pending)";

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <p className="text-[11px] font-bold text-purple-700">CMU Badminton</p>
              <h1 className="text-lg font-black">แก้ไขโปรไฟล์ส่วนตัว</h1>
            </div>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              user.role === "pending"
                ? "bg-amber-100 text-amber-800"
                : "bg-emerald-100 text-emerald-800"
            }`}
          >
            {roleLabel}
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
        {user.role === "pending" && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900">
            บัญชีของคุณยังอยู่ในสถานะรออนุมัติสิทธิ์จาก Admin จึงยังไม่สามารถบันทึกคะแนนได้
          </div>
        )}

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-base font-black">ข้อมูลส่วนตัว</h2>
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  ชื่อ-นามสกุล
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-purple-600 focus:bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  อีเมล (Email)
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-purple-600 focus:bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  หน่วยงาน/คณะ
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-purple-600 focus:bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  เบอร์โทรศัพท์
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-purple-600 focus:bg-white"
                  />
                </div>
              </div>
            </div>

            {profileMsg && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold ${
                  profileMsg.type === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {profileMsg.type === "ok" && <CheckCircle2 className="h-4 w-4" />}
                {profileMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-xl bg-purple-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? "กำลังบันทึก..." : "บันทึกข้อมูลโปรไฟล์"}
            </button>
          </form>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-base font-black">เปลี่ยนรหัสผ่าน</h2>
          <form onSubmit={savePassword} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                รหัสผ่านปัจจุบัน
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)
                </label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  ยืนยันรหัสผ่านใหม่
                </label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>
            </div>

            {passMsg && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold ${
                  passMsg.type === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {passMsg.type === "ok" && <CheckCircle2 className="h-4 w-4" />}
                {passMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={savingPass}
              className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {savingPass ? "กำลังเปลี่ยน..." : "เปลี่ยนรหัสผ่าน"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
