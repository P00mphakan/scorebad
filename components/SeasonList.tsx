"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { thaiTime } from "@/components/RosterView";
import type { TournamentRecord } from "@/lib/types";

const FIELD =
  "h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-purple-600";
const STATUS = { draft: "กำลังเตรียม", active: "กำลังใช้งาน", archived: "จบแล้ว" };

/** Opens a new competition year with its entry period, and lists the existing ones. */
export default function SeasonList({ tournaments }: { tournaments: TournamentRecord[] }) {
  const router = useRouter();
  const [season, setSeason] = useState(() =>
    String(Math.max(...tournaments.map((t) => Number(t.season) || 0)) + 1)
  );
  const [openAt, setOpenAt] = useState("");
  const [closeAt, setCloseAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ season, entryOpenAt: openAt, entryCloseAt: closeAt }),
      });
      if (res.ok) {
        router.push(`/admin/year/${season.trim()}`);
        return;
      }
      setError(((await res.json()) as { error?: string }).error ?? "เปิดปีใหม่ไม่สำเร็จ");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    }
    setBusy(false);
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="border-b border-slate-200 bg-white px-4 py-3 md:px-8">
        <div className="mx-auto flex max-w-4xl items-center gap-3">
          <Link
            href="/"
            aria-label="กลับหน้าหลัก"
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="text-lg font-black">ปีการแข่งขัน</h1>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
        <form onSubmit={create} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 md:p-6">
          <div>
            <h2 className="text-base font-black">เปิดปีใหม่</h2>
            <p className="mt-1 text-sm text-slate-600">
              ผู้จัดการทีมเริ่มกรอกรายชื่อได้เมื่อถึงเวลาเปิดรับ หน้าเว็บหลักยังแสดงปีเดิมจนกว่าจะกดเปิดใช้งานปีใหม่
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-xs text-slate-600">
              ปีการแข่งขัน (พ.ศ.)
              <input
                required
                inputMode="numeric"
                maxLength={4}
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                className={FIELD}
              />
            </label>
            <label className="grid gap-1 text-xs text-slate-600">
              เปิดรับรายชื่อ (ปี ค.ศ.)
              <input
                type="datetime-local"
                required
                value={openAt}
                onChange={(e) => setOpenAt(e.target.value)}
                className={FIELD}
              />
            </label>
            <label className="grid gap-1 text-xs text-slate-600">
              ปิดรับรายชื่อ (ปี ค.ศ.)
              <input
                type="datetime-local"
                required
                value={closeAt}
                onChange={(e) => setCloseAt(e.target.value)}
                className={FIELD}
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="text-sm font-semibold text-rose-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-purple-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-50"
          >
            เปิดปี {season}
          </button>
        </form>

        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {[...tournaments]
            .sort((a, b) => b.season.localeCompare(a.season))
            .map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6">
                <div>
                  <p className="text-sm font-bold">
                    ปี {t.season} <span className="font-normal text-slate-600">· {STATUS[t.status]}</span>
                  </p>
                  {t.status === "draft" && t.entryOpenAt && t.entryCloseAt && (
                    <p className="text-xs text-slate-600">
                      รับรายชื่อ {thaiTime(t.entryOpenAt)} ถึง {thaiTime(t.entryCloseAt)}
                    </p>
                  )}
                </div>
                {t.status !== "draft" && (
                  <Link
                    href={`/stats?year=${t.season}`}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50"
                  >
                    ดูสถิติ
                  </Link>
                )}
                {t.status === "draft" && (
                  <Link
                    href={`/admin/year/${t.season}`}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50"
                  >
                    ตั้งค่าและแบ่งสาย
                  </Link>
                )}
              </li>
            ))}
        </ul>
      </div>
    </main>
  );
}
