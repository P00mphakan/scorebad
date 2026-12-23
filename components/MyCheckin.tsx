"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Lock } from "lucide-react";
import { formatThaiDate, OrgLogo } from "@/components/BracketTree";
import { evaluateCheckinGate } from "@/lib/checkin-gate";
import type { MyEntry } from "@/lib/my-checkin";
import { CATEGORIES, type CheckinDayGate, type CheckinRecord } from "@/lib/types";

type Mine = { entries: MyEntry[]; checkins: Record<string, CheckinRecord>; playDate: string };

/** The signed-in player's own entries, each with one check-in button. */
export default function MyCheckin({
  playerName,
  account,
  isManager,
  initial,
  initialGates,
  orgNames,
  orgLogos,
}: {
  playerName?: string; // the name CMU returned; missing for password accounts
  account?: string; // CMU account, which staff need to link a name by hand
  isManager: boolean;
  initial: Mine;
  initialGates: Record<string, CheckinDayGate>;
  orgNames: Record<string, string>;
  orgLogos: Record<string, string>;
}) {
  const [mine, setMine] = useState(initial);
  const [gates, setGates] = useState(initialGates);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const gate = useMemo(
    () => evaluateCheckinGate(mine.playDate, gates, new Date(nowTick)),
    [mine.playDate, gates, nowTick]
  );

  // Scheduled opening times take effect without a reload
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const refresh = async () => {
      try {
        const res = await fetch("/api/checkin/me", { cache: "no-store" });
        if (!res.ok) return;
        const { checkinGates, ...next } = (await res.json()) as Mine & {
          checkinGates: Record<string, CheckinDayGate>;
        };
        setMine(next);
        setGates(checkinGates);
      } catch {
        // keep what is shown; the next event or poll tries again
      }
    };
    const es = new EventSource("/api/realtime");
    es.onmessage = (ev) => {
      if (/"type":"(checkin_updated|tournaments_updated)"/.test(ev.data)) void refresh();
    };
    // Events only reach pages served by the same instance, so poll as well
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30_000);
    return () => {
      es.close();
      clearInterval(poll);
    };
  }, []);

  async function checkIn(entry: MyEntry) {
    setBusyKey(entry.key);
    setMsg(null);
    try {
      const res = await fetch("/api/checkin/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: entry.key }),
      });
      const data = (await res.json()) as { record?: CheckinRecord; error?: string };
      if (data.record) {
        const record = data.record;
        setMine((prev) => ({ ...prev, checkins: { ...prev.checkins, [record.key]: record } }));
      }
      setMsg(
        res.ok
          ? { ok: true, text: `รายงานตัวแล้ว: ${entry.entryName}` }
          : { ok: false, text: data.error ?? "รายงานตัวไม่สำเร็จ" }
      );
    } catch {
      setMsg({ ok: false, text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <Link
            href="/"
            aria-label="กลับหน้าหลัก"
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-lg font-black">เช็คอินรายงานตัว</h1>
            {playerName && <p className="text-xs text-slate-600">{playerName}</p>}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-4 p-4">
        <p
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${
            gate.isOpen
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {gate.isOpen ? (
            <CheckCircle2 className="h-5 w-5 shrink-0" />
          ) : (
            <Lock className="h-5 w-5 shrink-0" />
          )}
          {formatThaiDate(mine.playDate)}: {gate.reason}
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

        {mine.entries.length > 0 ? (
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            {mine.entries.map((e) => {
              const done = mine.checkins[e.key]?.status === "checked_in";
              return (
                <li key={e.key} className="flex flex-wrap items-center gap-3 p-4">
                  <OrgLogo org={e.org} logos={orgLogos} size="sm" />
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="text-sm font-bold">{e.entryName}</p>
                    <p className="text-xs text-slate-600">
                      {CATEGORIES.find((c) => c.id === e.category)?.name} · {orgNames[e.org] ?? e.org}
                    </p>
                    {e.date && (
                      <p className="text-xs text-slate-600">
                        แข่ง {formatThaiDate(e.date)} {e.time}
                      </p>
                    )}
                  </div>
                  {done ? (
                    <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      รายงานตัวแล้ว
                    </span>
                  ) : e.canCheckin ? (
                    <button
                      type="button"
                      disabled={!gate.isOpen || busyKey !== null}
                      onClick={() => checkIn(e)}
                      className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busyKey === e.key ? "กำลังบันทึก..." : "รายงานตัว"}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-600">ไม่มีแข่งวันนี้</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
            {playerName ? (
              <>
                <p className="font-bold">ไม่พบรายการแข่งในชื่อ {playerName}</p>
                <p className="mt-1">
                  ถ้าคุณมีแข่ง ชื่อในสายอาจต่างจากชื่อใน CMU Account กรุณาแจ้ง Admin ให้ผูกบัญชี{" "}
                  {account} กับชื่อในสาย หรือให้เจ้าหน้าที่หน้างานรายงานตัวแทน
                </p>
              </>
            ) : (
              <>
                <p className="font-bold">ต้องเข้าสู่ระบบด้วย CMU Account เพื่อดูรายการของคุณ</p>
                <a
                  href="/api/auth/cmu/login?next=checkin"
                  className="mt-3 inline-block rounded-xl bg-purple-700 px-4 py-2.5 font-bold text-white hover:bg-purple-800"
                >
                  เข้าสู่ระบบด้วย CMU Account
                </a>
              </>
            )}
          </div>
        )}

        {isManager && (
          <Link href="/team" className="inline-block text-sm font-bold text-purple-700 hover:underline">
            รายงานตัวแทนคนในคณะที่หน้าทีมของฉัน
          </Link>
        )}
      </div>
    </main>
  );
}
