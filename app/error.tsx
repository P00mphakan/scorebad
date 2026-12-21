"use client";

import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    const msg = error?.message ?? "";
    const isChunkError =
      msg.includes("ChunkLoadError") ||
      msg.includes("Loading chunk") ||
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("Importing a module script failed");

    if (isChunkError) {
      try {
        const key = "cmu_badminton_chunk_reload";
        const last = Number(sessionStorage.getItem(key) ?? "0");
        if (Date.now() - last > 10_000) {
          sessionStorage.setItem(key, String(Date.now()));
          window.location.reload();
        }
      } catch {
        // ignore storage restrictions
      }
    }
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f7fc] p-6 text-slate-900">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-100 text-2xl font-black text-purple-700">
          !
        </div>
        <h1 className="text-lg font-black text-slate-900">
          ระบบมีการอัปเดตเวอร์ชันใหม่
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          กรุณากดปุ่มด้านล่างเพื่อโหลดหน้าเว็บล่าสุด (ข้อมูลการแข่งขันทั้งหมดยังคงปลอดภัยในระบบ)
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-purple-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-purple-800"
          >
            รีโหลดหน้าเว็บ
          </button>
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            ลองใหม่
          </button>
        </div>
      </div>
    </main>
  );
}
