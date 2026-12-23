import Link from "next/link";
import { ArrowLeft, LogIn } from "lucide-react";

export default function LoginForm({
  toCheckin,
  cmuEnabled,
  error,
}: {
  toCheckin: boolean;
  cmuEnabled: boolean;
  error: string | null;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#1b1236] via-[#342167] to-[#2e6f5e] p-4">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-purple-100 hover:text-white"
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
              {toCheckin
                ? "เข้าสู่ระบบด้วย CMU Account เพื่อเช็คอินรายการของคุณ"
                : "สำหรับนักกีฬา ผู้จัดการทีม และเจ้าหน้าที่"}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
            >
              {error}
            </div>
          )}

          {cmuEnabled ? (
            <>
              {/* Plain link: this route redirects to the CMU sign-in page */}
              <a
                href={toCheckin ? "/api/auth/cmu/login?next=checkin" : "/api/auth/cmu/login"}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-purple-700 py-3 text-sm font-bold text-white shadow-lg shadow-purple-900/20 transition hover:bg-purple-800"
              >
                <LogIn className="h-4 w-4" />
                เข้าสู่ระบบด้วย CMU Account
              </a>
              <p className="mt-2 text-center text-xs text-slate-500">
                ต้องการเป็นผู้จัดการทีมหรือเจ้าหน้าที่ เข้าสู่ระบบแล้วกดสมัครในหน้าโปรไฟล์
              </p>
            </>
          ) : (
            <p className="text-center text-sm text-slate-600">
              ยังไม่เปิดให้เข้าสู่ระบบ กรุณาติดต่อผู้ดูแลระบบ
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
