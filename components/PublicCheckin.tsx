"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Lock,
  RefreshCw,
  Search,
  UserCheck,
} from "lucide-react";
import { OrgLogo, formatThaiDate } from "@/components/BracketTree";
import {
  evaluateCheckinGate,
  getBangkokNowParts,
  getCheckinRecordForDay,
  makeDayCheckinKey,
} from "@/lib/checkin-gate";
import {
  CATEGORIES,
  type CategoryId,
  type CheckinDayGate,
  type CheckinDisplayMode,
  type CheckinRecord,
  type HydratedMatch,
  type RubberType,
} from "@/lib/types";

function parseDateNumeric(dateStr: string): number {
  const [dd, mm, yyyy] = dateStr.split("/").map(Number);
  return (yyyy || 9999) * 10000 + (mm || 0) * 100 + (dd || 0);
}

function getTodayThaiDateStr(): string {
  return getBangkokNowParts().thaiDateStr;
}

function resolveCheckinRec(
  checkins: Record<string, CheckinRecord>,
  key: string
): CheckinRecord | undefined {
  const sep = key.indexOf("|");
  if (sep > 0) {
    return getCheckinRecordForDay(checkins, key.slice(0, sep), key.slice(sep + 1));
  }
  return checkins[key];
}

type CheckinEntry = {
  key: string;
  category: CategoryId;
  entryName: string;
  org: string;
  rubber?: RubberType;
  firstTime?: string;
  matchIds?: string[];
};

