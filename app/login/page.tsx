"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  ShieldCheck,
  User,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "เข้าสู่ระบบไม่สำเร็จ");
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#0f2240] via-[#1b3a6b] to-[#2c5aa0] p-4">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-100 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          กลับหน้าหลักการแข่งขัน
        </Link>

        <div className="rounded-3xl bg-white p-6 shadow-2xl md:p-8">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-white p-1.5 shadow-lg ring-2 ring-purple-100">
              <img
                src="/cmu-logo.png"
                alt="CMU Logo"
                className="h-full w-full rounded-full object-contain"
              />
            </div>
            <h1 className="text-2xl font-black text-slate-900">เข้าสู่ระบบ CMU Badminton</h1>
            <p className="mt-1 text-sm text-slate-500">
              สำหรับผู้ดูแลระบบและกรรมการบันทึกผลการแข่งขัน
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                ชื่อผู้ใช้ (Username)
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="เช่น admin หรือ referee"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                รหัสผ่าน (Password)
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่าน"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-11 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 py-3 text-sm font-bold text-white shadow-lg shadow-blue-900/20 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {loading ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
            </button>
          </form>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            <div className="mb-1.5 flex items-center gap-1.5 font-bold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-blue-700" />
              บัญชีเริ่มต้นสำหรับผู้ดูแล/กรรมการ
            </div>
            <p className="leading-5">
              ผู้ดูแลระบบ: <code className="rounded bg-white px-1.5 py-0.5 font-bold text-slate-900">admin</code> /{" "}
              <code className="rounded bg-white px-1.5 py-0.5 font-bold text-slate-900">btms2026</code>
            </p>
            <p className="mt-1 leading-5">
              กรรมการสนาม: <code className="rounded bg-white px-1.5 py-0.5 font-bold text-slate-900">referee</code> /{" "}
              <code className="rounded bg-white px-1.5 py-0.5 font-bold text-slate-900">ref2026</code>
            </p>
            <p className="mt-2 text-[11px] text-slate-500">
              ยืนยันตัวตนด้วย scrypt hash และ HMAC-SHA256 HttpOnly cookie ฝั่งเซิร์ฟเวอร์ (เปลี่ยนรหัสผ่านเริ่มต้นได้ผ่านตัวแปร{" "}
              <code>BTMS_ADMIN_PASSWORD</code> และ <code>BTMS_REFEREE_PASSWORD</code>)
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
