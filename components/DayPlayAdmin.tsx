"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Play,
  Radio,
  Search,
  Sparkles,
  Tv2,
  XCircle,
} from "lucide-react";
import { OrgLogo, formatThaiDate } from "@/components/BracketTree";
import { getCheckinRecordForDay } from "@/lib/checkin-gate";
import {
  CATEGORIES,
  type CategoryId,
  type CheckinRecord,
  type CourtConfig,
  type HydratedMatch,
  type SessionUser,
} from "@/lib/types";

function parseDateNumeric(dateStr: string): number {
  const [dd, mm, yyyy] = dateStr.split("/").map(Number);
  return (yyyy || 9999) * 10000 + (mm || 0) * 100 + (dd || 0);
}

function getTodayThaiDateStr(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = String(now.getFullYear() + 543);
  return `${dd}/${mm}/${yyyy}`;
}

function notifyLiveScreens(court?: number | null) {
  try {
    const bc = new BroadcastChannel("cmu-badminton-live");
    bc.postMessage({ court: court ?? null, timestamp: Date.now() });
    bc.close();
  } catch {
    // ignore
  }
}

export default function DayPlayAdmin({
  user,
  initialMatches,
  initialCheckins,
  orgLogos,
  initialCourts,
}: {
  user: SessionUser;
  initialMatches: HydratedMatch[];
  initialCheckins: Record<string, CheckinRecord>;
  orgLogos: Record<string, string>;
  initialCourts: CourtConfig[];
}) {
  const [matches, setMatches] = useState<HydratedMatch[]>(initialMatches);
  const [checkins, setCheckins] = useState<Record<string, CheckinRecord>>(initialCheckins);
  const [courts, setCourts] = useState<CourtConfig[]>(initialCourts);
  const activeCourts = useMemo(() => courts.filter((c) => c.active), [courts]);
  const [catFilter, setCatFilter] = useState<CategoryId | "ALL">("ALL");
  const [courtFilter, setCourtFilter] = useState<number | "UNASSIGNED" | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const todayStr = useMemo(() => getTodayThaiDateStr(), []);
  const todayNum = useMemo(() => parseDateNumeric(todayStr), [todayStr]);

  // Extract sorted unique tournament dates
  const tournamentDates = useMemo(() => {
    const set = new Set<string>();
    for (const m of matches) {
      if (m.schedule?.date) set.add(m.schedule.date);
    }
    return [...set].sort((a, b) => parseDateNumeric(a) - parseDateNumeric(b));
  }, [matches]);

  // Auto-detect today's date first; otherwise pick nearest upcoming date
  const defaultDate = useMemo(() => {
    if (tournamentDates.includes(todayStr)) return todayStr;
    const nextUpcoming = tournamentDates.find((d) => parseDateNumeric(d) >= todayNum);
    return nextUpcoming ?? tournamentDates[0] ?? "";
  }, [tournamentDates, todayStr, todayNum]);

  const nextDayStr = useMemo(() => {
    const idx = tournamentDates.indexOf(defaultDate);
    return idx >= 0 && idx + 1 < tournamentDates.length ? tournamentDates[idx + 1] : null;
  }, [tournamentDates, defaultDate]);

  const [selectedDate, setSelectedDate] = useState<string>(defaultDate);

  // Realtime SSE + 5s polling fallback
  useEffect(() => {
    const refresh = async () => {
      try {
        const [mRes, cRes] = await Promise.all([
          fetch("/api/matches", { cache: "no-store" }),
          fetch("/api/checkin", { cache: "no-store" }),
        ]);
        if (mRes.ok) {
          const d = (await mRes.json()) as { matches?: HydratedMatch[] };
          if (d.matches) setMatches(d.matches);
        }
        if (cRes.ok) {
          const d = (await cRes.json()) as { checkins?: Record<string, CheckinRecord> };
          if (d.checkins) setCheckins(d.checkins);
        }
      } catch {
        // ignore
      }
    };
    const es = new EventSource("/api/realtime");
    es.onmessage = async (ev) => {
      try {
        const msg = JSON.parse(ev.data) as { type?: string };
        if (msg.type === "courts_updated") {
          const r = await fetch("/api/admin/courts", { cache: "no-store" });
          if (r.ok) {
            const d = (await r.json()) as { courts?: CourtConfig[] };
            if (d.courts) setCourts(d.courts);
          }
        }
        if (
          msg.type === "match_updated" ||
          msg.type === "score_event" ||
          msg.type === "match_finished" ||
          msg.type === "checkin_updated"
        ) {
          refresh();
        }
      } catch {
        // ignore
      }
    };
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 5000);
    return () => {
      es.close();
      clearInterval(poll);
    };
  }, []);

  // Matches for selected date
  const dayMatches = useMemo(() => {
    return matches
      .filter((m) => m.status !== "bye" && m.schedule?.date === selectedDate)
      .sort((a, b) => {
        // Finished matches sink to bottom; live floats to top; pending sorted by time + orderPlay
        const rank = (s: HydratedMatch["status"]) =>
          s === "live" ? 0 : s === "pending" ? 1 : 2;
        if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
        const ta = (a.schedule?.time ?? "").replace(/[^\d.]/g, "");
        const tb = (b.schedule?.time ?? "").replace(/[^\d.]/g, "");
        if (ta !== tb) return ta.localeCompare(tb);
        return (a.schedule?.orderPlay ?? 999) - (b.schedule?.orderPlay ?? 999);
      });
  }, [matches, selectedDate]);

  const filteredMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dayMatches
      .filter((m) => (catFilter === "ALL" ? true : m.category === catFilter))
      .filter((m) => {
        if (courtFilter === "ALL") return true;
        if (courtFilter === "UNASSIGNED") return m.court === null || m.court === undefined;
        return m.court === courtFilter;
      })
      .filter((m) => {
        if (!q) return true;
        const hay = [
          m.id,
          m.category,
          m.round,
          m.teamA?.name ?? "",
          m.teamA?.org ?? "",
          m.teamB?.name ?? "",
          m.teamB?.org ?? "",
          m.schedule?.code ?? "",
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      });
  }, [dayMatches, catFilter, courtFilter, query]);

  // Per-court summary for the selected date (dynamic active courts)
  const courtSummary = useMemo(() => {
    return activeCourts.map((cfg) => {
      const live = dayMatches.filter((m) => m.court === cfg.number && m.status === "live");
      const queued = dayMatches.filter((m) => m.court === cfg.number && m.status === "pending");
      const finished = dayMatches.filter((m) => m.court === cfg.number && m.status === "finished");
      return { court: cfg.number, name: cfg.name, live, queued, finished };
    });
  }, [dayMatches, activeCourts]);

  function getCheckinState(category: CategoryId, name?: string): "checked_in" | "partial" | "none" {
    if (!name || name === "Bye") return "none";
    if (category === "TEAM") {
      const keys = [`TEAM:${name}:MD`, `TEAM:${name}:WD`, `TEAM:${name}:XD`];
      const count = keys.filter(
        (k) => getCheckinRecordForDay(checkins, selectedDate, k)?.status === "checked_in"
      ).length;
      if (count === 3) return "checked_in";
      if (count > 0) return "partial";
      return "none";
    }
    return getCheckinRecordForDay(checkins, selectedDate, `${category}:${name}`)?.status ===
      "checked_in"
      ? "checked_in"
      : "none";
  }

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast(null), 3000);
  }

  async function assignCourt(
    matchId: string,
    court: number | null,
    status?: "pending" | "live"
  ) {
    setBusyId(matchId);
    try {
      const res = await fetch("/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, court, ...(status ? { status } : {}) }),
      });
      const data = (await res.json()) as { matches?: HydratedMatch[]; error?: string };
      if (!res.ok) {
        showToast(data.error ?? "อัปเดตสนามไม่สำเร็จ");
        return;
      }
      if (data.matches) setMatches(data.matches);
      notifyLiveScreens(court);
      showToast(
        status === "live"
          ? `เรียก ${matchId} ขึ้นสนาม ${court} (LIVE) แล้ว`
          : court
          ? `จัด ${matchId} ลงคิวสนาม ${court} แล้ว (แสดงในคู่ถัดไปบน TV)`
          : `ยกเลิกการจัดสนามของ ${matchId} แล้ว`
      );
    } catch {
      showToast("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setBusyId(null);
    }
  }

  async function handleAutoAssignDay() {
    const unassigned = dayMatches.filter(
      (m) => m.status === "pending" && (m.court === null || m.court === undefined)
    );
    if (unassigned.length === 0) {
      showToast("ทุกแมตช์ที่รอแข่งของวันนี้ถูกจัดสนามครบแล้ว");
      return;
    }
    if (activeCourts.length === 0) {
      showToast("ไม่มีสนามที่เปิดใช้งานอยู่");
      return;
    }
    setBulkBusy(true);
    try {
      const assignments = unassigned.map((m, idx) => ({
        matchId: m.id,
        court: activeCourts[idx % activeCourts.length].number,
      }));
      const res = await fetch("/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignments }),
      });
      const data = (await res.json()) as { matches?: HydratedMatch[]; error?: string };
      if (!res.ok) {
        showToast(data.error ?? "จัดสนามอัตโนมัติไม่สำเร็จ");
        return;
      }
      if (data.matches) setMatches(data.matches);
      notifyLiveScreens(null);
      showToast(`จัดคิวลงสนาม 1, 3, 4, 6 อัตโนมัติครบ ${assignments.length} แมตช์แล้ว`);
    } catch {
      showToast("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <p className="text-[11px] font-bold text-purple-700">
                ADMIN ONLY · ORDER OF PLAY
              </p>
              <h1 className="text-lg font-black">
                จัดคิวแข่งประจำวัน (Day Play) · {formatThaiDate(selectedDate)}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/display"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 font-bold text-white hover:bg-emerald-800"
            >
              <Tv2 className="h-3.5 w-3.5" />
              เปิดจอ TV Mode
            </Link>
            <Link
              href="/admin/checkin"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold text-slate-700 hover:bg-slate-50"
            >
              รายงานตัวนักกีฬา
            </Link>
            <span className="hidden rounded-full bg-purple-50 px-3 py-1.5 font-bold text-purple-800 sm:inline">
              {user.displayName}
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1520px] space-y-5 p-4 md:p-8">
        {/* Date Selector Strip (Auto-detects Today + lets Admin pre-schedule Tomorrow / Play-off days) */}
        <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-slate-700">
              <CalendarDays className="h-4 w-4 text-purple-700" />
              เลือกวันแข่งขัน (จับวันนี้อัตโนมัติ · สามารถสลับไปจัดคิววันถัดไปไว้ล่วงหน้าได้)
            </div>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleAutoAssignDay}
              className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-purple-800 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {bulkBusy
                ? "กำลังจัดคิว..."
                : "กระจายคิวที่ยังไม่ระบุสนามลงสนาม 1,3,4,6 อัตโนมัติ"}
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {tournamentDates.map((d) => {
              const isToday = d === todayStr;
              const isNext = d === nextDayStr;
              const active = d === selectedDate;
              const count = matches.filter(
                (m) => m.status !== "bye" && m.schedule?.date === d
              ).length;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  className={`flex shrink-0 items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? "border-purple-700 bg-purple-700 text-white shadow-md"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-purple-300 hover:bg-white"
                  }`}
                >
                  <span>{formatThaiDate(d)}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      active ? "bg-white/20 text-white" : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {count}
                  </span>
                  {isToday && (
                    <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-white">
                      วันนี้
                    </span>
                  )}
                  {!isToday && isNext && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-amber-950">
                      วันถัดไป
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* 4 Active Courts Overview */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {courtSummary.map((c) => (
            <div
              key={c.court}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-black text-slate-900">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-purple-700 text-xs text-white">
                    {c.court}
                  </span>
                  สนาม {c.court}
                </span>
                <Link
                  href={`/display/${c.court}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-purple-100 hover:text-purple-800"
                >
                  TV <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-bold">
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
                  LIVE {c.live.length}
                </span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">
                  คิวถัดไป {c.queued.length}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                  จบ {c.finished.length}
                </span>
              </div>
              {c.live[0] ? (
                <p className="mt-2 truncate text-[11px] font-bold text-emerald-700">
                  ● {c.live[0].id}: {c.live[0].teamA?.name} ({c.live[0].scoreA ?? 0}-
                  {c.live[0].scoreB ?? 0}) {c.live[0].teamB?.name}
                </p>
              ) : c.queued[0] ? (
                <p className="mt-2 truncate text-[11px] text-slate-600">
                  คู่ถัดไป: {c.queued[0].id} ({c.queued[0].schedule?.time})
                </p>
              ) : (
                <p className="mt-2 text-[11px] text-slate-400">ยังไม่มีคิวลงสนามนี้</p>
              )}
            </div>
          ))}
        </section>

        {toast && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 shadow-sm">
            {toast}
          </div>
        )}

        {/* Filters */}
        <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อนักกีฬา, ทีม, รหัสแมตช์..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-purple-500 focus:bg-white"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as CategoryId | "ALL")}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold"
            >
              <option value="ALL">ทุกประเภท ({dayMatches.length})</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName} - {c.name}
                </option>
              ))}
            </select>
            <select
              value={String(courtFilter)}
              onChange={(e) => {
                const v = e.target.value;
                setCourtFilter(
                  v === "ALL" ? "ALL" : v === "UNASSIGNED" ? "UNASSIGNED" : Number(v)
                );
              }}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold"
            >
              <option value="ALL">ทุกสนาม</option>
              <option value="UNASSIGNED">ยังไม่ระบุสนาม</option>
              {activeCourts.map((c) => (
                <option key={c.number} value={c.number}>
                  เฉพาะ {c.name}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Match Queue Cards (2 columns on desktop) */}
        <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredMatches.length === 0 ? (
            <div className="col-span-full rounded-3xl border-2 border-dashed border-slate-200 bg-white p-10 text-center text-sm font-bold text-slate-500">
              ไม่มีรายการแข่งขันตามเงื่อนไขที่เลือก
            </div>
          ) : (
            filteredMatches.map((m) => {
              const ciA = getCheckinState(m.category, m.teamA?.name);
              const ciB = getCheckinState(m.category, m.teamB?.name);
              const isBusy = busyId === m.id;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 shadow-sm ${
                    m.status === "live"
                      ? "border-emerald-300 bg-emerald-50/40"
                      : m.status === "finished"
                      ? "border-slate-200 bg-slate-50/80 opacity-75"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  {/* Top Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-purple-700 px-2 py-0.5 font-black text-white">
                        #{m.schedule?.orderPlay}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                        <Clock3 className="h-3.5 w-3.5 text-purple-600" />
                        {m.schedule?.time}
                      </span>
                      <span className="rounded-lg bg-purple-50 px-2 py-0.5 font-bold text-purple-900">
                        {m.id}
                      </span>
                      <span className="text-[11px] text-slate-500">{m.round}</span>
                    </div>

                    {m.status === "live" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black text-white">
                        <Radio className="h-3 w-3" />
                        LIVE · สนาม {m.court ?? "-"} ({m.scoreA ?? 0}-{m.scoreB ?? 0})
                      </span>
                    ) : m.status === "finished" ? (
                      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                        จบแล้ว ({m.scoreA}-{m.scoreB})
                      </span>
                    ) : m.court ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                        รอลงสนาม {m.court}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                        ยังไม่ระบุสนาม
                      </span>
                    )}
                  </div>

                  {/* Teams + Live Check-in Badges */}
                  <div className="space-y-1.5">
                    {(
                      [
                        [m.teamA, ciA],
                        [m.teamB, ciB],
                      ] as const
                    ).map(([slot, ci], i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <OrgLogo
                            org={slot?.org ?? "-"}
                            logos={orgLogos}
                            size="xs"
                          />
                          <span className="truncate text-xs font-bold text-slate-900">
                            {slot?.name ?? "รอผู้ชนะรอบก่อนหน้า"}
                          </span>
                        </div>
                        {slot?.name && (
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              ci === "checked_in"
                                ? "bg-emerald-100 text-emerald-800"
                                : ci === "partial"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {ci === "checked_in" ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" /> มาแล้ว
                              </>
                            ) : ci === "partial" ? (
                              "มาบางส่วน"
                            ) : (
                              <>
                                <XCircle className="h-3 w-3" /> ยังไม่มา
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Court Assignment Controls */}
                  {m.status !== "finished" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => assignCourt(m.id, null)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
                            !m.court
                              ? "bg-slate-700 text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          ไม่ระบุ
                        </button>
                        {activeCourts.map((c) => (
                          <button
                            key={c.number}
                            type="button"
                            disabled={isBusy}
                            onClick={() => assignCourt(m.id, c.number)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                              m.court === c.number
                                ? "bg-purple-700 text-white shadow-sm"
                                : "border border-slate-200 bg-white text-slate-700 hover:border-purple-400 hover:bg-purple-50"
                            }`}
                          >
                            {c.name}
                          </button>
                        ))}
                      </div>

                      {m.status === "pending" && m.court && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => assignCourt(m.id, m.court ?? null, "live")}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <Play className="h-3 w-3" />
                          เรียกขึ้นสนาม (LIVE)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>
    </main>
  );
}