export default function PublicCheckin({
  matches,
  initialCheckins,
  initialKey,
  initialDisplayMode = "day_play",
  initialGates = {},
  orgNames,
  orgLogos,
  tournamentClosed = false,
  tournamentName,
}: {
  matches: HydratedMatch[];
  initialCheckins: Record<string, CheckinRecord>;
  initialKey?: string;
  initialDisplayMode?: CheckinDisplayMode;
  initialGates?: Record<string, CheckinDayGate>;
  orgNames: Record<string, string>;
  orgLogos: Record<string, string>;
  tournamentClosed?: boolean;
  tournamentName?: string;
}) {
  // Fast exit when tournament is finished/closed — ZERO timers, ZERO API calls, ZERO Vercel load!
  if (tournamentClosed) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f4f7fc] p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-purple-50 text-purple-700">
            <Lock className="h-8 w-8" />
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
            ปิดระบบรายงานตัวนักกีฬา
          </span>
          <h1 className="mt-3 text-xl font-black text-slate-900">
            การแข่งขันจบลงแล้ว
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {tournamentName
              ? `${tournamentName} ได้เสร็จสิ้นการแข่งขันแล้ว ระบบปิดรับการรายงานตัวจนกว่าจะเปิดทัวร์นาเมนต์ใหม่`
              : "การแข่งขันเสร็จสิ้นแล้ว ระบบปิดรับการรายงานตัวจนกว่าจะเปิดทัวร์นาเมนต์ใหม่"}
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-purple-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-purple-800"
            >
              <ArrowLeft className="h-4 w-4" />
              ดูสรุปเหรียญรางวัล (Podium)
            </Link>
          </div>
        </div>
      </main>
    );
  }
  const [checkins, setCheckins] = useState<Record<string, CheckinRecord>>(initialCheckins);
  const [displayMode, setDisplayMode] = useState<CheckinDisplayMode>(initialDisplayMode);
  const [gates, setGates] = useState<Record<string, CheckinDayGate>>(initialGates);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [catFilter, setCatFilter] = useState<CategoryId | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState<string>(initialKey ?? "");
  const [reporterName, setReporterName] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [receipt, setReceipt] = useState<{
    entryName: string;
    org: string;
    category: string;
    reporter: string;
    time: string;
  } | null>(null);

  const todayStr = useMemo(() => getTodayThaiDateStr(), []);
  const todayNum = useMemo(() => parseDateNumeric(todayStr), [todayStr]);

  const tournamentDates = useMemo(() => {
    const set = new Set<string>();
    for (const m of matches) {
      if (m.status !== "bye" && m.schedule?.date) set.add(m.schedule.date);
    }
    return [...set].sort((a, b) => parseDateNumeric(a) - parseDateNumeric(b));
  }, [matches]);

  const activeDayPlayDate = useMemo(() => {
    if (tournamentDates.includes(todayStr)) return todayStr;
    const nextUpcoming = tournamentDates.find((d) => parseDateNumeric(d) >= todayNum);
    return nextUpcoming ?? tournamentDates[0] ?? "";
  }, [tournamentDates, todayStr, todayNum]);

  const allEntries = useMemo<CheckinEntry[]>(() => {
    const seen = new Set<string>();
    const list: CheckinEntry[] = [];
    for (const m of matches) {
      if (m.roundIndex !== 0) continue;
      for (const s of [m.slotA, m.slotB]) {
        if (!s || s.isBye) continue;
        if (m.category === "TEAM") {
          const rubbers: [RubberType, string][] = [
            ["MD", "ชายคู่"],
            ["WD", "หญิงคู่"],
            ["XD", "คู่ผสม"],
          ];
          for (const [rb, label] of rubbers) {
            const key = `TEAM:${s.name}:${rb}`;
            if (seen.has(key)) continue;
            seen.add(key);
            list.push({
              key,
              category: "TEAM",
              entryName: `${s.name} — ${label}`,
              org: s.org,
              rubber: rb,
            });
          }
        } else {
          const key = `${m.category}:${s.name}`;
          if (seen.has(key)) continue;
          seen.add(key);
          list.push({
            key,
            category: m.category,
            entryName: s.name,
            org: s.org,
          });
        }
      }
    }
    return list;
  }, [matches]);

  const entries = useMemo<CheckinEntry[]>(() => {
    if (displayMode !== "day_play" || !activeDayPlayDate) {
      return allEntries;
    }
    const byKey = new Map<string, CheckinEntry>();
    const list: CheckinEntry[] = [];
    const addEntry = (entry: CheckinEntry, matchId?: string, time?: string) => {
      const existing = byKey.get(entry.key);
      if (existing) {
        if (matchId && existing.matchIds && !existing.matchIds.includes(matchId)) {
          existing.matchIds.push(matchId);
        }
        return;
      }
      const next: CheckinEntry = {
        ...entry,
        ...(time ? { firstTime: time } : {}),
        ...(matchId ? { matchIds: [matchId] } : {}),
      };
      byKey.set(entry.key, next);
      list.push(next);
    };

    const dayMatches = matches
      .filter((m) => m.status !== "bye" && m.schedule?.date === activeDayPlayDate)
      .sort((a, b) => {
        const ta = (a.schedule?.time ?? "").replace(/[^\d.]/g, "");
        const tb = (b.schedule?.time ?? "").replace(/[^\d.]/g, "");
        if (ta !== tb) return ta.localeCompare(tb);
        return (a.schedule?.orderPlay ?? 999) - (b.schedule?.orderPlay ?? 999);
      });

    for (const m of dayMatches) {
      for (const s of [m.teamA, m.teamB]) {
        if (!s || s.isBye) continue;
        if (m.category === "TEAM") {
          const rubbers: [RubberType, string][] = [
            ["MD", "ชายคู่"],
            ["WD", "หญิงคู่"],
            ["XD", "คู่ผสม"],
          ];
          for (const [rb, label] of rubbers) {
            addEntry(
              {
                key: makeDayCheckinKey(activeDayPlayDate, `TEAM:${s.name}:${rb}`),
                category: "TEAM",
                entryName: `${s.name} — ${label}`,
                org: s.org,
                rubber: rb,
              },
              m.id,
              m.schedule?.time
            );
          }
        } else {
          addEntry(
            {
              key: makeDayCheckinKey(activeDayPlayDate, `${m.category}:${s.name}`),
              category: m.category,
              entryName: s.name,
              org: s.org,
            },
            m.id,
            m.schedule?.time
          );
        }
      }
    }
    return list;
  }, [matches, displayMode, activeDayPlayDate, allEntries]);

  const selectedEntry = useMemo(
    () =>
      entries.find((e) => e.key === selectedKey) ??
      allEntries.find((e) => e.key === selectedKey) ??
      null,
    [entries, allEntries, selectedKey]
  );

  const activeGateDate = activeDayPlayDate || todayStr;
  const gateEval = useMemo(
    () => evaluateCheckinGate(activeGateDate, gates, new Date(nowTick)),
    [activeGateDate, gates, nowTick]
  );

  // Refresh clock every 15s so scheduled auto-open unlocks the page automatically!
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  async function refreshPublicState() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/checkin/public", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          checkins: Record<string, CheckinRecord>;
          checkinDisplayMode?: CheckinDisplayMode;
          checkinGates?: Record<string, CheckinDayGate>;
        };
        setCheckins(data.checkins);
        if (data.checkinDisplayMode) setDisplayMode(data.checkinDisplayMode);
        if (data.checkinGates) setGates(data.checkinGates);
        setNowTick(Date.now());
      }
    } catch {
      // ignore transient error
    } finally {
      setRefreshing(false);
    }
  }

  // On-Action + Visibility/Focus + SSE sync (0 background polling requests when idle!)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshPublicState();
    };
    const onFocus = () => refreshPublicState();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("cmu-badminton-live");
      bc.onmessage = (ev) => {
        if (ev.data?.type === "checkin_updated") refreshPublicState();
      };
    } catch {
      // ignore
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      bc?.close();
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (catFilter !== "ALL" && e.category !== catFilter) return false;
      if (!q) return true;
      const hay = `${e.entryName} ${e.org} ${orgNames[e.org] ?? ""} ${e.category}`.toLowerCase();
      return hay.includes(q);
    });
  }, [entries, catFilter, query, orgNames]);

  async function handleCheckin() {
    if (!selectedEntry || !gateEval.isOpen) return;
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/checkin/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...selectedEntry,
          reporterName,
          date: activeGateDate,
        }),
      });
      const data = (await res.json()) as {
        record?: CheckinRecord;
        error?: string;
        gateClosed?: boolean;
        duplicate?: boolean;
      };
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error ?? "รายงานตัวไม่สำเร็จ" });
        if (data.gateClosed || data.duplicate) {
          await refreshPublicState();
        }
        setBusy(false);
        return;
      }
      if (data.record) {
        const stampedTime = new Date(data.record.checkedInAt).toLocaleString("th-TH");
        const reporterClean = reporterName.trim();
        setCheckins((old) => ({ ...old, [data.record!.key]: data.record! }));
        try {
          const bc = new BroadcastChannel("cmu-badminton-live");
          bc.postMessage({ type: "checkin_updated", key: data.record.key, timestamp: Date.now() });
          bc.close();
        } catch {
          // ignore
        }
        setFeedback({
          type: "ok",
          text: `เช็กอินเรียบร้อย! ${data.record.entryName} · เวลา ${stampedTime} โดย ${reporterClean}`,
        });
        setReceipt({
          entryName: data.record.entryName,
          org: orgNames[data.record.org] ?? data.record.org,
          category: data.record.category,
          reporter: reporterClean,
          time: stampedTime,
        });
        setReporterName("");
      }
    } catch {
      setFeedback({ type: "error", text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#2c1a57] via-[#f4f7fc] to-[#f4f7fc] text-slate-900">
      <div className="mx-auto max-w-2xl px-4 py-6">
        <div className="mb-5 flex items-center justify-between text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white p-1 shadow">
              <img
                src="/cmu-logo.png"
                alt="CMU Badminton"
                className="h-full w-full rounded-full object-contain"
              />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-purple-200">
                SELF CHECK-IN
              </p>
              <h1 className="text-lg font-black">ลงชื่อรายงานตัวนักกีฬา</h1>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={refreshPublicState}
              disabled={refreshing}
              title="อัปเดตสถานะล่าสุด"
              aria-label="อัปเดตสถานะล่าสุด"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold hover:bg-white/25"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              หน้าหลัก
            </Link>
          </div>
        </div>

        {/* Check-in Gate Status Banner */}
        <div
          className={`mb-4 flex items-center gap-3 rounded-2xl border px-4 py-3 text-xs font-bold shadow-sm ${
            gateEval.isOpen
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {gateEval.isOpen ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          ) : (
            <Lock className="h-5 w-5 shrink-0 text-amber-600" />
          )}
          <div>
            <p className="font-black">
              {gateEval.isOpen ? "เปิดรับเช็กอินแล้ว" : "ยังไม่เปิดให้เช็กอิน"}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold opacity-90">
              {gateEval.reason}
            </p>
          </div>
        </div>

        {/* Selected Entry Check-in Card */}
        {selectedEntry && (
          <section className="mb-5 rounded-3xl border border-purple-200 bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <OrgLogo org={selectedEntry.org} logos={orgLogos} size="md" />
                <div>
                  <p className="text-[11px] font-bold text-purple-700">
                    {selectedEntry.category} · {orgNames[selectedEntry.org] ?? selectedEntry.org}
                  </p>
                  <h2 className="text-base font-black text-slate-900">
                    {selectedEntry.entryName}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedKey("");
                  setFeedback(null);
                }}
                className="text-xs font-bold text-slate-400 hover:text-slate-700"
              >
                เปลี่ยน
              </button>
            </div>

            {resolveCheckinRec(checkins, selectedEntry.key)?.status === "checked_in" ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                <div className="flex items-center gap-2 font-black">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  รายการนี้รายงานตัวเรียบร้อยแล้ว
                </div>
                <p className="mt-1 flex items-center gap-1 text-emerald-800">
                  <Clock3 className="h-3.5 w-3.5" />
                  เวลา:{" "}
                  {new Date(
                    resolveCheckinRec(checkins, selectedEntry.key)!.checkedInAt
                  ).toLocaleString("th-TH")}
                </p>
                {resolveCheckinRec(checkins, selectedEntry.key)?.checkedInByName && (
                  <p className="mt-0.5 text-emerald-800">
                    ผู้ลงชื่อ: {resolveCheckinRec(checkins, selectedEntry.key)!.checkedInByName}
                  </p>
                )}
              </div>
            ) : !gateEval.isOpen ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-100 p-4 text-xs text-slate-600">
                  <div className="flex items-center gap-2 font-black text-slate-700">
                    <Lock className="h-4 w-4 text-slate-500" />
                    ยังไม่เปิดให้กดเช็กอินในขณะนี้
                  </div>
                  <p className="mt-1">{gateEval.reason}</p>
                </div>
                <button
                  type="button"
                  disabled
                  className="flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 py-3 text-sm font-black text-slate-400"
                >
                  <Lock className="h-4 w-4" />
                  ปิดรับเช็กอินชั่วคราว
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ชื่อ-นามสกุล ผู้รายงานตัว *
                  </label>
                  <input
                    value={reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    placeholder="กรอกชื่อ-นามสกุลจริงของคุณ"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-purple-600 focus:bg-white focus:ring-2 focus:ring-purple-100"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || reporterName.trim().length < 2}
                  onClick={handleCheckin}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 text-sm font-black text-white shadow-lg shadow-emerald-900/20 hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <UserCheck className="h-4 w-4" />
                  {busy ? "กำลังบันทึก..." : "ยืนยันรายงานตัว (Stamp Time ทันที)"}
                </button>
              </div>
            )}

            {feedback && (
              <div
                className={`mt-3 flex items-start gap-2 rounded-xl border p-3 text-xs font-bold ${
                  feedback.type === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {feedback.type === "ok" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}
          </section>
        )}

        {/* Search & Pick List */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-md space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black text-slate-800">
              เลือกทีม / คู่แข่งขันของคุณเพื่อลงชื่อรายงานตัว
            </h2>
            {displayMode === "day_play" && activeDayPlayDate && (
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-1 text-[11px] font-bold text-purple-800 ring-1 ring-purple-200">
                <CalendarDays className="h-3.5 w-3.5" />
                รอบวันที่ {formatThaiDate(activeDayPlayDate)}
                {activeDayPlayDate === todayStr ? " (วันนี้)" : ""}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อนักกีฬา, ทีม หรือชื่อย่อคณะ..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-purple-500 focus:bg-white"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as CategoryId | "ALL")}
              className="appearance-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold"
            >
              <option value="ALL">ทุกประเภท</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
            {filtered.map((entry) => {
              const rec = resolveCheckinRec(checkins, entry.key);
              const done = rec?.status === "checked_in";
              const isSelected = selectedKey === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  disabled={!gateEval.isOpen && !done}
                  onClick={() => {
                    if (!gateEval.isOpen && !done) return;
                    setSelectedKey(entry.key);
                    setFeedback(null);
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${
                    !gateEval.isOpen && !done
                      ? "cursor-not-allowed border-slate-200 bg-slate-100/90 opacity-65"
                      : isSelected
                      ? "border-purple-500 bg-purple-50"
                      : "border-slate-200 bg-slate-50/70 hover:border-purple-300 hover:bg-white"
                  }`}
                >
                  <OrgLogo org={entry.org} logos={orgLogos} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-xs font-black ${
                        !gateEval.isOpen && !done ? "text-slate-500" : "text-slate-900"
                      }`}
                    >
                      {entry.entryName}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-500">
                      {entry.category} · {orgNames[entry.org] ?? entry.org}
                      {entry.firstTime ? ` · เวลา ${entry.firstTime}` : ""}
                      {entry.matchIds?.length ? ` (${entry.matchIds.join(", ")})` : ""}
                    </p>
                  </div>
                  {done ? (
                    <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                      มาแล้ว
                    </span>
                  ) : !gateEval.isOpen ? (
                    <span className="shrink-0 rounded-full bg-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-500">
                      ยังไม่เปิด
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-purple-100 px-2.5 py-1 text-[10px] font-bold text-purple-800">
                      ลงชื่อ
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Mobile Confirmation Receipt Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <h2 className="text-xl font-black text-emerald-900">เช็กอินเรียบร้อย!</h2>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              ระบบบันทึกข้อมูลและแจ้งเตือนไปที่ Admin แบบ Real-time แล้ว
            </p>
            <div className="mt-4 space-y-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-left text-xs text-emerald-950">
              <p>
                <span className="font-bold">ทีม/คู่:</span> {receipt.entryName}
              </p>
              <p>
                <span className="font-bold">หน่วยงาน:</span> {receipt.org} ({receipt.category})
              </p>
              <p>
                <span className="font-bold">เวลาเช็กอิน:</span> {receipt.time}
              </p>
              <p>
                <span className="font-bold">ผู้เช็กอิน/ผู้แจ้ง:</span> {receipt.reporter}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="mt-5 w-full rounded-xl bg-emerald-700 py-3 text-sm font-black text-white hover:bg-emerald-800"
            >
              ตกลง
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
