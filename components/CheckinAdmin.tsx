"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  ExternalLink,
  History,
  Menu,
  Power,
  QrCode,
  Search,
  Settings2,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { OrgLogo, formatThaiDate } from "@/components/BracketTree";
import {
  evaluateCheckinGate,
  getBangkokNowParts,
  getCheckinRecordForDay,
  makeDayCheckinKey,
} from "@/lib/checkin-gate";
import { ORG_LOGOS } from "@/lib/logos";
import {
  CATEGORIES,
  ORG_NAMES,
  type CategoryId,
  type CheckinDayGate,
  type CheckinDisplayMode,
  type CheckinGateMode,
  type CheckinRecord,
  type HydratedMatch,
  type RubberType,
  type SessionUser,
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

type CheckinSortBy =
  | "date_time"
  | "checked_in"
  | "not_checked_in"
  | "category";

const SORT_OPTIONS: { value: CheckinSortBy; label: string; sub: string }[] = [
  { value: "date_time", label: "Sort by Date & Time", sub: "วันและเวลาแข่ง" },
  { value: "checked_in", label: "Sort by Checked-in", sub: "เช็กอินแล้วก่อน" },
  { value: "not_checked_in", label: "Sort by Not Checked-in", sub: "ยังไม่เช็กอินก่อน" },
  { value: "category", label: "Sort by Category", sub: "ประเภทการแข่งขัน" },
];

const CATEGORY_ORDER: Record<CategoryId, number> = {
  TEAM: 0,
  MD: 1,
  WD: 2,
  XD: 3,
  MD35: 4,
  XD35: 5,
  WD40: 6,
  XD40: 7,
  OPEN: 8,
};

function parseTimeToMinutes(timeStr?: string): number {
  if (!timeStr) return 9999;
  const m = timeStr.match(/(\d{1,2})[.:](\d{2})/);
  if (!m) return 9999;
  return Number(m[1]) * 60 + Number(m[2]);
}

type CheckinEntry = {
  key: string;
  category: CategoryId;
  entryName: string;
  org: string;
  rubber?: RubberType;
  rubberLabel?: string;
  firstDateNum?: number;
  firstTime?: string;
  firstTimeMinutes?: number;
  firstOrderPlay?: number;
  matchIds?: string[];
};

export default function CheckinAdmin({
  user,
  matches,
  initialCheckins,
  initialDisplayMode = "day_play",
  initialGates = {},
}: {
  user: SessionUser;
  matches: HydratedMatch[];
  initialCheckins: Record<string, CheckinRecord>;
  initialDisplayMode?: CheckinDisplayMode;
  initialGates?: Record<string, CheckinDayGate>;
}) {
  const [checkins, setCheckins] = useState<Record<string, CheckinRecord>>(initialCheckins);
  const [displayMode, setDisplayMode] = useState<CheckinDisplayMode>(initialDisplayMode);
  const [gates, setGates] = useState<Record<string, CheckinDayGate>>(initialGates);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [gateBusy, setGateBusy] = useState(false);
  const [scheduleOpenAt, setScheduleOpenAt] = useState("17:00");
  const [scheduleCloseAt, setScheduleCloseAt] = useState("");
  const [catFilter, setCatFilter] = useState<CategoryId | "ALL">("ALL");
  const [orgFilter, setOrgFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "checked_in" | "pending">("ALL");
  const [sortBy, setSortBy] = useState<CheckinSortBy>("date_time");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileScheduleOpen, setMobileScheduleOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [reporterName, setReporterName] = useState("");
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [qrEntry, setQrEntry] = useState<CheckinEntry | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [qrTargetUrl, setQrTargetUrl] = useState<string>("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [historyEntry, setHistoryEntry] = useState<CheckinRecord | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Generate real scannable QR code using public production URL when on localhost
  useEffect(() => {
    if (!qrEntry) {
      setQrDataUrl("");
      setQrTargetUrl("");
      return;
    }
    const baseOrigin =
      process.env.NEXT_PUBLIC_APP_URL ||
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
        ? "https://scorebad.vercel.app"
        : window.location.origin);
    const url = `${baseOrigin}/checkin?key=${encodeURIComponent(qrEntry.key)}`;
    setQrTargetUrl(url);
    QRCode.toDataURL(url, { width: 280, margin: 2, color: { dark: "#2c1a57", light: "#ffffff" } })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [qrEntry]);

  function copyPublicCheckinLink() {
    const baseOrigin =
      process.env.NEXT_PUBLIC_APP_URL ||
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
        ? "https://scorebad.vercel.app"
        : window.location.origin);
    const url = `${baseOrigin}/checkin`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  const todayStr = useMemo(() => getTodayThaiDateStr(), []);
  const todayNum = useMemo(() => parseDateNumeric(todayStr), [todayStr]);

  // Extract sorted unique tournament dates (same logic as DayPlayAdmin)
  const tournamentDates = useMemo(() => {
    const set = new Set<string>();
    for (const m of matches) {
      if (m.status !== "bye" && m.schedule?.date) set.add(m.schedule.date);
    }
    return [...set].sort((a, b) => parseDateNumeric(a) - parseDateNumeric(b));
  }, [matches]);

  const defaultDate = useMemo(() => {
    if (tournamentDates.includes(todayStr)) return todayStr;
    const nextUpcoming = tournamentDates.find((d) => parseDateNumeric(d) >= todayNum);
    return nextUpcoming ?? tournamentDates[0] ?? "";
  }, [tournamentDates, todayStr, todayNum]);

  const [selectedDate, setSelectedDate] = useState<string>(defaultDate);

  // Build athlete/pair/team check-in list: either follow Day Play date OR show all tournament entries
  const entries = useMemo<CheckinEntry[]>(() => {
    const byKey = new Map<string, CheckinEntry>();
    const list: CheckinEntry[] = [];

    const addEntry = (
      entry: CheckinEntry,
      matchId?: string,
      time?: string,
      orderPlay?: number
    ) => {
      const existing = byKey.get(entry.key);
      if (existing) {
        if (matchId && existing.matchIds && !existing.matchIds.includes(matchId)) {
          existing.matchIds.push(matchId);
        }
        const candMin = parseTimeToMinutes(time);
        if (candMin < (existing.firstTimeMinutes ?? 9999)) {
          existing.firstTime = time;
          existing.firstTimeMinutes = candMin;
          existing.firstOrderPlay = orderPlay ?? existing.firstOrderPlay;
        }
        return;
      }
      const next: CheckinEntry = {
        ...entry,
        ...(time ? { firstTime: time, firstTimeMinutes: parseTimeToMinutes(time) } : {}),
        ...(typeof orderPlay === "number" ? { firstOrderPlay: orderPlay } : {}),
        ...(matchId ? { matchIds: [matchId] } : {}),
      };
      byKey.set(entry.key, next);
      list.push(next);
    };

    if (displayMode === "day_play" && selectedDate) {
      const dayMatches = matches
        .filter((m) => m.status !== "bye" && m.schedule?.date === selectedDate)
        .sort((a, b) => {
          const ta = parseTimeToMinutes(a.schedule?.time);
          const tb = parseTimeToMinutes(b.schedule?.time);
          if (ta !== tb) return ta - tb;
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
                  key: makeDayCheckinKey(selectedDate, `TEAM:${s.name}:${rb}`),
                  category: "TEAM",
                  entryName: `${s.name} — ${label}`,
                  org: s.org,
                  rubber: rb,
                  rubberLabel: label,
                },
                m.id,
                m.schedule?.time,
                m.schedule?.orderPlay
              );
            }
          } else {
            addEntry(
              {
                key: makeDayCheckinKey(selectedDate, `${m.category}:${s.name}`),
                category: m.category,
                entryName: s.name,
                org: s.org,
              },
              m.id,
              m.schedule?.time,
              m.schedule?.orderPlay
            );
          }
        }
      }
      return list;
    }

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
            addEntry({
              key: `TEAM:${s.name}:${rb}`,
              category: "TEAM",
              entryName: `${s.name} — ${label}`,
              org: s.org,
              rubber: rb,
              rubberLabel: label,
            });
          }
        } else {
          addEntry({
            key: `${m.category}:${s.name}`,
            category: m.category,
            entryName: s.name,
            org: s.org,
          });
        }
      }
    }
    return list;
  }, [matches, displayMode, selectedDate]);

  const orgs = useMemo(
    () => [...new Set(entries.map((e) => e.org))].filter(Boolean).sort(),
    [entries]
  );

  useEffect(() => {
    const refresh = async () => {
      try {
        const res = await fetch("/api/checkin", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as {
            checkins: Record<string, CheckinRecord>;
            checkinDisplayMode?: CheckinDisplayMode;
            checkinGates?: Record<string, CheckinDayGate>;
          };
          setCheckins(data.checkins);
          if (data.checkinDisplayMode) setDisplayMode(data.checkinDisplayMode);
          if (data.checkinGates) setGates(data.checkinGates);
        }
      } catch {
        // ignore transient error
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const onFocus = () => refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("cmu-badminton-live");
      bc.onmessage = (ev) => {
        if (ev.data?.type === "checkin_updated") refresh();
      };
    } catch {
      // ignore
    }

    const es = new EventSource("/api/realtime");
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as { type?: string };
        if (msg.type === "checkin_updated" || msg.type === "tournaments_updated") refresh();
      } catch {
        // ignore
      }
    };
    // Lightweight 15s serverless-safe fallback poll (SSE + BroadcastChannel handle instant sync)
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 15_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      bc?.close();
      es.close();
      clearInterval(timer);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (catFilter !== "ALL" && e.category !== catFilter) return false;
      if (orgFilter !== "ALL" && e.org !== orgFilter) return false;
      const rec = resolveCheckinRec(checkins, e.key);
      const isChecked = rec?.status === "checked_in";
      if (statusFilter === "checked_in" && !isChecked) return false;
      if (statusFilter === "pending" && isChecked) return false;
      if (q) {
        const hay = `${e.entryName} ${e.org} ${ORG_NAMES[e.org] ?? ""} ${e.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const compareDateTime = (a: CheckinEntry, b: CheckinEntry) => {
      const da = a.firstDateNum ?? 99999999;
      const db = b.firstDateNum ?? 99999999;
      if (da !== db) return da - db;
      const ta = a.firstTimeMinutes ?? 9999;
      const tb = b.firstTimeMinutes ?? 9999;
      if (ta !== tb) return ta - tb;
      const oa = a.firstOrderPlay ?? 9999;
      const ob = b.firstOrderPlay ?? 9999;
      if (oa !== ob) return oa - ob;
      return a.entryName.localeCompare(b.entryName, "th");
    };

    return [...list].sort((a, b) => {
      if (sortBy === "date_time") return compareDateTime(a, b);
      if (sortBy === "checked_in") {
        const recA = resolveCheckinRec(checkins, a.key);
        const recB = resolveCheckinRec(checkins, b.key);
        const aChecked = recA?.status === "checked_in" ? 0 : 1;
        const bChecked = recB?.status === "checked_in" ? 0 : 1;
        if (aChecked !== bChecked) return aChecked - bChecked;
        const aAt = recA?.status === "checked_in" ? Date.parse(recA.checkedInAt) || 0 : 0;
        const bAt = recB?.status === "checked_in" ? Date.parse(recB.checkedInAt) || 0 : 0;
        if (aAt !== bAt) return bAt - aAt;
        return compareDateTime(a, b);
      }
      if (sortBy === "not_checked_in") {
        const aChecked = resolveCheckinRec(checkins, a.key)?.status === "checked_in" ? 1 : 0;
        const bChecked = resolveCheckinRec(checkins, b.key)?.status === "checked_in" ? 1 : 0;
        if (aChecked !== bChecked) return aChecked - bChecked;
        return compareDateTime(a, b);
      }
      // category
      const ca = CATEGORY_ORDER[a.category] ?? 99;
      const cb = CATEGORY_ORDER[b.category] ?? 99;
      if (ca !== cb) return ca - cb;
      return compareDateTime(a, b);
    });
  }, [entries, checkins, catFilter, orgFilter, statusFilter, query, sortBy]);

  const summary = useMemo(() => {
    const total = entries.length;
    const checked = entries.filter((e) => resolveCheckinRec(checkins, e.key)?.status === "checked_in").length;
    return { total, checked, pending: total - checked };
  }, [entries, checkins]);

  async function submitCheckin(
    entry: CheckinEntry,
    status: "checked_in" | "absent",
    allowOverwrite = false
  ) {
    setBusyKey(entry.key);
    setMessage(null);
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: entry.key,
          category: entry.category,
          entryName: entry.entryName,
          org: entry.org,
          rubber: entry.rubber,
          status,
          reporterName: reporterName.trim() || undefined,
          allowOverwrite,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        record?: CheckinRecord;
        checkins?: Record<string, CheckinRecord>;
      };
      if (!res.ok) {
        setMessage({ type: "error", text: data.error ?? "บันทึกการรายงานตัวไม่สำเร็จ" });
        setBusyKey(null);
        return;
      }
      if (data.checkins) setCheckins(data.checkins);
      setMessage({
        type: "ok",
        text: `${status === "checked_in" ? "รายงานตัวสำเร็จ" : "อัปเดตเป็นยังไม่มา"}: ${
          entry.entryName
        } · เวลา ${new Date(data.record!.checkedInAt).toLocaleString("th-TH")}`,
      });
    } catch {
      setMessage({ type: "error", text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    } finally {
      setBusyKey(null);
    }
  }

  const activeGateDate = selectedDate || todayStr;
  const activeGate = gates[activeGateDate];
  const activeGateEval = useMemo(
    () => evaluateCheckinGate(activeGateDate, gates, new Date(nowTick)),
    [activeGateDate, gates, nowTick]
  );

  // Sync schedule time inputs when switching selected date
  useEffect(() => {
    const g = gates[activeGateDate];
    setScheduleOpenAt(g?.openAt || "17:00");
    setScheduleCloseAt(g?.closeAt || "");
  }, [activeGateDate, gates]);

  // Refresh clock every 15s so auto-scheduled open/close updates live
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  async function saveDayGate(mode: CheckinGateMode, openAt?: string, closeAt?: string) {
    if (!activeGateDate) return;
    setGateBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/checkin/gate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: activeGateDate,
          mode,
          openAt: mode === "scheduled" ? openAt : activeGate?.openAt,
          closeAt: mode === "scheduled" ? closeAt : activeGate?.closeAt,
        }),
      });
      const data = (await res.json()) as {
        gates?: Record<string, CheckinDayGate>;
        error?: string;
      };
      if (!res.ok) {
        setMessage({ type: "error", text: data.error ?? "อัปเดตสถานะเปิด/ปิด Check-in ไม่สำเร็จ" });
        return;
      }
      if (data.gates) setGates(data.gates);
      setNowTick(Date.now());
      try {
        const bc = new BroadcastChannel("cmu-badminton-live");
        bc.postMessage({ type: "checkin_updated", gateDate: activeGateDate, timestamp: Date.now() });
        bc.close();
      } catch {
        // ignore
      }
      setMessage({
        type: "ok",
        text:
          mode === "open"
            ? `เปิดระบบ Check-in สำหรับวันที่ ${formatThaiDate(activeGateDate)} เรียบร้อยแล้ว`
            : mode === "closed"
            ? `ปิดระบบ Check-in สำหรับวันที่ ${formatThaiDate(activeGateDate)} เรียบร้อยแล้ว`
            : `ตั้งเวลาเปิด Check-in อัตโนมัติวันที่ ${formatThaiDate(activeGateDate)} (${openAt}${
                closeAt ? `–${closeAt}` : ""
              } น.) เรียบร้อยแล้ว`,
      });
    } catch {
      setMessage({ type: "error", text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    } finally {
      setGateBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur md:px-8 md:py-3">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-2 md:gap-3">
          <div className="flex min-w-0 items-center gap-2.5 md:gap-3">
            <Link
              href="/"
              className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
              aria-label="กลับหน้าหลัก"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold text-purple-700 md:text-[11px]">
                ADMIN ONLY · CMU Badminton
              </p>
              <h1 className="truncate text-sm font-black md:text-lg">
                ระบบรายงานตัวนักกีฬา (Check-in)
              </h1>
            </div>
          </div>

          {/* Desktop Action Buttons */}
          <div className="hidden flex-wrap items-center gap-2 text-xs md:flex">
            <button
              type="button"
              onClick={copyPublicCheckinLink}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 font-bold text-white hover:bg-emerald-800"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedLink ? "คัดลอกลิงก์แล้ว!" : "คัดลอกลิงก์ให้นักกีฬาลงชื่อ (/checkin)"}
            </button>
            <Link
              href="/checkin"
              target="_blank"
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              เปิดหน้าลงชื่อสาธารณะ
            </Link>
            <Link
              href="/admin/users"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold text-slate-700 hover:bg-slate-50"
            >
              จัดการผู้ใช้/สิทธิ์
            </Link>
            <span className="rounded-full bg-emerald-50 px-3 py-1.5 font-bold text-emerald-700">
              ผู้รับรายงานตัว: {user.displayName}
            </span>
          </div>

          {/* Mobile Hamburger Menu (Top-Right) */}
          <div className="relative md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="เปิดเมนูเพิ่มเติม"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                mobileMenuOpen
                  ? "border-purple-300 bg-purple-50 text-purple-700"
                  : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            {mobileMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30 bg-slate-950/20"
                  onClick={() => setMobileMenuOpen(false)}
                />
                <div className="absolute right-0 top-11 z-40 w-64 space-y-1.5 rounded-2xl border border-slate-200 bg-white p-2.5 text-xs shadow-2xl">
                  <div className="rounded-xl bg-emerald-50 px-3 py-2 font-bold text-emerald-800">
                    ผู้รับรายงานตัว: {user.displayName}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      copyPublicCheckinLink();
                      setMobileMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl bg-emerald-700 px-3 py-2.5 font-bold text-white"
                  >
                    <Copy className="h-3.5 w-3.5 shrink-0" />
                    {copiedLink ? "คัดลอกลิงก์แล้ว!" : "คัดลอกลิงก์ลงชื่อ (/checkin)"}
                  </button>
                  <Link
                    href="/checkin"
                    target="_blank"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 font-bold text-emerald-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    เปิดหน้าลงชื่อสาธารณะ
                  </Link>
                  <Link
                    href="/admin/users"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-bold text-slate-700"
                  >
                    จัดการผู้ใช้/สิทธิ์
                  </Link>
                  <Link
                    href="/admin/manage"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-bold text-slate-700"
                  >
                    <Settings2 className="h-3.5 w-3.5 shrink-0" />
                    เปลี่ยนโหมด (Manage Tournament)
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-3 p-3 md:space-y-5 md:p-8">
        {/* Display Mode & Day Play Date Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm md:rounded-3xl md:p-4">
          {/* Mobile Compact Row: Date Dropdown + Power Switch + Schedule Toggle */}
          <div className="space-y-2 md:hidden">
            <div className="flex items-center gap-2">
              {displayMode === "day_play" && tournamentDates.length > 0 ? (
                <select
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  aria-label="เลือกวันแข่งขัน"
                  className="h-9 min-w-0 flex-1 appearance-none rounded-xl border border-purple-200 bg-purple-50/70 px-3 text-xs font-black text-purple-900 outline-none focus:border-purple-500"
                >
                  {tournamentDates.map((d) => {
                    const dayEval = evaluateCheckinGate(d, gates, new Date(nowTick));
                    const icon = dayEval.isOpen
                      ? "🟢"
                      : dayEval.mode === "scheduled"
                      ? "🟡"
                      : "⚪";
                    return (
                      <option key={d} value={d}>
                        {icon} {formatThaiDate(d)}
                        {d === todayStr ? " (วันนี้)" : ""}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <span className="inline-flex h-9 flex-1 items-center gap-1.5 rounded-xl bg-purple-50 px-3 text-xs font-bold text-purple-800">
                  <CalendarDays className="h-3.5 w-3.5" />
                  แสดงทั้งหมด (All)
                </span>
              )}

              <button
                type="button"
                disabled={gateBusy}
                onClick={() => saveDayGate(activeGateEval.isOpen ? "closed" : "open")}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-black shadow-sm transition disabled:opacity-60 ${
                  activeGateEval.isOpen
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {activeGateEval.isOpen ? "เปิดอยู่" : "ปิดอยู่"}
              </button>

              <button
                type="button"
                onClick={() => setMobileScheduleOpen((v) => !v)}
                aria-label="ตั้งเวลาเปิดอัตโนมัติ"
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                  mobileScheduleOpen || activeGate?.mode === "scheduled"
                    ? "border-amber-300 bg-amber-50 text-amber-700"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                <Clock3 className="h-4 w-4" />
              </button>
            </div>

            <p
              className={`truncate text-[11px] font-bold ${
                activeGateEval.isOpen
                  ? "text-emerald-700"
                  : activeGateEval.mode === "scheduled"
                  ? "text-amber-700"
                  : "text-slate-500"
              }`}
            >
              {activeGateEval.reason}
            </p>

            {mobileScheduleOpen && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
                <span className="font-bold text-slate-700">ตั้งเวลาเปิด:</span>
                <input
                  type="time"
                  value={scheduleOpenAt}
                  onChange={(e) => setScheduleOpenAt(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-800"
                />
                <span className="text-slate-400">ถึง</span>
                <input
                  type="time"
                  value={scheduleCloseAt}
                  onChange={(e) => setScheduleCloseAt(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-800"
                />
                <button
                  type="button"
                  disabled={gateBusy || !scheduleOpenAt}
                  onClick={() => {
                    saveDayGate("scheduled", scheduleOpenAt, scheduleCloseAt);
                    setMobileScheduleOpen(false);
                  }}
                  className="rounded-lg bg-purple-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  บันทึก
                </button>
              </div>
            )}
          </div>

          {/* Desktop Full Header + Date Pills + Power Switch */}
          <div className="hidden md:block">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 px-3 py-1 text-xs font-bold text-purple-800 ring-1 ring-purple-200">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {displayMode === "day_play"
                    ? "โหมดแสดงผล: เฉพาะวันที่แข่ง (Follow Day Play)"
                    : "โหมดแสดงผล: แสดงทั้งหมด (All)"}
                </span>
                {displayMode === "day_play" && selectedDate && (
                  <span className="text-xs font-bold text-slate-600">
                    วันที่เลือก: {formatThaiDate(selectedDate)}
                    {selectedDate === todayStr ? " (วันนี้)" : ""}
                  </span>
                )}
              </div>
              <Link
                href="/admin/manage"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Settings2 className="h-3.5 w-3.5" />
                เปลี่ยนโหมดที่ Manage Tournament
              </Link>
            </div>

            {displayMode === "day_play" && tournamentDates.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                <span className="mr-1 text-xs font-bold text-slate-500">เลือกวันแข่ง:</span>
                {tournamentDates.map((d) => {
                  const isToday = d === todayStr;
                  const active = d === selectedDate;
                  const dayEval = evaluateCheckinGate(d, gates, new Date(nowTick));
                  const dotColor = dayEval.isOpen
                    ? "bg-emerald-400"
                    : dayEval.mode === "scheduled"
                    ? "bg-amber-400"
                    : "bg-slate-300";
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedDate(d)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? "bg-purple-700 text-white shadow-sm"
                          : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-purple-50 hover:text-purple-800"
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                      {formatThaiDate(d)}
                      {isToday ? " · วันนี้" : ""}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Per-Day Check-in Power Switch & Auto-Schedule Controls (Desktop) */}
            <div className="mt-3 flex flex-col gap-3 border-t border-slate-100 pt-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={gateBusy}
                  onClick={() => saveDayGate(activeGateEval.isOpen ? "closed" : "open")}
                  className={`inline-flex items-center gap-2.5 rounded-2xl px-4 py-2.5 text-xs font-black shadow-sm transition disabled:opacity-60 ${
                    activeGateEval.isOpen
                      ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-600/20"
                      : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                  }`}
                >
                  <span
                    className={`grid h-6 w-6 place-items-center rounded-full ${
                      activeGateEval.isOpen ? "bg-white/20 text-white" : "bg-white text-slate-500"
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    {activeGateEval.isOpen ? "Check-in: เปิดอยู่ (กดเพื่อปิด)" : "Check-in: ปิดอยู่ (กดเพื่อเปิด)"}
                  </span>
                </button>

                <div className="text-xs">
                  <p
                    className={`font-black ${
                      activeGateEval.isOpen
                        ? "text-emerald-700"
                        : activeGateEval.mode === "scheduled"
                        ? "text-amber-700"
                        : "text-slate-600"
                    }`}
                  >
                    สถานะวันที่ {formatThaiDate(activeGateDate)}: {activeGateEval.reason}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    ค่าเริ่มต้นทุกวันคือปิด Check-in · มีผลทันทีกับหน้า /checkin ของผู้เล่น
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <Clock3 className="h-4 w-4 shrink-0 text-purple-700" />
                <span className="font-bold text-slate-700">ตั้งเวลาเปิดอัตโนมัติ:</span>
                <input
                  type="time"
                  value={scheduleOpenAt}
                  onChange={(e) => setScheduleOpenAt(e.target.value)}
                  aria-label="เวลาเปิด Check-in อัตโนมัติ"
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
                />
                <span className="text-slate-400">ถึง</span>
                <input
                  type="time"
                  value={scheduleCloseAt}
                  onChange={(e) => setScheduleCloseAt(e.target.value)}
                  aria-label="เวลาปิด Check-in อัตโนมัติ (ไม่บังคับ)"
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
                />
                <button
                  type="button"
                  disabled={gateBusy || !scheduleOpenAt}
                  onClick={() => saveDayGate("scheduled", scheduleOpenAt, scheduleCloseAt)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                    activeGate?.mode === "scheduled"
                      ? "bg-amber-600 text-white hover:bg-amber-700"
                      : "bg-purple-700 text-white hover:bg-purple-800"
                  }`}
                >
                  {activeGate?.mode === "scheduled" ? "อัปเดตเวลาอัตโนมัติ" : "บันทึกตั้งเวลา"}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Metrics — 3 Columns in 1 Row on both Mobile & Desktop */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm md:p-5">
            <p className="truncate text-[11px] font-semibold text-slate-500 md:text-xs">
              <span className="md:hidden">ทั้งหมด</span>
              <span className="hidden md:inline">
                {displayMode === "day_play" && selectedDate
                  ? `รายการแข่งวันที่ ${formatThaiDate(selectedDate)}`
                  : "รายการทั้งหมด (รวมทีม 3 คู่)"}
              </span>
            </p>
            <p className="mt-0.5 text-2xl font-black tabular-nums text-slate-900 md:mt-1 md:text-3xl">
              {summary.total}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 shadow-sm md:p-5">
            <p className="truncate text-[11px] font-semibold text-emerald-700 md:text-xs">
              รายงานตัวแล้ว
            </p>
            <p className="mt-0.5 text-2xl font-black tabular-nums text-emerald-800 md:mt-1 md:text-3xl">
              {summary.checked}
            </p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 shadow-sm md:p-5">
            <p className="truncate text-[11px] font-semibold text-rose-700 md:text-xs">
              ยังไม่มา
            </p>
            <p className="mt-0.5 text-2xl font-black tabular-nums text-rose-800 md:mt-1 md:text-3xl">
              {summary.pending}
            </p>
          </div>
        </div>

        {/* Reporter Name & Search Filters */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm md:space-y-4 md:rounded-3xl md:p-5">
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                ชื่อผู้มารายงานตัว (จะถูกบันทึกพร้อม Stamp Time)
              </label>
              <input
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="ระบุชื่อผู้รายงานตัว เช่น สมชาย ใจดี (เว้นว่างได้จะบันทึกชื่อ Admin)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-purple-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">ประเภท</label>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as CategoryId | "ALL")}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              >
                <option value="ALL">ทุกประเภท</option>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortName} - {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">หน่วยงาน</label>
              <select
                value={orgFilter}
                onChange={(e) => setOrgFilter(e.target.value)}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              >
                <option value="ALL">ทุกหน่วยงาน</option>
                {orgs.map((o) => (
                  <option key={o} value={o}>
                    {o} - {ORG_NAMES[o] ?? o}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อนักกีฬา, ชื่อคู่, ชื่อย่อหน่วยงาน..."
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm outline-none focus:border-purple-500"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  ["ALL", "ทั้งหมด"],
                  ["pending", "ยังไม่มา"],
                  ["checked_in", "มาแล้ว"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => setStatusFilter(val)}
                  className={`rounded-xl px-3 py-2 text-xs font-bold ${
                    statusFilter === val
                      ? "bg-purple-700 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-600"
                  }`}
                >
                  {label}
                </button>
              ))}

              {/* Compact Sort By Icon Button + Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSortMenuOpen((o) => !o)}
                  title={SORT_OPTIONS.find((s) => s.value === sortBy)?.label ?? "Sort by"}
                  aria-label="Sort by"
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                    sortMenuOpen || sortBy !== "date_time"
                      ? "border-purple-300 bg-purple-50 text-purple-700"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <ArrowDownWideNarrow className="h-4 w-4" />
                </button>
                {sortMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setSortMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-11 z-30 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                      <p className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Sort by
                      </p>
                      {SORT_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setSortBy(opt.value);
                            setSortMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                            sortBy === opt.value
                              ? "bg-purple-50 text-purple-800"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold leading-tight">{opt.label}</p>
                            <p className="text-[10px] font-medium text-slate-400">{opt.sub}</p>
                          </div>
                          {sortBy === opt.value && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-purple-700" />
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {message && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold ${
                message.type === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {message.type === "ok" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          )}
        </section>

        {/* Check-in 2-column Grid on Desktop */}
        <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filtered.length === 0 ? (
            <div className="col-span-full rounded-3xl border-2 border-dashed border-slate-200 bg-white p-10 text-center text-sm font-bold text-slate-500">
              ไม่พบรายการที่ตรงกับตัวกรอง
            </div>
          ) : (
            filtered.map((entry) => {
              const rec = resolveCheckinRec(checkins, entry.key);
              const isChecked = rec?.status === "checked_in";
              return (
                <div
                  key={entry.key}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 shadow-sm transition hover:shadow-md ${
                    isChecked
                      ? "border-emerald-200 bg-emerald-50/35"
                      : "border-slate-200 bg-white hover:border-purple-300"
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <OrgLogo org={entry.org} logos={ORG_LOGOS} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="truncate text-sm font-black text-slate-900">
                          {entry.entryName}
                        </p>
                        <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {entry.category}
                          {entry.rubber ? ` · ${entry.rubber}` : ""}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs font-semibold text-purple-700">
                        {entry.org} · {ORG_NAMES[entry.org] ?? entry.org}
                      </p>
                      {(entry.firstTime || entry.matchIds?.length) && (
                        <p className="mt-1 text-[11px] font-bold text-slate-500">
                          {entry.firstTime ? `เวลา ${entry.firstTime}` : ""}
                          {entry.firstTime && entry.matchIds?.length ? " · " : ""}
                          {entry.matchIds?.length ? entry.matchIds.join(", ") : ""}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                    <div className="min-w-0 flex-1 text-xs">
                      {isChecked ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            รายงานตัวแล้ว
                          </span>
                          <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-600">
                            <Clock3 className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              {new Date(rec.checkedInAt).toLocaleString("th-TH")}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            ผู้รายงาน/บันทึก: {rec.checkedInByName}
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                          <XCircle className="h-3 w-3" />
                          ยังไม่รายงานตัว
                        </span>
                      )}
                    </div>

                    <div className="inline-flex shrink-0 items-center gap-1.5">
                      <button
                        onClick={() => setQrEntry(entry)}
                        className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                        title="ดู QR Code"
                        aria-label="ดู QR Code"
                      >
                        <QrCode className="h-4 w-4" />
                      </button>
                      {rec?.history?.length ? (
                        <button
                          onClick={() => setHistoryEntry(rec)}
                          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                          title="ดูประวัติการแก้ไข"
                          aria-label="ดูประวัติการแก้ไข"
                        >
                          <History className="h-4 w-4" />
                        </button>
                      ) : null}
                      {!isChecked ? (
                        <button
                          disabled={busyKey === entry.key}
                          onClick={() => submitCheckin(entry, "checked_in")}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          เช็กอิน
                        </button>
                      ) : (
                        <button
                          disabled={busyKey === entry.key}
                          onClick={() => submitCheckin(entry, "absent", true)}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          ยกเลิกเช็กอิน
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>

      {/* QR Code Modal */}
      {qrEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold text-purple-700">QR CHECK-IN PASS</span>
              <button
                onClick={() => setQrEntry(null)}
                className="rounded-full bg-slate-100 p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mx-auto mb-3 flex h-56 w-56 items-center justify-center rounded-2xl border-2 border-purple-200 bg-white p-2 shadow-inner">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt={`QR Check-in ${qrEntry.entryName}`} className="h-full w-full object-contain" />
              ) : (
                <div className="text-xs font-bold text-slate-400">กำลังสร้าง QR Code...</div>
              )}
            </div>
            <p className="text-sm font-black text-slate-900">{qrEntry.entryName}</p>
            <p className="text-xs font-semibold text-slate-500">
              {qrEntry.org} · {qrEntry.category}
            </p>
            <p className="mt-2 break-all rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-[10px] text-slate-600">
              {qrTargetUrl || qrEntry.key}
            </p>
            {qrTargetUrl && (
              <div className="mt-3 flex gap-2">
                <Link
                  href={`/checkin?key=${encodeURIComponent(qrEntry.key)}`}
                  target="_blank"
                  className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-purple-700 py-2 text-xs font-bold text-white hover:bg-purple-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  เปิดลิงก์เช็กอิน
                </Link>
                <a
                  href={qrDataUrl}
                  download={`qr-${qrEntry.org}-${qrEntry.category}.png`}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  บันทึกรูป
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* History Modal */}
      {historyEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-black">ประวัติการรายงานตัว</h3>
              <button
                onClick={() => setHistoryEntry(null)}
                className="rounded-full bg-slate-100 p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-xs font-bold text-purple-700">{historyEntry.entryName}</p>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {historyEntry.history.map((h, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex justify-between font-bold">
                    <span className={h.status === "checked_in" ? "text-emerald-700" : "text-rose-700"}>
                      {h.status === "checked_in" ? "รายงานตัวแล้ว" : "ยังไม่มา"}
                    </span>
                    <span className="text-slate-500">
                      {new Date(h.at).toLocaleString("th-TH")}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">ผู้บันทึก/รายงาน: {h.byName}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
