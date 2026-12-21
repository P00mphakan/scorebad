"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, KeyRound, Lock, Mail } from "lucide-react";

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";

  const [step, setStep] = useState<"request" | "reset" | "done">(
    initialToken ? "reset" : "request"
  );
  const [email, setEmail] = useState("");
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialToken) {
      setToken(initialToken);
      setStep("reset");
    }
  }, [initialToken]);

  async function handleRequest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        resetToken?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "ไม่พบอีเมลนี้ในระบบ");
        setBusy(false);
        return;
      }
      setInfo(data.message ?? "สร้างคำขอรีเซ็ตเรียบร้อยแล้ว");
      if (data.resetToken) {
        setToken(data.resetToken);
      }
      setStep("reset");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError("รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "รีเซ็ตรหัสผ่านไม่สำเร็จ");
        setBusy(false);
        return;
      }
      setStep("done");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-3xl bg-white p-6 shadow-2xl md:p-8">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700">
          <KeyRound className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-black text-slate-900">รีเซ็ตรหัสผ่าน</h1>
        <p className="mt-1 text-xs text-slate-500">
          ใช้ได้ทั้งอีเมลทีมผู้จัด ผู้ดูแลระบบ และกรรมการสนาม
        </p>
      </div>

      {step === "request" && (
        <form onSubmit={handleRequest} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              กรอกอีเมลที่ลงทะเบียนไว้
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@cmu.ac.th"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-9 pr-3 text-sm outline-none focus:border-purple-600 focus:bg-white"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-purple-700 py-3 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-60"
          >
            {busy ? "กำลังตรวจสอบ..." : "ขอรหัสรีเซ็ตรหัสผ่าน"}
          </button>
        </form>
      )}

      {step === "reset" && (
        <form onSubmit={handleReset} className="space-y-4">
          {info && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-900">
              {info}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              รหัส/โทเค็นรีเซ็ต (หมดอายุใน 15 นาที)
            </label>
            <input
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="วางโทเค็นรีเซ็ต"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs outline-none focus:border-purple-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                required
                minLength={6}
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="ตั้งรหัสผ่านใหม่"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-purple-600 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              ยืนยันรหัสผ่านใหม่
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                required
                minLength={6}
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-purple-600 focus:bg-white"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {busy ? "กำลังบันทึก..." : "ยืนยันเปลี่ยนรหัสผ่าน"}
          </button>
        </form>
      )}

      {step === "done" && (
        <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <h2 className="text-lg font-black text-emerald-900">เปลี่ยนรหัสผ่านสำเร็จแล้ว!</h2>
          <p className="text-xs text-emerald-800">
            คุณสามารถเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที
          </p>
          <Link
            href="/login"
            className="inline-block w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white"
          >
            ไปหน้าเข้าสู่ระบบ
          </Link>
        </div>
      )}
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#1b1236] via-[#342167] to-[#2e6f5e] p-4">
      <div className="w-full max-w-md">
        <Link
          href="/login"
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-purple-100 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          กลับหน้าเข้าสู่ระบบ
        </Link>
        <Suspense fallback={<div className="rounded-3xl bg-white p-8 text-center text-sm">กำลังโหลด...</div>}>
          <ForgotPasswordForm />
        </Suspense>
      </div>
    </main>
  );
}
