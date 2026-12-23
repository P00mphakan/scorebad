"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import type { TeamEntry } from "@/lib/team-entries";
import { CATEGORIES } from "@/lib/types";

const MATCH_STATUS: Record<string, string> = {
  pending: "รอแข่ง",
  live: "กำลังแข่ง",
  finished: "จบแล้ว",
};

export default function TeamManager({
  orgName,
  entries,
  initialCheckedIn,
  today,
  gate,
  children,
}: {
  orgName: string;
  entries: TeamEntry[];
  initialCheckedIn: Record<string, string>;
  today: string;
  gate: { isOpen: boolean; reason: string };
  children?: ReactNode; // rosters for tournaments that accept entries
}) {
  const [checkedIn, setCheckedIn] = useState(initialCheckedIn);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function checkIn(entry: TeamEntry) {
    setBusyKey(entry.key);
    setMsg(null);
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: entry.key }),
      });
      const data = (await res.json()) as { record?: { checkedInAt: string }; error?: string };
      if (res.ok && data.record) {
        const at = data.record.checkedInAt;
        setCheckedIn((prev) => ({ ...prev, [entry.key]: at }));
        setMsg({ ok: true, text: `รายงานตัวแล้ว: ${entry.entryName}` });
      } else {
        setMsg({ ok: false, text: data.error ?? "รายงานตัวไม่สำเร็จ" });
      }
    } catch {
      setMsg({ ok: false, text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    } finally {
      setBusyKey(null);
    }
  }

  const playsToday = (e: TeamEntry) => e.matches.some((m) => m.date === today);
  const sections = [
    { id: "today", name: "แข่งวันนี้", list: entries.filter(playsToday) },
    ...CATEGORIES.map((c) => ({
      id: c.id,
      name: c.name,
      list: entries.filter((e) => e.category === c.id && !playsToday(e)),
    })),
  ].filter((s) => s.list.length > 0);
  const categoryName = (id: string) => CATEGORIES.find((c) => c.id === id)?.name;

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
          <div>
            <h1 className="text-lg font-black">ทีมของฉัน</h1>
            <p className="text-xs text-slate-600">{orgName}</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
        <p className="text-sm text-slate-600">
          วันนี้ {today}: {gate.reason}
        </p>
        {msg && (
          <p
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
              msg.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {msg.text}
          </p>
        )}

        {children}

        {sections.map(({ id, name, list }) => {
          return (
            <section key={id} className="rounded-2xl border border-slate-200 bg-white">
              <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-black md:px-5">
                {name}
              </h2>
              <ul className="divide-y divide-slate-100">
                {list.map((e) => {
                  const at = checkedIn[e.key];
                  return (
                    <li
                      key={e.key}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold">{e.entryName}</p>
                        {id === "today" && (
                          <p className="text-xs text-slate-600">{categoryName(e.category)}</p>
                        )}
                        {e.matches.map((m) => (
                          <p key={m.id} className="mt-0.5 text-xs text-slate-600">
                            {[
                              m.round,
                              m.date && `${m.date} ${m.time ?? ""}`.trim(),
                              m.court && `สนาม ${m.court}`,
                              MATCH_STATUS[m.status],
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        ))}
                      </div>
                      {at ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                          <Check className="h-4 w-4" />
                          รายงานตัวแล้ว{" "}
                          {new Date(at).toLocaleString("th-TH", {
                            dateStyle: "short",
                            timeStyle: "short",
                            timeZone: "Asia/Bangkok",
                          })}
                        </span>
                      ) : id === "today" ? (
                        <button
                          type="button"
                          disabled={!gate.isOpen || busyKey === e.key}
                          onClick={() => checkIn(e)}
                          className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {busyKey === e.key ? "กำลังบันทึก..." : "รายงานตัว"}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">ไม่มีแข่งวันนี้</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        {!entries.length && !children && (
          <p className="text-sm text-slate-600">ยังไม่มีรายการแข่งของหน่วยงานนี้ในสาย</p>
        )}
      </div>
    </main>
  );
}
