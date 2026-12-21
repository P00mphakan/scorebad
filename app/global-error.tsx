"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    try {
      const key = "cmu_badminton_global_reload";
      const last = Number(sessionStorage.getItem(key) ?? "0");
      if (Date.now() - last > 10_000) {
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
      }
    } catch {
      // ignore
    }
  }, [error]);

  return (
    <html lang="th">
      <body className="flex min-h-screen items-center justify-center bg-[#f4f7fc] p-6 text-slate-900">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
          <h1 className="text-lg font-black text-slate-900">
            กำลังเชื่อมต่อเวอร์ชันล่าสุด...
          </h1>
          <p className="mt-2 text-xs text-slate-600">
            หากหน้าเว็บไม่รีโหลดอัตโนมัติ กรุณากดปุ่มด้านล่าง
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-purple-700 px-5 py-2.5 text-xs font-bold text-white"
            >
              รีโหลดหน้าเว็บ
            </button>
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700"
            >
              ลองใหม่
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
