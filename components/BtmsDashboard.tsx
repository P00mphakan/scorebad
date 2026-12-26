"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  CalendarDays,
  Camera,
  Check,
  ClipboardList,
  Clock3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GitBranch,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Minus,
  Pencil,
  Plus,
  Printer,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  Trophy,
  Tv2,
  Undo2,
  Upload,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import BracketTree, {
  OrgLogo,
  formatThaiDate,
} from "@/components/BracketTree";
import ArcadePodiumView from "@/components/ArcadePodiumView";
// Preserved QAworld-style PodiumView (kept in codebase, disabled for now):
// import PodiumView from "@/components/PodiumView";
import { getBangkokNowParts, parseThaiDateNum } from "@/lib/checkin-gate";
import { getOrgRoster } from "@/lib/data/rosters";
import {
  exportOfficialClosingReport,
  exportPodiumCsv,
  exportPodiumPrintPdf,
} from "@/lib/podium-export";
import { ORG_LOGOS } from "@/lib/logos";
import {
  CATEGORIES,
  DEFAULT_GAMES,
  DEFAULT_RUBBERS,
  ORG_NAMES,
  type BracketSlot,
  type CategoryId,
  type CourtConfig,
  type GameScore,
  type HydratedMatch,
  type RubberScore,
  type SessionUser,
  type TournamentRecord,
} from "@/lib/types";

type TabId =
  | "สายการแข่งขัน"
  | "ผลการแข่งขัน"
  | "ตารางการแข่งขัน"
  | "Podium"
  | "ข้อมูลทีม"
  | "ค้นหานักกีฬา";

function getOrgFullName(org: string): string {
  return ORG_NAMES[org] ?? ORG_NAMES[org.toUpperCase()] ?? org;
}

function rubberLabelColor(r: RubberScore, side: "A" | "B") {
  if (r.status !== "finished" || !r.winner) {
    return "bg-slate-100 text-slate-500 border-slate-200";
  }
  return r.winner === side
    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
    : "bg-rose-50 text-rose-700 border-rose-200";
}

function slotDisplayName(slot: BracketSlot | null): string {
  if (!slot) return "รอผู้ชนะรอบก่อนหน้า";
  if (slot.isBye) return "Bye";
  return slot.seed ? `${slot.name} (Seed ${slot.seed})` : slot.name;
}

/**
 * Parse Thai BE date "14/12/2569" and time "18.00น" into sortable numeric key YYYYMMDDHHmm
 */
function parseScheduleSortKey(date?: string, time?: string): number {
  if (!date) return Number.MAX_SAFE_INTEGER;
  const [dd, mm, yyyy] = date.split("/").map(Number);
  const timeClean = (time ?? "00.00").replace(/[^\d.]/g, "");
  const [hh, min] = timeClean.split(".").map((n) => Number(n || 0));
  return (yyyy || 9999) * 100000000 + (mm || 0) * 1000000 + (dd || 0) * 10000 + (hh || 0) * 100 + (min || 0);
}

/**
 * Current Buddhist Era date/time numeric key (e.g. 2026-12-20 23:25 -> 256912202325)
 */
function getNowBeKey(): number {
  const now = new Date();
  const y = now.getFullYear() + 543;
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const hh = now.getHours();
  const min = now.getMinutes();
  return y * 100000000 + m * 1000000 + d * 10000 + hh * 100 + min;
}

function isPastDateMatch(m: HydratedMatch, nowKey: number): boolean {
  if (m.status === "finished") return true;
  if (!m.schedule?.date) return false;
  const matchKey = parseScheduleSortKey(m.schedule.date, m.schedule.time);
  return matchKey < nowKey;
}

export default function BtmsDashboard({
  initialMatches,
  initialUser,
  initialOrgNames,
  initialOrgLogos,
  initialOrgShorts,
  initialCourts,
  initialTournaments = [],
}: {
  initialMatches: HydratedMatch[];
  initialUser: SessionUser | null;
  initialOrgNames?: Record<string, string>;
  initialOrgLogos?: Record<string, string>;
  initialOrgShorts?: Record<string, string>;
  initialCourts?: CourtConfig[];
  initialTournaments?: TournamentRecord[];
}) {
  const router = useRouter();
  const activeTournament = useMemo(
    () =>
      initialTournaments.find((t) => t.status === "active") ??
      initialTournaments[0] ??
      null,
    [initialTournaments]
  );
  const isTournamentFrozen = Boolean(activeTournament?.frozen);
  const isCheckinClosed = Boolean(
    activeTournament?.checkinClosedForTournament || activeTournament?.frozen
  );
  // Promote Podium to Homepage & 1st menu item when tournament is frozen/finished;
  // automatically returns Podium to its original 4th slot when a new active tournament is created!
  const isPodiumHomepage = useMemo(() => {
    if (activeTournament?.frozen || activeTournament?.status === "archived") return true;
    const playable = initialMatches.filter((m) => m.status !== "bye");
    const allFinished = playable.length > 0 && playable.every((m) => m.status === "finished");
    return allFinished && (!activeTournament || activeTournament.season === "2569");
  }, [activeTournament, initialMatches]);
  const [matches, setMatches] = useState<HydratedMatch[]>(initialMatches);
  const [user, setUser] = useState<SessionUser | null>(initialUser);
  const [courts, setCourts] = useState<CourtConfig[]>(
    initialCourts ?? [1, 2, 3, 4, 5, 6].map((n) => ({ number: n, name: `สนาม ${n}`, active: true }))
  );
  const activeCourts = useMemo(() => courts.filter((c) => c.active), [courts]);
  const [orgNames, setOrgNames] = useState<Record<string, string>>(initialOrgNames ?? ORG_NAMES);
  const [orgLogos, setOrgLogos] = useState<Record<string, string>>(initialOrgLogos ?? ORG_LOGOS);
  const [orgShorts, setOrgShorts] = useState<Record<string, string>>(initialOrgShorts ?? {});
  const [editingOrg, setEditingOrg] = useState<{
    code: string;
    name: string;
    shortName: string;
    logoUrl: string;
  } | null>(null);
  const [orgSaveMsg, setOrgSaveMsg] = useState<string | null>(null);
  const [savingOrg, setSavingOrg] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>(
    isPodiumHomepage ? "Podium" : "สายการแข่งขัน"
  );
  const [selectedOrgCode, setSelectedOrgCode] = useState<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab") as TabId | null;
    const validTabs: TabId[] = [
      "สายการแข่งขัน",
      "ผลการแข่งขัน",
      "ตารางการแข่งขัน",
      "Podium",
      "ข้อมูลทีม",
      "ค้นหานักกีฬา",
    ];
    if (tabParam && validTabs.includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, []);
  const { defaultCategory, todayCategories } = useMemo(() => {
    const bkk = getBangkokNowParts();
    const dates = [
      ...new Set(
        initialMatches
          .filter((m) => m.status !== "bye" && m.schedule?.date)
          .map((m) => m.schedule!.date)
      ),
    ].sort((a, b) => parseThaiDateNum(a) - parseThaiDateNum(b));

    const targetDate =
      (dates.includes(bkk.thaiDateStr) ? bkk.thaiDateStr : null) ??
      dates.find((d) => parseThaiDateNum(d) >= bkk.thaiDateNum) ??
      dates[dates.length - 1] ??
      "";

    const cats = new Set<CategoryId>();
    if (targetDate) {
      for (const m of initialMatches) {
        if (m.status !== "bye" && m.schedule?.date === targetDate) {
          cats.add(m.category);
        }
      }
    }
    const firstActive =
      CATEGORIES.find((c) => cats.has(c.id))?.id ?? CATEGORIES[0].id;
    return { defaultCategory: firstActive, todayCategories: cats };
  }, [initialMatches]);

  const [category, setCategory] = useState<CategoryId>(defaultCategory);
  const [scheduleDayFilter, setScheduleDayFilter] = useState<string>("ALL");
  const [scheduleCatFilter, setScheduleCatFilter] = useState<CategoryId | "ALL">("ALL");
  const [resultsCatFilter, setResultsCatFilter] = useState<CategoryId | "ALL">("ALL");
  const [resultsDateFilter, setResultsDateFilter] = useState<string>("ALL");
  const [resultsQuery, setResultsQuery] = useState<string>("");
  const [hidePastMatches, setHidePastMatches] = useState<boolean>(true);
  const [query, setQuery] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [isCategorySticky, setIsCategorySticky] = useState(false);
  const categorySentinelRef = useRef<HTMLDivElement | null>(null);

  // Scorer modal state
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [draftRubbers, setDraftRubbers] = useState<RubberScore[]>([]);
  const [draftGames, setDraftGames] = useState<GameScore[]>([]);
  const [draftCourt, setDraftCourt] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [impactPending, setImpactPending] = useState<Record<string, unknown> | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingQueueCount, setPendingQueueCount] = useState(0);
  const [liveSyncState, setLiveSyncState] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [liveSyncTime, setLiveSyncTime] = useState<string>("");
  const liveVersionRef = useRef<number>(0);
  const liveDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function notifyLiveScreens(court: number | null, match?: HydratedMatch) {
    try {
      const bc = new BroadcastChannel("cmu-badminton-live");
      bc.postMessage({ court, match, timestamp: Date.now() });
      bc.close();
    } catch {
      // ignore if unsupported
    }
  }

  // Realtime SSE subscription + Online/Offline detection + Offline queue flush
  useEffect(() => {
    const refreshMatches = async () => {
      try {
        const res = await fetch("/api/matches", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { matches?: HydratedMatch[] };
          if (data.matches) setMatches(data.matches);
        }
      } catch {
        // ignore offline fetch failure
      }
    };

    const flushOfflineQueue = async () => {
      try {
        const raw = localStorage.getItem("cmu_badminton_offline_queue");
        if (!raw) return;
        const queue = JSON.parse(raw) as { matchId: string; payload: Record<string, unknown> }[];
        if (!queue.length) return;
        const remaining: typeof queue = [];
        for (const item of queue) {
          try {
            const res = await fetch(
              `/api/matches/${encodeURIComponent(item.matchId)}/score`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(item.payload),
              }
            );
            if (!res.ok && res.status >= 500) remaining.push(item);
          } catch {
            remaining.push(item);
          }
        }
        localStorage.setItem("cmu_badminton_offline_queue", JSON.stringify(remaining));
        setPendingQueueCount(remaining.length);
        await refreshMatches();
      } catch {
        // ignore storage error
      }
    };

    setIsOnline(navigator.onLine);
    try {
      const raw = localStorage.getItem("cmu_badminton_offline_queue");
      if (raw) setPendingQueueCount((JSON.parse(raw) as unknown[]).length);
    } catch {
      // ignore
    }

    const onOnline = () => {
      setIsOnline(true);
      flushOfflineQueue();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    // When tournament is frozen (finished), skip ALL background polling & focus refetches to keep Vercel load near 0!
    if (isTournamentFrozen) {
      return () => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      };
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") refreshMatches();
    };
    document.addEventListener("visibilitychange", onVisible);

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("cmu-badminton-live");
      bc.onmessage = () => {
        if (document.visibilityState === "visible") refreshMatches();
      };
    } catch {
      // ignore
    }

    const pollTimer = setInterval(() => {
      if (document.visibilityState === "visible") refreshMatches();
    }, 15_000);

    return () => {
      bc?.close();
      clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Track when the category selector bar sticks below the top header (h-16 = 64px)
  useEffect(() => {
    if (activeTab !== "สายการแข่งขัน") {
      setIsCategorySticky(false);
      return;
    }
    const sentinel = categorySentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsCategorySticky(!entry.isIntersecting);
      },
      { rootMargin: "-65px 0px 0px 0px", threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeTab]);

  const nowBeKey = useMemo(() => getNowBeKey(), []);

  const selectedMatch = useMemo(
    () => matches.find((m) => m.id === selectedMatchId) ?? null,
    [matches, selectedMatchId]
  );

  // Real metrics (excluding Bye matches)
  const playableMatches = useMemo(
    () => matches.filter((m) => m.status !== "bye"),
    [matches]
  );
  const stats = useMemo(() => {
    const total = playableMatches.length;
    const live = playableMatches.filter((m) => m.status === "live").length;
    const finished = playableMatches.filter((m) => m.status === "finished").length;
    const pending = playableMatches.filter((m) => m.status === "pending").length;
    return { total, live, finished, pending };
  }, [playableMatches]);

  const currentCatMeta = CATEGORIES.find((c) => c.id === category)!;
  const currentCategoryMatches = useMemo(
    () => matches.filter((m) => m.category === category),
    [matches, category]
  );

  // Schedule dates
  const scheduleDates = useMemo(() => {
    const map = new Map<string, { date: string; kind: string; day: string; sortKey: number }>();
    for (const m of matches) {
      if (!m.schedule?.date) continue;
      const kind = m.category === "TEAM" ? "TEAM" : "IND";
      const key = `${m.schedule.date}|${kind}|${m.schedule.day}`;
      if (!map.has(key)) {
        map.set(key, {
          date: m.schedule.date,
          kind,
          day: m.schedule.day,
          sortKey: parseScheduleSortKey(m.schedule.date, "00.00"),
        });
      }
    }
    return [...map.entries()].sort((a, b) => a[1].sortKey - b[1].sortKey);
  }, [matches]);

  // Schedule: upcoming/live FIRST, past/finished at the BOTTOM (with optional hide toggle)
  const { upcomingSchedule, pastSchedule } = useMemo(() => {
    const filtered = matches
      .filter((m) => Boolean(m.schedule))
      .filter((m) => (scheduleCatFilter === "ALL" ? true : m.category === scheduleCatFilter))
      .filter((m) => {
        if (scheduleDayFilter === "ALL") return true;
        const key = `${m.schedule!.date}|${m.category === "TEAM" ? "TEAM" : "IND"}|${m.schedule!.day}`;
        return key === scheduleDayFilter;
      });

    const sortAsc = (a: HydratedMatch, b: HydratedMatch) => {
      const ka = parseScheduleSortKey(a.schedule?.date, a.schedule?.time);
      const kb = parseScheduleSortKey(b.schedule?.date, b.schedule?.time);
      if (ka !== kb) return ka - kb;
      return (a.schedule?.orderPlay ?? 0) - (b.schedule?.orderPlay ?? 0);
    };

    const upcoming: HydratedMatch[] = [];
    const past: HydratedMatch[] = [];

    for (const m of filtered) {
      if (isPastDateMatch(m, nowBeKey)) past.push(m);
      else upcoming.push(m);
    }

    upcoming.sort((a, b) => {
      // Live matches float to the very top
      if (a.status === "live" && b.status !== "live") return -1;
      if (b.status === "live" && a.status !== "live") return 1;
      return sortAsc(a, b);
    });
    // Past matches sorted newest-first so most recent past match is right below upcoming
    past.sort((a, b) => sortAsc(b, a));

    return { upcomingSchedule: upcoming, pastSchedule: past };
  }, [matches, scheduleCatFilter, scheduleDayFilter, nowBeKey]);

  const recordedMatches = useMemo(() => {
    const q = resultsQuery.trim().toLowerCase();
    return matches
      .filter((m) => m.status === "live" || m.status === "finished")
      .filter((m) => (resultsCatFilter === "ALL" ? true : m.category === resultsCatFilter))
      .filter((m) =>
        resultsDateFilter === "ALL" ? true : m.schedule?.date === resultsDateFilter
      )
      .filter((m) => {
        if (!q) return true;
        const hay = [
          m.id,
          m.category,
          m.round,
          m.teamA?.name ?? "",
          m.teamA?.org ?? "",
          orgNames[m.teamA?.org ?? ""] ?? getOrgFullName(m.teamA?.org ?? ""),
          m.teamB?.name ?? "",
          m.teamB?.org ?? "",
          orgNames[m.teamB?.org ?? ""] ?? getOrgFullName(m.teamB?.org ?? ""),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
  }, [matches, resultsCatFilter, resultsDateFilter, resultsQuery, orgNames]);

  const uniqueDates = useMemo(() => {
    const s = new Set<string>();
    for (const m of matches) {
      if (m.schedule?.date) s.add(m.schedule.date);
    }
    return [...s].sort(
      (a, b) => parseScheduleSortKey(a, "00.00") - parseScheduleSortKey(b, "00.00")
    );
  }, [matches]);

  // Unique athletes count across all individual/doubles categories (deduplicated by normalized name)
  const uniqueAthletesCount = useMemo(() => {
    const names = new Set<string>();
    for (const m of matches) {
      if (m.roundIndex !== 0 || m.category === "TEAM") continue;
      for (const s of [m.slotA, m.slotB]) {
        if (!s || s.isBye || !s.name) continue;
        const parts = s.name.split("-");
        for (const raw of parts) {
          const clean = raw
            .replace(/\([^)]*\)/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();
          if (clean.length >= 2) names.add(clean);
        }
      }
    }
    return names.size;
  }, [matches]);

  // Organizations directory
  const orgDirectory = useMemo(() => {
    const map = new Map<
      string,
      { code: string; name: string; entries: Set<string>; categories: Set<CategoryId> }
    >();
    const addOrgEntry = (code: string, cat: CategoryId, entryName: string) => {
      const cur = map.get(code) ?? {
        code,
        name: orgNames[code] ?? getOrgFullName(code),
        entries: new Set<string>(),
        categories: new Set<CategoryId>(),
      };
      cur.entries.add(`${cat}:${entryName}`);
      cur.categories.add(cat);
      map.set(code, cur);
    };
    for (const m of matches) {
      if (m.roundIndex !== 0) continue;
      for (const s of [m.slotA, m.slotB]) {
        if (!s || s.isBye || !s.org || s.org === "-") continue;
        addOrgEntry(s.org, m.category, s.name);
        // For cross-org OPEN pairs like "สุวัฒน์ ตันยะ (DENT)-พีรพัฒน์ วงศ์สุวรรณ (MC)",
        // also include the partner's org (e.g. MC) in the directory
        if (m.category === "OPEN" && s.name) {
          const matchesParen = s.name.matchAll(/\(([A-Za-z0-9_]+)\)/g);
          for (const pm of matchesParen) {
            const pOrg = pm[1]?.trim();
            if (pOrg && pOrg !== s.org && (ORG_NAMES[pOrg] || orgNames[pOrg])) {
              addOrgEntry(pOrg, m.category, s.name);
            }
          }
        }
      }
    }
    return [...map.values()].sort((a, b) => a.code.localeCompare(b.code));
  }, [matches, orgNames]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return matches.filter((m) => {
      if (m.status === "bye") return false;
      const hay = [
        m.id,
        m.category,
        m.round,
        m.teamA?.name ?? "",
        m.teamA?.org ?? "",
        getOrgFullName(m.teamA?.org ?? ""),
        m.teamB?.name ?? "",
        m.teamB?.org ?? "",
        getOrgFullName(m.teamB?.org ?? ""),
        m.schedule?.code ?? "",
        m.schedule?.date ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [matches, query]);

  const canScore = Boolean(user && user.role !== "pending");

  function openScorer(m: HydratedMatch) {
    setSelectedMatchId(m.id);
    setModalError(null);
    setImpactPending(null);
    setLiveSyncState("idle");
    setLiveSyncTime("");
    liveVersionRef.current = m.version;
    setDraftCourt(m.court ?? null);
    if (m.category === "TEAM") {
      const base =
        m.rubbers && m.rubbers.length === 3
          ? m.rubbers.map((r) => ({ ...r }))
          : DEFAULT_RUBBERS.map((r) => ({ ...r }));
      setDraftRubbers(base);
    } else {
      const baseGames =
        m.games && m.games.length === 3
          ? m.games.map((g) => ({ ...g }))
          : DEFAULT_GAMES.map((g) => ({ ...g }));
      setDraftGames(baseGames);
    }
  }

  function updateDraftGame(idx: number, patch: Partial<GameScore>, immediate = false) {
    setDraftGames((old) => {
      const nextArr = old.map((g, i) => {
        if (i !== idx) return g;
        const next = { ...g, ...patch };
        if (next.status === "finished" && next.scoreA !== null && next.scoreB !== null) {
          next.winner =
            next.scoreA > next.scoreB ? "A" : next.scoreB > next.scoreA ? "B" : null;
        } else if (next.status === "pending") {
          next.winner = null;
        }
        return next;
      });
      pushLiveUpdate({ games: nextArr, immediate });
      return nextArr;
    });
  }

  const draftGamesSummary = useMemo(() => {
    if (!selectedMatch || selectedMatch.category === "TEAM") return null;
    let wA = 0;
    let wB = 0;
    for (const g of draftGames) {
      if (g.status === "finished" && g.winner) {
        if (g.winner === "A") wA++;
        else if (g.winner === "B") wB++;
      }
    }
    const nA = selectedMatch.teamA?.name ?? "คู่ 1";
    const nB = selectedMatch.teamB?.name ?? "คู่ 2";
    const hasGames = draftGames.some((g) => g.scoreA !== null || g.scoreB !== null);
    if (!hasGames && selectedMatch.scoreA !== null && selectedMatch.scoreB !== null) {
      wA = selectedMatch.scoreA;
      wB = selectedMatch.scoreB;
    }
    if (wA >= 2) {
      return { wA, wB, done: true, text: `${nA} ชนะ ${wA} - ${wB} เกม` };
    }
    if (wB >= 2) {
      return { wA, wB, done: true, text: `${nB} ชนะ ${wB} - ${wA} เกม` };
    }
    return {
      wA,
      wB,
      done: false,
      text: `ผลเกมรวม: ${wA} - ${wB} (ชนะ 2 ใน 3 เกม)`,
    };
  }, [draftGames, selectedMatch]);

  function updateDraftRubber(idx: number, patch: Partial<RubberScore>) {
    setDraftRubbers((old) => {
      const nextArr = old.map((r, i) => {
        if (i !== idx) return r;
        const next = { ...r, ...patch };
        if (next.status === "finished" && next.scoreA !== null && next.scoreB !== null) {
          next.winner =
            next.scoreA > next.scoreB ? "A" : next.scoreB > next.scoreA ? "B" : null;
        } else if (next.status === "pending") {
          next.winner = null;
        }
        return next;
      });
      pushLiveUpdate({ rubbers: nextArr });
      return nextArr;
    });
  }

  const draftTeamSummary = useMemo(() => {
    if (!selectedMatch || selectedMatch.category !== "TEAM") return null;
    let totalA = 0;
    let totalB = 0;
    let thirtyA = 0;
    let thirtyB = 0;
    let finishedCount = 0;
    for (const r of draftRubbers) {
      totalA += r.scoreA ?? 0;
      totalB += r.scoreB ?? 0;
      if (r.scoreA === 30) thirtyA++;
      if (r.scoreB === 30) thirtyB++;
      if (r.status === "finished" && r.scoreA !== null && r.scoreB !== null) {
        finishedCount++;
      }
    }
    const nA = selectedMatch.teamA?.name ?? "ทีม 1";
    const nB = selectedMatch.teamB?.name ?? "ทีม 2";
    if (finishedCount === 3) {
      if (totalA > totalB) {
        return {
          totalA,
          totalB,
          thirtyA,
          thirtyB,
          text: `${nA} ชนะด้วยคะแนนดิบรวม ${totalA}-${totalB} (คู่ที่ได้ 30 แต้ม: ${thirtyA}-${thirtyB})`,
          done: true,
        };
      }
      if (totalB > totalA) {
        return {
          totalA,
          totalB,
          thirtyA,
          thirtyB,
          text: `${nB} ชนะด้วยคะแนนดิบรวม ${totalB}-${totalA} (คู่ที่ได้ 30 แต้ม: ${thirtyB}-${thirtyA})`,
          done: true,
        };
      }
      if (thirtyA > thirtyB) {
        return {
          totalA,
          totalB,
          thirtyA,
          thirtyB,
          text: `${nA} ชนะ (คะแนนดิบรวมเท่ากัน ${totalA}-${totalB} · ชนะด้วยจำนวนคู่ที่ได้ 30 แต้ม ${thirtyA}-${thirtyB} คู่)`,
          done: true,
        };
      }
      if (thirtyB > thirtyA) {
        return {
          totalA,
          totalB,
          thirtyA,
          thirtyB,
          text: `${nB} ชนะ (คะแนนดิบรวมเท่ากัน ${totalA}-${totalB} · ชนะด้วยจำนวนคู่ที่ได้ 30 แต้ม ${thirtyB}-${thirtyA} คู่)`,
          done: true,
        };
      }
    }
    return {
      totalA,
      totalB,
      thirtyA,
      thirtyB,
      text: `คะแนนดิบรวมตอนนี้: ${nA} ${totalA} - ${totalB} ${nB} · จบแล้ว ${finishedCount}/3 คู่ (คู่ 30 แต้ม: ${thirtyA}-${thirtyB})`,
      done: false,
    };
  }, [draftRubbers, selectedMatch]);

  function pushLiveUpdate(params: {
    scoreA?: number | null;
    scoreB?: number | null;
    rubbers?: RubberScore[];
    games?: GameScore[];
    court?: number | null;
    immediate?: boolean;
  }) {
    if (!selectedMatch || !user || user.role === "pending") return;
    const targetCourt = params.court !== undefined ? params.court : draftCourt;
    // Only auto-push when a court is assigned OR match is already live
    if (targetCourt === null && selectedMatch.status !== "live") return;

    if (liveDebounceRef.current) clearTimeout(liveDebounceRef.current);
    setLiveSyncState("syncing");

    const exec = async () => {
      try {
        const res = await fetch(
          `/api/matches/${encodeURIComponent(selectedMatch.id)}/score`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: "live",
              court: targetCourt,
              expectedVersion: liveVersionRef.current,
              ...(params.rubbers
                ? { rubbers: params.rubbers }
                : params.games
                ? { games: params.games }
                : { scoreA: params.scoreA, scoreB: params.scoreB }),
            }),
          }
        );
        const data = (await res.json()) as {
          version?: number;
          updatedMatch?: HydratedMatch;
          matches?: HydratedMatch[];
          error?: string;
          conflict?: boolean;
        };
        if (!res.ok) {
          if (data.conflict && data.matches) {
            setMatches(data.matches);
            const latest = data.matches.find((m) => m.id === selectedMatch.id);
            if (latest) liveVersionRef.current = latest.version;
          }
          setLiveSyncState("error");
          return;
        }
        if (typeof data.version === "number") {
          liveVersionRef.current = data.version;
        }
        if (data.matches) {
          setMatches(data.matches);
        }
        setLiveSyncState("synced");
        setLiveSyncTime(new Date().toLocaleTimeString("th-TH"));
        notifyLiveScreens(targetCourt, data.updatedMatch);
      } catch {
        setLiveSyncState("error");
      }
    };

    if (params.immediate) {
      exec();
    } else {
      liveDebounceRef.current = setTimeout(exec, 100);
    }
  }

  async function saveScore(payload: {
    action?: "save" | "reset";
    status?: "pending" | "live" | "finished";
    scoreA?: number | null;
    scoreB?: number | null;
    rubbers?: RubberScore[];
    games?: GameScore[];
    force?: boolean;
    keepOpen?: boolean;
  }) {
    if (!selectedMatch) return;
    setSaving(true);
    setModalError(null);
    const { keepOpen, ...restPayload } = payload;
    const fullPayload = {
      ...restPayload,
      court: draftCourt,
      expectedVersion: liveVersionRef.current || selectedMatch.version,
    };

    // Optimistic UI update so match cards & results respond immediately (0ms)
    if (restPayload.action !== "reset") {
      setMatches((prev) =>
        prev.map((m) => {
          if (m.id !== selectedMatch.id) return m;
          const nextStatus = restPayload.status ?? m.status;
          let nextScoreA =
            restPayload.scoreA !== undefined ? restPayload.scoreA : m.scoreA;
          let nextScoreB =
            restPayload.scoreB !== undefined ? restPayload.scoreB : m.scoreB;
          if (restPayload.games) {
            nextScoreA = restPayload.games.filter((g) => g.status === "finished" && g.winner === "A").length;
            nextScoreB = restPayload.games.filter((g) => g.status === "finished" && g.winner === "B").length;
          } else if (restPayload.rubbers) {
            nextScoreA = restPayload.rubbers.reduce((acc, r) => acc + (r.scoreA ?? 0), 0);
            nextScoreB = restPayload.rubbers.reduce((acc, r) => acc + (r.scoreB ?? 0), 0);
          }
          return {
            ...m,
            status: nextStatus,
            scoreA: nextScoreA,
            scoreB: nextScoreB,
            rubbers: restPayload.rubbers ?? m.rubbers,
            games: restPayload.games ?? m.games,
            court: draftCourt,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    }
    try {
      if (!navigator.onLine) {
        throw new Error("OFFLINE");
      }
      const res = await fetch(
        `/api/matches/${encodeURIComponent(selectedMatch.id)}/score`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fullPayload),
        }
      );
      const data = (await res.json()) as {
        version?: number;
        matches?: HydratedMatch[];
        error?: string;
        conflict?: boolean;
        impactWarning?: boolean;
      };
      if (!res.ok) {
        if (data.conflict && data.matches) {
          setMatches(data.matches);
          const latest = data.matches.find((m) => m.id === selectedMatch.id);
          if (latest) liveVersionRef.current = latest.version;
        }
        if (data.impactWarning) {
          setImpactPending(fullPayload);
        }
        setModalError(data.error ?? "บันทึกคะแนนไม่สำเร็จ");
        setSaving(false);
        return;
      }
      if (typeof data.version === "number") {
        liveVersionRef.current = data.version;
      }
      if (data.matches) {
        setMatches(data.matches);
      }
      notifyLiveScreens(draftCourt);
      setLiveSyncState("synced");
      setLiveSyncTime(new Date().toLocaleTimeString("th-TH"));
      setImpactPending(null);
      setSaving(false);
      if (!keepOpen && payload.status !== "live") {
        setSelectedMatchId(null);
      }
    } catch {
      try {
        const raw = localStorage.getItem("cmu_badminton_offline_queue");
        const q = raw ? (JSON.parse(raw) as unknown[]) : [];
        q.push({ matchId: selectedMatch.id, payload: fullPayload });
        localStorage.setItem("cmu_badminton_offline_queue", JSON.stringify(q));
        setPendingQueueCount(q.length);
      } catch {
        // ignore storage error
      }
      setModalError("ไม่มีอินเทอร์เน็ต — ระบบบันทึกคะแนนเข้าคิวออฟไลน์แล้ว และจะส่งอัตโนมัติเมื่อกลับมาออนไลน์");
      setSaving(false);
    }
  }

  async function handleUndoScore() {
    if (!selectedMatch) return;
    setSaving(true);
    setModalError(null);
    try {
      const res = await fetch("/api/scores/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: selectedMatch.id,
          action: "undo",
          expectedVersion: selectedMatch.version,
        }),
      });
      const data = (await res.json()) as { matches?: HydratedMatch[]; error?: string };
      if (!res.ok) {
        setModalError(data.error ?? "ไม่สามารถย้อนกลับ (Undo) ได้");
        setSaving(false);
        return;
      }
      if (data.matches) {
        setMatches(data.matches);
        const updated = data.matches.find((m) => m.id === selectedMatch.id);
        if (updated) {
          if (updated.category === "TEAM" && updated.rubbers) {
            setDraftRubbers(updated.rubbers.map((r) => ({ ...r })));
          } else {
            setDraftGames(
              updated.games && updated.games.length === 3
                ? updated.games.map((g) => ({ ...g }))
                : DEFAULT_GAMES.map((g) => ({ ...g }))
            );
          }
        }
      }
    } catch {
      setModalError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อ Undo ได้");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveOrg() {
    if (!editingOrg) return;
    setSavingOrg(true);
    setOrgSaveMsg(null);
    try {
      const res = await fetch("/api/admin/orgs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingOrg),
      });
      const data = (await res.json()) as {
        error?: string;
        names?: Record<string, string>;
        logos?: Record<string, string>;
        shortNames?: Record<string, string>;
      };
      if (!res.ok) {
        setOrgSaveMsg(data.error ?? "บันทึกข้อมูลหน่วยงานไม่สำเร็จ");
        setSavingOrg(false);
        return;
      }
      if (data.names) setOrgNames(data.names);
      if (data.logos) setOrgLogos(data.logos);
      if (data.shortNames) setOrgShorts(data.shortNames);
      setEditingOrg(null);
    } catch {
      setOrgSaveMsg("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSavingOrg(false);
    }
  }

  function handleLogoFilePick(file?: File) {
    if (!file || !editingOrg) return;
    if (file.size > 5_000_000) {
      setOrgSaveMsg("ไฟล์ภาพใหญ่เกิน 5MB กรุณาเลือกไฟล์ที่เล็กลง");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === "string" ? reader.result : null;
      if (!rawUrl) return;
      // SVG stays crisp and tiny as-is
      if (file.type === "image/svg+xml" && rawUrl.length < 150_000) {
        setEditingOrg((prev) => (prev ? { ...prev, logoUrl: rawUrl } : null));
        setOrgSaveMsg(null);
        return;
      }
      // Auto-resize raster logos to max 200x200px (~10-25KB) for fast page loads
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 200;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            let compressed = canvas.toDataURL("image/webp", 0.85);
            if (!compressed.startsWith("data:image/webp")) {
              compressed = canvas.toDataURL("image/png");
            }
            setEditingOrg((prev) => (prev ? { ...prev, logoUrl: compressed } : null));
            setOrgSaveMsg(null);
            return;
          }
        } catch {
          // fallback below
        }
        setEditingOrg((prev) => (prev ? { ...prev, logoUrl: rawUrl } : null));
        setOrgSaveMsg(null);
      };
      img.onerror = () => {
        setOrgSaveMsg("ไม่สามารถอ่านไฟล์ภาพนี้ได้");
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.refresh();
  }

  function renderScheduleRow(m: HydratedMatch, muted = false) {
    return (
      <tr
        key={m.id}
        onClick={() => openScorer(m)}
        className={`cursor-pointer border-b border-slate-100 transition hover:bg-purple-50/40 ${
          muted ? "bg-slate-50/60 opacity-75" : "bg-white"
        }`}
      >
        <td className="p-3 whitespace-nowrap">
          <div className="font-bold text-slate-900">
            {formatThaiDate(m.schedule?.date)}
          </div>
          <div className="text-[11px] font-semibold text-purple-700">
            เวลา {m.schedule?.time}
          </div>
        </td>
        <td className="p-3 whitespace-nowrap">
          <span className="rounded-lg bg-purple-50 px-2 py-1 text-[11px] font-bold text-purple-900 ring-1 ring-purple-100">
            {m.id}
          </span>
          <div className="mt-0.5 text-[10px] text-slate-500">
            {m.round} · #{m.schedule?.orderPlay}
          </div>
        </td>
        <td className="p-3">
          <div className="flex items-center gap-2">
            <OrgLogo org={m.teamA?.org ?? "-"} logos={orgLogos} size="sm" />
            <div className="min-w-0">
              <div className="font-bold text-slate-900">
                {slotDisplayName(m.teamA)}
              </div>
              {m.teamA?.org && m.teamA.org !== "-" && (
                <div className="text-[10px] text-slate-500">
                  {getOrgFullName(m.teamA.org)}
                </div>
              )}
            </div>
          </div>
        </td>
        <td className="p-3">
          <div className="flex items-center gap-2">
            <OrgLogo org={m.teamB?.org ?? "-"} logos={orgLogos} size="sm" />
            <div className="min-w-0">
              <div className="font-bold text-slate-900">
                {slotDisplayName(m.teamB)}
              </div>
              {m.teamB?.org && m.teamB.org !== "-" && (
                <div className="text-[10px] text-slate-500">
                  {getOrgFullName(m.teamB.org)}
                </div>
              )}
            </div>
          </div>
        </td>
        <td className="p-3 text-right whitespace-nowrap">
          {m.status === "finished" ? (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
              จบ ({m.scoreA}-{m.scoreB})
            </span>
          ) : m.status === "live" ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
              LIVE
            </span>
          ) : muted ? (
            <span className="rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600">
              ผ่านกำหนดแล้ว
            </span>
          ) : (
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
              รอแข่ง
            </span>
          )}
        </td>
      </tr>
    );
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside
          className={`${
            mobileMenu ? "fixed inset-y-0 left-0 z-50 flex" : "hidden"
          } w-[256px] shrink-0 flex-col bg-[#1e1640] p-5 text-white md:sticky md:top-0 md:flex md:h-screen`}
        >
          <div className="mb-8 flex items-center gap-3 px-1">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white p-1 shadow-md">
              <img
                src="/cmu-logo.png"
                alt="CMU Badminton Logo"
                className="h-full w-full rounded-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="truncate text-base font-black leading-tight">
                CMU Badminton
              </div>
              <div className="truncate text-[10px] text-purple-200">
                เชียงใหม่ · TOURNAMENT 2569
              </div>
            </div>
            <button
              className="ml-auto md:hidden"
              onClick={() => setMobileMenu(false)}
              aria-label="ปิดเมนู"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="space-y-5 overflow-y-auto pr-1">
            <div>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-purple-300/70">
                การแข่งขัน
              </p>
              <div className="space-y-1">
                {(
                  isPodiumHomepage
                    ? ([
                        [Trophy, "Podium"],
                        [GitBranch, "สายการแข่งขัน"],
                        [Activity, "ผลการแข่งขัน"],
                        [CalendarDays, "ตารางการแข่งขัน"],
                      ] as const)
                    : ([
                        [GitBranch, "สายการแข่งขัน"],
                        [Activity, "ผลการแข่งขัน"],
                        [CalendarDays, "ตารางการแข่งขัน"],
                        [Trophy, "Podium"],
                      ] as const)
                ).map(([Icon, label]) => (
                  <button
                    key={label}
                    onClick={() => {
                      setActiveTab(label);
                      setMobileMenu(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                      activeTab === label
                        ? "bg-purple-600 text-white shadow-lg shadow-purple-950/40"
                        : "text-purple-100 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-purple-300/70">
                ข้อมูล & ค้นหา
              </p>
              <div className="space-y-1">
                {(
                  [
                    [Users, "ข้อมูลทีม"],
                    [Search, "ค้นหานักกีฬา"],
                  ] as const
                ).map(([Icon, label]) => (
                  <button
                    key={label}
                    onClick={() => {
                      setActiveTab(label);
                      setMobileMenu(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                      activeTab === label
                        ? "bg-purple-600 text-white shadow-lg shadow-purple-950/40"
                        : "text-purple-100 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {label}
                  </button>
                ))}
                <Link
                  href="/overlay"
                  onClick={() => setMobileMenu(false)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-lime-300/25 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 px-3.5 py-2.5 text-sm font-semibold text-white shadow-md shadow-purple-950/30 transition hover:from-purple-500 hover:to-indigo-500"
                >
                  <span className="flex items-center gap-3">
                    <Camera className="h-4 w-4 shrink-0 text-lime-300" />
                    แต่งรูปแชร์สกอร์
                  </span>
                  <span className="rounded-full bg-lime-300 px-1.5 py-0.5 text-[10px] font-black leading-none text-slate-900">
                    NEW
                  </span>
                </Link>
              </div>
            </div>

            <div>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-purple-300/70">
                หน้าจอสนาม (Live)
              </p>
              <div className="space-y-1">
                <Link
                  href="/display"
                  prefetch={false}
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-purple-100 hover:bg-white/10"
                >
                  <Tv2 className="h-4 w-4 shrink-0 text-emerald-300" />
                  Live Score (คะแนนสด)
                </Link>
                <div className="grid grid-cols-3 gap-1 px-2 pt-0.5">
                  {activeCourts.map((c) => (
                    <Link
                      key={c.number}
                      href={`/display/${c.number}`}
                      prefetch={false}
                      className="rounded-lg bg-white/10 py-1 text-center text-[10px] font-bold text-purple-100 hover:bg-emerald-600 hover:text-white"
                    >
                      C{c.number}
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            {user?.role === "admin" && (
              <div>
                <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
                  ผู้ดูแลระบบ (Admin)
                </p>
                <div className="space-y-1">
                  <Link
                    href="/admin/dayplay"
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-purple-100 hover:bg-white/10"
                  >
                    <ClipboardList className="h-4 w-4 shrink-0 text-emerald-300" />
                    คิวแข่งประจำวัน (Day Play)
                  </Link>
                  <Link
                    href="/admin/checkin"
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-purple-100 hover:bg-white/10"
                  >
                    <UserCheck className="h-4 w-4 shrink-0 text-amber-300" />
                    รายงานตัวนักกีฬา
                  </Link>
                  <Link
                    href="/admin/manage"
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-purple-100 hover:bg-white/10"
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0 text-purple-300" />
                    จัดการระบบ (Manage)
                  </Link>
                  <Link
                    href="/admin/users"
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-purple-100 hover:bg-white/10"
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0 text-sky-300" />
                    จัดการผู้ใช้/สิทธิ์
                  </Link>
                  <div className="mt-1.5 rounded-xl border border-white/10 bg-white/5 p-2">
                    <p className="mb-1.5 px-1.5 text-[10px] font-bold text-amber-200/90">
                      Export สรุปผลรางวัลทุกประเภท
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          exportPodiumCsv(matches, orgNames, orgShorts);
                          setMobileMenu(false);
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600/90 px-2 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-500"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                        Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          exportPodiumPrintPdf(matches, orgNames, orgShorts);
                          setMobileMenu(false);
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-purple-600/90 px-2 py-1.5 text-[11px] font-bold text-white transition hover:bg-purple-500"
                      >
                        <Printer className="h-3.5 w-3.5 shrink-0" />
                        PDF
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        exportOfficialClosingReport(
                          matches,
                          orgNames,
                          orgShorts,
                          activeTournament?.name
                        );
                        setMobileMenu(false);
                      }}
                      className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500/90 px-2 py-1.5 text-[11px] font-black text-slate-950 transition hover:bg-amber-400"
                    >
                      <ClipboardList className="h-3.5 w-3.5 shrink-0" />
                      รายงานปิดโครงการ
                    </button>
                  </div>
                </div>
              </div>
            )}
          </nav>

          <div className="mt-auto space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
            {user ? (
              <>
                <div className="flex items-center gap-2 text-sm font-bold">
                  <ShieldCheck className="h-4 w-4 text-emerald-300" />
                  <span className="truncate">{user.displayName}</span>
                </div>
                <p className="text-xs text-purple-100/80">
                  {user.email} ·{" "}
                  {user.role === "admin"
                    ? "ผู้ดูแลระบบ"
                    : user.role === "referee"
                    ? "กรรมการ"
                    : "รออนุมัติสิทธิ์"}
                </p>
                <div className="flex gap-2">
                  <Link
                    href="/profile"
                    className="flex flex-1 items-center justify-center rounded-xl bg-purple-600 py-2 text-xs font-bold text-white hover:bg-purple-500"
                  >
                    โปรไฟล์
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-white/10 py-2 text-xs font-bold text-white hover:bg-white/20"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    ออก
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Lock className="h-4 w-4 text-amber-300" />
                  <span>โหมดผู้ชมทั่วไป</span>
                </div>
                <p className="text-xs leading-relaxed text-purple-100/80">
                  เข้าสู่ระบบเพื่อบันทึกคะแนนและยืนยันผลการแข่งขัน
                </p>
                <Link
                  href="/login"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 py-2.5 text-xs font-bold text-white shadow-lg shadow-purple-900/30 transition hover:bg-purple-500"
                >
                  <LogIn className="h-4 w-4" />
                  เข้าสู่ระบบ
                </Link>
              </>
            )}
          </div>
        </aside>

        {/* Main */}
        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur md:px-8">
            <div className="flex items-center gap-3">
              <button
                className="md:hidden"
                onClick={() => setMobileMenu(true)}
                aria-label="เปิดเมนู"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <p className="text-[11px] font-bold text-purple-700">
                  CMU Badminton · 2569
                </p>
                <p className="text-sm font-bold md:text-base">
                  การแข่งขันกีฬาแบดมินตันบุคลากร มช.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold sm:inline-flex ${
                  isOnline
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-100 text-rose-700"
                }`}
              >
                {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {isOnline ? "Online" : "Offline"}
                {pendingQueueCount > 0 ? ` (คิว ${pendingQueueCount})` : ""}
              </span>
              {user && (
                <div className="flex items-center gap-2">
                  <span className="hidden rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 sm:inline-flex">
                    {user.role === "admin" ? "ADMIN" : user.role === "referee" ? "REFEREE" : "PENDING"} · {user.username}
                  </span>
                  <button
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    ออกจากระบบ
                  </button>
                </div>
              )}
            </div>
          </header>

          <div
            className={`mx-auto max-w-[1560px] space-y-5 ${
              activeTab === "Podium" ? "p-2.5 pt-2 md:p-8" : "p-4 md:p-8"
            }`}
          >
            {/* Hero Banner with CMU Logo (hidden on mobile Podium view) */}
            <section
              className={`${
                activeTab === "Podium" ? "hidden md:block" : ""
              } relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#2c1a57] via-[#5c3b96] to-[#2e6f5e] p-6 text-white shadow-xl shadow-purple-950/15 md:p-8`}
            >
              <div className="absolute -right-10 -top-16 h-64 w-64 rounded-full border-[35px] border-white/10" />
              <div className="relative flex flex-col justify-between gap-5 md:flex-row md:items-center">
                <div className="flex items-center gap-4 md:gap-5">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-white p-1.5 shadow-xl ring-4 ring-white/25 md:h-24 md:w-24">
                    <img
                      src="/cmu-logo.png"
                      alt="ตราสัญลักษณ์มหาวิทยาลัยเชียงใหม่"
                      className="h-full w-full rounded-full object-contain"
                    />
                  </div>
                  <div>
                    <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
                      <Trophy className="h-3.5 w-3.5" /> CHIANG MAI UNIVERSITY
                    </div>
                    <h1 className="text-2xl font-black tracking-tight md:text-4xl">
                      CMU Badminton
                    </h1>
                    <p className="mt-1 text-xs text-purple-100 md:text-sm">
                      การแข่งขันกีฬาแบดมินตันบุคลากร มหาวิทยาลัยเชียงใหม่ ประจำปี 2569
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-purple-100">
                      <span className="flex items-center gap-1.5">
                        <CalendarDays className="h-4 w-4" />
                        ประเภททีม: 14, 17–19 ธ.ค. 2569 · ประเภทคู่: 21–25 ธ.ค. 2569
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-4 w-4" />
                        ประเภททีม: ชายคู่ · หญิงคู่ · คู่ผสม (ตัดสินคะแนนดิบรวม 3 คู่ · เท่ากันดูคู่ 30 แต้ม)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center md:self-center">
                  <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 p-3 backdrop-blur">
                    <div>
                      <p className="text-sm font-black">
                        {orgDirectory.length} หน่วยงาน · {uniqueAthletesCount} นักกีฬา
                      </p>
                      <p className="text-xs text-purple-100">
                        9 ประเภทการแข่งขัน
                      </p>
                    </div>
                  </div>
                  {isCheckinClosed ? (
                    <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white/80 backdrop-blur">
                      <Lock className="h-4 w-4 shrink-0" />
                      <div className="text-left leading-tight">
                        <p className="text-xs font-black">ปิดรับ Check-in</p>
                        <p className="text-[10px] text-purple-100">การแข่งขันจบลงแล้ว</p>
                      </div>
                    </div>
                  ) : (
                    <Link
                      href="/checkin"
                      className="flex items-center justify-center gap-2.5 rounded-2xl border border-emerald-300/40 bg-emerald-500 px-4 py-3 text-white shadow-lg shadow-emerald-950/25 transition hover:bg-emerald-400 active:scale-[0.98]"
                    >
                      <UserCheck className="h-5 w-5 shrink-0" />
                      <div className="text-left leading-tight">
                        <p className="text-sm font-black">Check-in</p>
                        <p className="text-[11px] font-semibold text-emerald-50">
                          รายงานตัวนักกีฬา
                        </p>
                      </div>
                    </Link>
                  )}
                </div>
              </div>
            </section>

            {/* Real stats (hidden on mobile Podium view) */}
            <div
              className={`${
                activeTab === "Podium" ? "hidden md:grid" : "grid"
              } grid-cols-2 gap-3 md:grid-cols-4`}
            >
              {[
                [Trophy, "แมตช์แข่งขันจริง (ไม่นับ Bye)", stats.total, "text-purple-700 bg-purple-50"],
                [Radio, "กำลังแข่งขัน", stats.live, "text-emerald-700 bg-emerald-50"],
                [Check, "จบการแข่งขันแล้ว", stats.finished, "text-blue-700 bg-blue-50"],
                [Clock3, "รอแข่งขัน", stats.pending, "text-amber-700 bg-amber-50"],
              ].map(([Icon, label, value, tone]: any) => (
                <div
                  key={label}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className={`mb-2 grid h-9 w-9 place-items-center rounded-xl ${tone}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="mt-1 text-2xl font-black tabular-nums">{value}</p>
                </div>
              ))}
            </div>

            {/* Primary Tabs (compact mobile shortcut bar; hidden on mobile Podium view) */}
            {activeTab !== "Podium" && (
              <div className="flex gap-2 overflow-x-auto pb-1 md:hidden">
                {(
                  (isPodiumHomepage
                    ? [
                        "Podium",
                        "สายการแข่งขัน",
                        "ผลการแข่งขัน",
                        "ตารางการแข่งขัน",
                        "ข้อมูลทีม",
                        "ค้นหานักกีฬา",
                      ]
                    : [
                        "สายการแข่งขัน",
                        "ผลการแข่งขัน",
                        "ตารางการแข่งขัน",
                        "Podium",
                        "ข้อมูลทีม",
                        "ค้นหานักกีฬา",
                      ]) as TabId[]
                ).map((t) => (
                  <button
                    key={t}
                    onClick={() => setActiveTab(t)}
                    className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                      activeTab === t
                        ? "bg-purple-700 text-white shadow-md"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            {/* TAB: PODIUM (Arcade Theme; previous QAworld PodiumView kept in components/PodiumView.tsx) */}
            {activeTab === "Podium" && (
              <ArcadePodiumView
                matches={matches}
                orgLogos={orgLogos}
                orgNames={orgNames}
                orgShorts={orgShorts}
                isAdmin={user?.role === "admin"}
                tournaments={initialTournaments}
                onJumpToBracket={(catId) => {
                  setCategory(catId);
                  setActiveTab("สายการแข่งขัน");
                }}
              />
            )}
            {/* Legacy QAworld-style PodiumView preserved (not deleted):
            {activeTab === "Podium" && (
              <PodiumView
                matches={matches}
                orgLogos={orgLogos}
                orgNames={orgNames}
                orgShorts={orgShorts}
                onJumpToBracket={(catId) => {
                  setCategory(catId);
                  setActiveTab("สายการแข่งขัน");
                }}
              />
            )}
            */}

            {activeTab === "สายการแข่งขัน" && (
              <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
                <div ref={categorySentinelRef} className="h-px w-full" aria-hidden="true" />
                <div
                  className={`sticky top-16 z-20 -mx-4 mb-4 px-4 transition-all duration-200 md:-mx-6 md:px-6 ${
                    isCategorySticky
                      ? "border-b border-slate-200/90 bg-white/95 py-2 shadow-sm backdrop-blur"
                      : "py-0"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <h2
                        className={`flex items-center gap-2 font-black transition-all ${
                          isCategorySticky ? "text-sm" : "text-lg"
                        }`}
                      >
                        <GitBranch
                          className={`shrink-0 text-purple-700 ${
                            isCategorySticky ? "h-4 w-4" : "h-5 w-5"
                          }`}
                        />
                        <span className="truncate">
                          {isCategorySticky
                            ? `${currentCatMeta.shortName} · ${currentCatMeta.name}`
                            : `สายการแข่งขัน ${currentCatMeta.name} (${currentCatMeta.shortName})`}
                        </span>
                      </h2>
                      {!isCategorySticky && (
                        <p className="mt-1 text-xs text-slate-500">
                          {currentCatMeta.description} · เส้นสีเขียว = ผ่านเข้ารอบแล้ว
                          {canScore
                            ? " · คลิกที่แมตช์เพื่อดูรายละเอียดหรือบันทึกผล"
                            : " · คลิกที่แมตช์เพื่อดูรายละเอียด"}
                        </p>
                      )}
                    </div>

                    <div
                      className={`flex gap-1.5 ${
                        isCategorySticky
                          ? "max-w-full flex-nowrap overflow-x-auto pb-0.5"
                          : "max-w-full flex-nowrap overflow-x-auto pb-0.5 md:flex-wrap md:overflow-visible"
                      }`}
                    >
                      {CATEGORIES.map((c) => {
                        const playsToday = todayCategories.has(c.id);
                        return (
                          <button
                            key={c.id}
                            onClick={() => setCategory(c.id)}
                            title={playsToday ? `${c.name} · มีคิวแข่งวันนี้` : c.name}
                            className={`inline-flex shrink-0 items-center gap-1.5 font-bold transition ${
                              isCategorySticky
                                ? "rounded-lg px-2.5 py-1 text-[11px]"
                                : "rounded-xl px-3 py-1.5 text-xs"
                            } ${
                              category === c.id
                                ? "bg-purple-700 text-white shadow-sm"
                                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            {playsToday && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  category === c.id ? "bg-emerald-300" : "bg-emerald-500"
                                }`}
                              />
                            )}
                            {c.shortName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <BracketTree
                  matches={currentCategoryMatches}
                  allMatches={matches}
                  isTeam={currentCatMeta.isTeam}
                  logos={orgLogos}
                  onSelectMatch={openScorer}
                  onChangeCategory={setCategory}
                />
              </section>
            )}

            {/* TAB 2: RESULTS */}
            {activeTab === "ผลการแข่งขัน" && (
              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-black">
                      <Activity className="h-5 w-5 text-emerald-600" />
                      ผลการแข่งขันที่บันทึกแล้ว ({recordedMatches.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      เรียงจากแมตช์ที่จบล่าสุดขึ้นบนสุด (จบก่อนอยู่ด้านล่าง)
                    </p>
                  </div>
                </div>

                {/* Filters: Search + Category + Date */}
                <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
                  <div className="relative sm:col-span-2 lg:col-span-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      value={resultsQuery}
                      onChange={(e) => setResultsQuery(e.target.value)}
                      placeholder="ค้นหาชื่อนักกีฬา, ทีม หรือหน่วยงาน (เช่น DENT, ทันต)..."
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-purple-500 focus:bg-white"
                    />
                  </div>
                  <select
                    value={resultsCatFilter}
                    onChange={(e) =>
                      setResultsCatFilter(e.target.value as CategoryId | "ALL")
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold outline-none focus:border-purple-500"
                  >
                    <option value="ALL">ทุกประเภทการแข่งขัน</option>
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortName} - {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={resultsDateFilter}
                    onChange={(e) => setResultsDateFilter(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold outline-none focus:border-purple-500"
                  >
                    <option value="ALL">ทุกวันที่แข่งขัน</option>
                    {uniqueDates.map((d) => (
                      <option key={d} value={d}>
                        {formatThaiDate(d)}
                      </option>
                    ))}
                  </select>
                </div>

                {recordedMatches.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                    <ClipboardList className="mx-auto mb-3 h-10 w-10 text-slate-400" />
                    <p className="text-sm font-bold text-slate-700">
                      ยังไม่มีผลการแข่งขันที่บันทึกไว้
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      ผลการแข่งขันจะแสดงที่นี่โดยอัตโนมัติทันทีที่มีการบันทึกคะแนน
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recordedMatches.map((m) => (
                      <div
                        key={m.id}
                        onClick={() => openScorer(m)}
                        className="cursor-pointer rounded-2xl border border-slate-200 p-4 transition hover:border-purple-300 hover:bg-purple-50/20"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-slate-500">
                              {m.id} · {m.round}
                              {m.schedule
                                ? ` · ${formatThaiDate(m.schedule.date)} เวลา ${m.schedule.time}`
                                : ""}
                              {m.updatedAt
                                ? ` · บันทึกล่าสุด ${new Date(m.updatedAt).toLocaleTimeString("th-TH")}`
                                : ""}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm font-black">
                              <OrgLogo
                                org={m.teamA?.org ?? "-"}
                                logos={orgLogos}
                                size="sm"
                              />
                              <span>{slotDisplayName(m.teamA)}</span>
                              <span className="rounded-lg bg-purple-50 px-2 py-0.5 text-purple-800 tabular-nums">
                                {m.scoreA ?? 0} - {m.scoreB ?? 0}
                              </span>
                              <OrgLogo
                                org={m.teamB?.org ?? "-"}
                                logos={orgLogos}
                                size="sm"
                              />
                              <span>{slotDisplayName(m.teamB)}</span>
                            </div>
                          </div>
                          {canScore && (
                            <button
                              onClick={() => openScorer(m)}
                              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                            >
                              ดู / แก้ไข
                            </button>
                          )}
                        </div>
                        {m.category === "TEAM" && m.rubbers && (
                          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              {m.rubbers.map((r) => (
                                <div
                                  key={r.type}
                                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                                >
                                  <span className="font-bold text-slate-600">
                                    {r.order}. {r.label}
                                  </span>
                                  <span className="font-black tabular-nums">
                                    {r.scoreA ?? "-"} : {r.scoreB ?? "-"}
                                  </span>
                                </div>
                              ))}
                            </div>
                            {m.teamSummary && (
                              <p className="text-xs font-bold text-emerald-800">
                                สรุปผลทีม: {m.teamSummary}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: SCHEDULE (Date first column + upcoming on top + hide/collapse past) */}
            {activeTab === "ตารางการแข่งขัน" && (
              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-black">
                      <CalendarDays className="h-5 w-5 text-purple-700" />
                      ตารางการแข่งขันจริง
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      กำลังจะแข่ง {upcomingSchedule.length} รายการ · ผ่านไปแล้ว/จบแล้ว{" "}
                      {pastSchedule.length} รายการ
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHidePastMatches((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        hidePastMatches
                          ? "border-purple-300 bg-purple-50 text-purple-800"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {hidePastMatches ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                      {hidePastMatches
                        ? `แสดงรายการที่ผ่านไปแล้ว (${pastSchedule.length})`
                        : `ซ่อนรายการที่ผ่านไปแล้ว (${pastSchedule.length})`}
                    </button>

                    <select
                      value={scheduleCatFilter}
                      onChange={(e) =>
                        setScheduleCatFilter(e.target.value as CategoryId | "ALL")
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                    >
                      <option value="ALL">ทุกประเภท</option>
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.shortName} - {c.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={scheduleDayFilter}
                      onChange={(e) => setScheduleDayFilter(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                    >
                      <option value="ALL">ทุกวันแข่งขัน</option>
                      {scheduleDates.map(([key, info]) => (
                        <option key={key} value={key}>
                          {info.kind === "TEAM" ? "ทีม" : "คู่"} ·{" "}
                          {formatThaiDate(info.date)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="p-3 font-bold">วันที่ / เวลา</th>
                        <th className="p-3 font-bold">แมตช์</th>
                        <th className="p-3 font-bold">ทีม / คู่แข่งขัน 1</th>
                        <th className="p-3 font-bold">ทีม / คู่แข่งขัน 2</th>
                        <th className="p-3 font-bold text-right">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {upcomingSchedule.length > 0 ? (
                        upcomingSchedule.map((m) => renderScheduleRow(m, false))
                      ) : (
                        <tr>
                          <td
                            colSpan={5}
                            className="p-6 text-center text-xs text-slate-500"
                          >
                            ไม่มีรายการแข่งขันที่ยังไม่ถึงกำหนดตามตัวกรองนี้
                          </td>
                        </tr>
                      )}

                      {!hidePastMatches && pastSchedule.length > 0 && (
                        <>
                          <tr className="border-y border-slate-200 bg-slate-100/90">
                            <td
                              colSpan={5}
                              className="px-3 py-2 text-[11px] font-black text-slate-600"
                            >
                              รายการที่แข่งขันผ่านไปแล้ว / จบแล้ว ({pastSchedule.length} รายการ — จัดเรียงไว้ด้านล่างสุด)
                            </td>
                          </tr>
                          {pastSchedule.map((m) => renderScheduleRow(m, true))}
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* TAB 4: ORGANIZATIONS / TEAMS */}
            {activeTab === "ข้อมูลทีม" && (
              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
                {selectedOrgCode ? (() => {
                  const orgObj = orgDirectory.find((o) => o.code === selectedOrgCode);
                  const displayShort = orgShorts[selectedOrgCode] || selectedOrgCode;
                  const displayFull = orgObj?.name ?? orgNames[selectedOrgCode] ?? getOrgFullName(selectedOrgCode);
                  const { teams, individuals } = getOrgRoster(selectedOrgCode);
                  const groupedInd = CATEGORIES.filter((c) => !c.isTeam)
                    .map((cat) => ({
                      cat,
                      items: individuals.filter((i) => i.category === cat.id),
                    }))
                    .filter((g) => g.items.length > 0);
                  const totalTeamMembers = teams.reduce((sum, t) => sum + t.members.length, 0);

                  return (
                    <div className="space-y-5">
                      {/* Header Bar with Back Button */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setSelectedOrgCode(null)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
                          >
                            ← กลับหน้ารวมหน่วยงาน
                          </button>
                          <OrgLogo org={selectedOrgCode} logos={orgLogos} size="md" />
                          <div className="min-w-0">
                            <h2 className="text-base font-black text-slate-900 sm:text-lg">
                              {displayFull}
                            </h2>
                            <p className="text-xs font-semibold text-purple-700">
                              {displayShort} · ประเภททีม {teams.length} ทีม ({totalTeamMembers} คน) · ประเภทบุคคล/คู่ {individuals.length} คู่
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setQuery(selectedOrgCode);
                            setActiveTab("ค้นหานักกีฬา");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-800 transition hover:bg-purple-100"
                        >
                          <Search className="h-3.5 w-3.5" />
                          ดูตารางแข่งของสังกัดนี้
                        </button>
                      </div>

                      {/* Section 1: TEAM Rosters */}
                      <div className="space-y-3">
                        <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
                          <span className="rounded-lg bg-purple-100 px-2 py-0.5 text-xs font-black text-purple-800">
                            TEAM
                          </span>
                          รายชื่อนักกีฬาประเภททีม ({teams.length} ทีม)
                        </h3>
                        {teams.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-500">
                            สังกัดนี้ไม่มีรายชื่อสมัครในประเภททีม
                          </div>
                        ) : (
                          <div className="grid gap-3 md:grid-cols-2">
                            {teams.map((t) => (
                              <div
                                key={t.teamCode}
                                className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
                              >
                                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-sm font-black text-purple-900">
                                    ทีม {t.teamCode}
                                  </span>
                                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">
                                    {t.members.length} คน
                                  </span>
                                </div>
                                {t.uncertainNote && (
                                  <p className="mb-2 rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                                    หมายเหตุ: {t.uncertainNote}
                                  </p>
                                )}
                                <ol className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                  {t.members.map((member, idx) => (
                                    <li
                                      key={`${t.teamCode}-${idx}-${member}`}
                                      className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                                    >
                                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-100 text-[10px] font-black text-purple-800">
                                        {idx + 1}
                                      </span>
                                      <span className="truncate">{member}</span>
                                    </li>
                                  ))}
                                </ol>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Section 2: INDIVIDUAL / DOUBLES / OPEN Rosters */}
                      <div className="space-y-3">
                        <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
                          <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-black text-emerald-800">
                            INDIVIDUAL
                          </span>
                          รายชื่อนักกีฬาประเภทบุคคล / คู่ และ Open ({individuals.length} คู่)
                        </h3>
                        {groupedInd.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-500">
                            สังกัดนี้ไม่มีรายชื่อสมัครในประเภทบุคคล / คู่
                          </div>
                        ) : (
                          <div className="grid gap-3 md:grid-cols-2">
                            {groupedInd.map(({ cat, items }) => (
                              <div
                                key={cat.id}
                                className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
                              >
                                <div className="mb-2.5 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-black text-amber-300">
                                      {cat.shortName}
                                    </span>
                                    <span className="text-sm font-black text-slate-900">
                                      {cat.name}
                                    </span>
                                  </div>
                                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">
                                    {items.length} คู่
                                  </span>
                                </div>
                                <div className="space-y-1.5">
                                  {items.map((item, idx) => (
                                    <div
                                      key={`${cat.id}-${idx}-${item.pairName}`}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                                    >
                                      <span>{item.pairName}</span>
                                      {item.seed && (
                                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                                          {item.seed}
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })() : (
                  <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-black">
                    <Users className="h-5 w-5 text-purple-700" />
                    หน่วยงาน / คณะที่เข้าร่วม ({orgDirectory.length} หน่วยงาน)
                  </h2>
                  {user?.role === "admin" && (
                    <span className="rounded-full bg-purple-50 px-3 py-1 text-xs font-bold text-purple-800">
                      คลิกปุ่มแก้ไขเพื่อเปลี่ยนชื่อ / ชื่อย่อ / โลโก้
                    </span>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {orgDirectory.map((org) => {
                    const displayShort = orgShorts[org.code] || org.code;
                    const hasLogo = Boolean(orgLogos[org.code]);
                    return (
                      <div
                        key={org.code}
                        className="flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-purple-400 hover:bg-white"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedOrgCode(org.code)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <OrgLogo org={org.code} logos={orgLogos} size="md" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-black text-slate-900">
                              {org.name}
                            </p>
                            <p className="truncate text-xs font-semibold text-purple-700">
                              {displayShort}
                              {!hasLogo && (
                                <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                                  (รอเพิ่มโลโก้)
                                </span>
                              )}
                            </p>
                            <p className="mt-1 truncate text-[11px] text-slate-500">
                              ส่งเข้าแข่งขัน {org.entries.size} รายการ ({[...org.categories].join(", ")})
                            </p>
                          </div>
                        </button>
                        {user?.role === "admin" && (
                          <button
                            type="button"
                            onClick={() => {
                              setOrgSaveMsg(null);
                              setEditingOrg({
                                code: org.code,
                                name: orgNames[org.code] ?? getOrgFullName(org.code),
                                shortName: orgShorts[org.code] ?? org.code,
                                logoUrl: orgLogos[org.code] ?? "",
                              });
                            }}
                            className="shrink-0 rounded-xl border border-purple-200 bg-purple-50 p-2 text-purple-700 hover:bg-purple-100"
                            title={`แก้ไขข้อมูล ${org.code}`}
                            aria-label={`แก้ไขข้อมูล ${org.code}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                  </>
                )}
              </section>
            )}

            {/* TAB 5: SEARCH */}
            {activeTab === "ค้นหานักกีฬา" && (
              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
                <h2 className="mb-3 flex items-center gap-2 text-lg font-black">
                  <Search className="h-5 w-5 text-purple-700" />
                  ค้นหานักกีฬา / หน่วยงาน / แมตช์
                </h2>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="พิมพ์ชื่อนักกีฬา, ชื่อย่อคณะ เช่น DENT, MED, SCI, OOU หรือรหัสแมตช์..."
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100"
                />

                <div className="mt-4">
                  {!query.trim() ? (
                    <p className="text-xs text-slate-500">
                      กรอกคำค้นหาเพื่อดูรายการแมตช์ทั้งหมดที่ตรงกันจากทั้ง 9 ประเภท
                    </p>
                  ) : searchResults.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      ไม่พบรายการที่ตรงกับ &ldquo;{query}&rdquo;
                    </p>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {searchResults.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => openScorer(m)}
                          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-purple-400 hover:bg-white"
                        >
                          <div className="mb-2 flex items-center justify-between text-[10px] font-bold text-slate-500">
                            <span>
                              {m.id} · {m.round}
                            </span>
                            {m.schedule && (
                              <span>
                                {formatThaiDate(m.schedule.date)} {m.schedule.time}
                              </span>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-xs font-bold">
                              <OrgLogo
                                org={m.teamA?.org ?? "-"}
                                logos={orgLogos}
                                size="xs"
                              />
                              <span className="truncate">{slotDisplayName(m.teamA)}</span>
                            </div>
                            <div className="flex items-center gap-2 text-xs font-bold">
                              <OrgLogo
                                org={m.teamB?.org ?? "-"}
                                logos={orgLogos}
                                size="xs"
                              />
                              <span className="truncate">{slotDisplayName(m.teamB)}</span>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            <footer className="pb-5 text-center text-xs text-slate-400">
              CMU Badminton · Chiang Mai University Personnel Badminton Tournament 2569
              {!user && (
                <>
                  {" · "}
                  <Link href="/login" className="hover:text-purple-700 hover:underline">
                    สำหรับเจ้าหน้าที่
                  </Link>
                </>
              )}
            </footer>
          </div>
        </section>
      </div>

      {/* Admin Edit Organization Modal */}
      {editingOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-purple-700">
                  ADMIN · แก้ไขข้อมูลหน่วยงาน ({editingOrg.code})
                </p>
                <h3 className="text-lg font-black text-slate-900">
                  แก้ไขชื่อ / ชื่อย่อ / โลโก้
                </h3>
              </div>
              <button
                onClick={() => setEditingOrg(null)}
                className="rounded-full bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-1 ring-1 ring-slate-200">
                  {editingOrg.logoUrl ? (
                    <img
                      src={editingOrg.logoUrl}
                      alt={editingOrg.shortName}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs font-black text-purple-800">
                      {editingOrg.shortName.slice(0, 4)}
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-purple-700 px-3 py-2 text-xs font-bold text-white hover:bg-purple-800">
                    <Upload className="h-3.5 w-3.5" />
                    อัปโหลดรูปโลโก้
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleLogoFilePick(e.target.files?.[0])}
                    />
                  </label>
                  <p className="text-[10px] text-slate-500">PNG, JPG, WebP, SVG (ไม่เกิน 1.8MB)</p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  ชื่อเต็มหน่วยงาน
                </label>
                <input
                  value={editingOrg.name}
                  onChange={(e) =>
                    setEditingOrg((prev) => (prev ? { ...prev, name: e.target.value } : null))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  ชื่อย่อหน่วยงาน
                </label>
                <input
                  value={editingOrg.shortName}
                  onChange={(e) =>
                    setEditingOrg((prev) =>
                      prev ? { ...prev, shortName: e.target.value } : null
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  หรือวางลิงก์รูปภาพโลโก้ (URL)
                </label>
                <input
                  value={editingOrg.logoUrl.startsWith("data:") ? "" : editingOrg.logoUrl}
                  onChange={(e) =>
                    setEditingOrg((prev) =>
                      prev ? { ...prev, logoUrl: e.target.value } : null
                    )
                  }
                  placeholder="https://..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs outline-none focus:border-purple-600 focus:bg-white"
                />
              </div>

              {orgSaveMsg && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                  {orgSaveMsg}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={savingOrg}
                  onClick={handleSaveOrg}
                  className="flex-1 rounded-xl bg-purple-700 py-2.5 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-60"
                >
                  {savingOrg ? "กำลังบันทึก..." : "บันทึกข้อมูลหน่วยงาน"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingOrg(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600"
                >
                  ยกเลิก
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Scorer / Match Detail Modal */}
      {selectedMatch && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-purple-700">
                  {selectedMatch.id} · {selectedMatch.round}
                  {selectedMatch.schedule
                    ? ` · ${formatThaiDate(selectedMatch.schedule.date)} เวลา ${selectedMatch.schedule.time}`
                    : ""}
                </p>
                <h3 className="mt-0.5 text-lg font-black text-slate-900">
                  {selectedMatch.category === "TEAM"
                    ? canScore
                      ? "ผลการแข่งขันประเภททีม (รวมคะแนนดิบ 3 คู่ · เท่ากันดูคู่ 30 แต้ม)"
                      : "รายละเอียดการแข่งขันประเภททีม (รวมคะแนนดิบ 3 คู่)"
                    : canScore
                    ? "รายงานผลการแข่งขัน"
                    : "รายละเอียดการแข่งขัน"}
                </h3>
                {canScore && (
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                    ระบุคะแนนได้ระหว่าง 0–30 คะแนนเท่านั้น
                  </p>
                )}
              </div>
              <button
                onClick={() => setSelectedMatchId(null)}
                className="rounded-full bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
                aria-label="ปิด"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedMatch.status === "bye" ? (
              <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 text-center">
                <p className="text-sm font-bold text-blue-900">
                  แมตช์นี้เป็น Bye —{" "}
                  <span className="underline">{selectedMatch.winnerSlot?.name}</span>{" "}
                  ผ่านเข้าสู่รอบถัดไป ({selectedMatch.nextMatchId}) โดยอัตโนมัติ
                </p>
              </div>
            ) : (
              <>
                {canScore ? (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                    <span className="font-bold text-slate-700">
                      สนามแข่งขัน (สำหรับจอ TV Mode):
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDraftCourt(null)}
                        className={`rounded-lg px-2.5 py-1 font-bold ${
                          draftCourt === null
                            ? "bg-slate-700 text-white"
                            : "bg-white text-slate-600 ring-1 ring-slate-200"
                        }`}
                      >
                        ไม่ระบุ
                      </button>
                      {activeCourts.map((c) => (
                        <button
                          key={c.number}
                          type="button"
                          onClick={() => {
                            setDraftCourt(c.number);
                            if (selectedMatch.category === "TEAM") {
                              pushLiveUpdate({ rubbers: draftRubbers, court: c.number, immediate: true });
                            } else {
                              pushLiveUpdate({
                                games: draftGames,
                                court: c.number,
                                immediate: true,
                              });
                            }
                          }}
                          className={`rounded-lg px-2.5 py-1 font-bold ${
                            draftCourt === c.number
                              ? "bg-purple-700 text-white"
                              : "bg-white text-slate-600 ring-1 ring-slate-200"
                          }`}
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mb-3 flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <span className="font-bold text-slate-600">สนามแข่งขัน</span>
                    <span
                      className={`rounded-lg px-2.5 py-1 font-bold ${
                        selectedMatch.court
                          ? "bg-purple-700 text-white"
                          : "bg-white text-slate-500 ring-1 ring-slate-200"
                      }`}
                    >
                      {selectedMatch.court ? `สนาม ${selectedMatch.court}` : "ยังไม่ระบุสนาม"}
                    </span>
                  </div>
                )}

                    {user && liveSyncState !== "idle" && (
                      <div
                        className={`mb-3 flex items-center justify-between rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                          liveSyncState === "syncing"
                            ? "bg-amber-50 text-amber-800"
                            : liveSyncState === "synced"
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        <span>
                          {liveSyncState === "syncing"
                            ? "● กำลังส่งคะแนนขึ้นจอ TV แบบ Real-time..."
                            : liveSyncState === "synced"
                            ? `● ซิงก์คะแนนสดขึ้นจอ TV แล้ว (${liveSyncTime})`
                            : "● ซิงก์ไม่สำเร็จ กรุณากดบันทึกอีกครั้ง"}
                        </span>
                      </div>
                    )}

                {selectedMatch.category === "TEAM" ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3 text-center">
                      <div>
                        <div className="mx-auto mb-1.5 flex items-center justify-center gap-2">
                          <OrgLogo
                            org={selectedMatch.teamA?.org ?? "-"}
                            logos={orgLogos}
                            size="md"
                          />
                          {selectedMatch.teamA?.org && selectedMatch.teamA.org !== "-" && (
                            <span className="rounded-lg bg-purple-50 px-2 py-0.5 text-xs font-black tracking-wide text-purple-800 ring-1 ring-purple-200">
                              {orgShorts[selectedMatch.teamA.org] || selectedMatch.teamA.org}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-black">
                          {slotDisplayName(selectedMatch.teamA)}
                        </p>
                      </div>
                      <div>
                        <div className="mx-auto mb-1.5 flex items-center justify-center gap-2">
                          <OrgLogo
                            org={selectedMatch.teamB?.org ?? "-"}
                            logos={orgLogos}
                            size="md"
                          />
                          {selectedMatch.teamB?.org && selectedMatch.teamB.org !== "-" && (
                            <span className="rounded-lg bg-purple-50 px-2 py-0.5 text-xs font-black tracking-wide text-purple-800 ring-1 ring-purple-200">
                              {orgShorts[selectedMatch.teamB.org] || selectedMatch.teamB.org}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-black">
                          {slotDisplayName(selectedMatch.teamB)}
                        </p>
                      </div>
                    </div>

                    {draftRubbers.map((r, idx) => (
                      <div key={r.type} className="rounded-2xl border border-slate-200 p-4">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-black text-slate-800">
                            คู่ที่ {r.order}: {r.label} ({r.type})
                          </p>
                          {r.status === "finished" && r.winner ? (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                              {r.winner === "A"
                                ? `${selectedMatch.teamA?.name ?? "ทีม 1"} ชนะ`
                                : `${selectedMatch.teamB?.name ?? "ทีม 2"} ชนะ`}
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">
                              ยังไม่จบคู่
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          {(["A", "B"] as const).map((side) => {
                            const val = side === "A" ? r.scoreA : r.scoreB;
                            const label =
                              side === "A"
                                ? selectedMatch.teamA?.name ?? "ทีม 1"
                                : selectedMatch.teamB?.name ?? "ทีม 2";
                            return (
                              <div
                                key={side}
                                className={`rounded-xl border p-2.5 text-center ${rubberLabelColor(
                                  r,
                                  side
                                )}`}
                              >
                                <p className="mb-1.5 truncate text-[11px] font-bold">
                                  {label}
                                </p>
                                {canScore ? (
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateDraftRubber(idx, {
                                          [side === "A" ? "scoreA" : "scoreB"]: Math.max(
                                            0,
                                            (val ?? 0) - 1
                                          ),
                                        })
                                      }
                                      className="rounded-lg bg-white p-1.5 text-slate-700 ring-1 ring-slate-200"
                                    >
                                      <Minus className="h-3.5 w-3.5" />
                                    </button>
                                    <input
                                      type="number"
                                      min={0}
                                      max={30}
                                      value={val ?? ""}
                                      onChange={(e) => {
                                        const parsed =
                                          e.target.value === ""
                                            ? null
                                            : Math.min(30, Math.max(0, Math.floor(Number(e.target.value))));
                                        updateDraftRubber(idx, {
                                          [side === "A" ? "scoreA" : "scoreB"]: parsed,
                                        });
                                      }}
                                      placeholder="0"
                                      className="w-16 rounded-lg border border-slate-200 bg-white py-1 text-center text-base font-black text-slate-900 tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      disabled={(val ?? 0) >= 30}
                                      onClick={() =>
                                        updateDraftRubber(idx, {
                                          [side === "A" ? "scoreA" : "scoreB"]:
                                            Math.min(30, (val ?? 0) + 1),
                                        })
                                      }
                                      className="rounded-lg bg-purple-700 p-1.5 text-white disabled:opacity-40"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="mx-auto w-20 rounded-lg border border-slate-200 bg-white py-1 text-center text-lg font-black text-slate-900 tabular-nums">
                                    {val ?? 0}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {canScore && (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateDraftRubber(idx, {
                                  status: "finished",
                                  scoreA: r.scoreA ?? 0,
                                  scoreB: r.scoreB ?? 0,
                                  winner:
                                    (r.scoreA ?? 0) > (r.scoreB ?? 0)
                                      ? "A"
                                      : (r.scoreB ?? 0) > (r.scoreA ?? 0)
                                      ? "B"
                                      : null,
                                })
                              }
                              disabled={
                                r.scoreA === null ||
                                r.scoreB === null ||
                                r.scoreA === r.scoreB
                              }
                              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
                            >
                              ยืนยันผลคู่นี้
                            </button>
                            {r.status === "finished" && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraftRubber(idx, {
                                    status: "pending",
                                    winner: null,
                                  })
                                }
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600"
                              >
                                ยกเลิกสถานะจบคู่
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}

                    {draftTeamSummary && (
                      <div
                        className={`rounded-2xl border p-4 text-center text-xs font-black ${
                          draftTeamSummary.done
                            ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                            : "border-purple-200 bg-purple-50 text-purple-900"
                        }`}
                      >
                        {draftTeamSummary.text}
                      </div>
                    )}

                    {modalError && (
                      <div className="space-y-2 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">
                        <p>{modalError}</p>
                        {impactPending && user?.role === "admin" && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              saveScore({
                                ...(impactPending as Record<string, unknown>),
                                force: true,
                              })
                            }
                            className="rounded-lg bg-rose-700 px-3 py-1.5 text-[11px] font-bold text-white"
                          >
                            ยืนยันแก้ไขผลย้อนหลัง (Force Update)
                          </button>
                        )}
                      </div>
                    )}

                    {canScore && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            const finalized: RubberScore[] = draftRubbers.map((r) => {
                              if (r.scoreA !== null && r.scoreB !== null && r.scoreA !== r.scoreB) {
                                return {
                                  ...r,
                                  status: "finished",
                                  winner: r.scoreA > r.scoreB ? "A" : "B",
                                };
                              }
                              return r;
                            });
                            setDraftRubbers(finalized);
                            saveScore({ rubbers: finalized, keepOpen: true });
                          }}
                          className="flex-1 rounded-xl bg-purple-700 py-3 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-60"
                        >
                          {saving ? "กำลังบันทึก..." : "บันทึกผลประเภททีม"}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleUndoScore}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs font-bold text-amber-800 hover:bg-amber-100"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          Undo
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => saveScore({ action: "reset" })}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-600 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          ล้างผล
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Top Matchup + Overall Game Score (ผลเกม A-B) */}
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-center">
                      <div className="flex flex-col items-center">
                        <div className="mb-1.5 flex items-center justify-center gap-1.5">
                          <OrgLogo
                            org={selectedMatch.teamA?.org ?? "-"}
                            logos={orgLogos}
                            size="md"
                          />
                          {selectedMatch.teamA?.org && selectedMatch.teamA.org !== "-" && (
                            <span className="rounded-lg bg-purple-50 px-2 py-0.5 text-[11px] font-black text-purple-800 ring-1 ring-purple-200">
                              {orgShorts[selectedMatch.teamA.org] || selectedMatch.teamA.org}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold leading-snug text-slate-800">
                          {slotDisplayName(selectedMatch.teamA)}
                        </p>
                      </div>

                      <div className="flex flex-col items-center px-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          ผลเกม
                        </span>
                        <div
                          className={`mt-1 rounded-2xl px-4 py-2 text-2xl font-black tabular-nums shadow-sm sm:text-3xl ${
                            draftGamesSummary?.done
                              ? "bg-emerald-600 text-white"
                              : "bg-purple-700 text-white"
                          }`}
                        >
                          {draftGamesSummary?.wA ?? selectedMatch.scoreA ?? 0} -{" "}
                          {draftGamesSummary?.wB ?? selectedMatch.scoreB ?? 0}
                        </div>
                      </div>

                      <div className="flex flex-col items-center">
                        <div className="mb-1.5 flex items-center justify-center gap-1.5">
                          <OrgLogo
                            org={selectedMatch.teamB?.org ?? "-"}
                            logos={orgLogos}
                            size="md"
                          />
                          {selectedMatch.teamB?.org && selectedMatch.teamB.org !== "-" && (
                            <span className="rounded-lg bg-purple-50 px-2 py-0.5 text-[11px] font-black text-purple-800 ring-1 ring-purple-200">
                              {orgShorts[selectedMatch.teamB.org] || selectedMatch.teamB.org}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold leading-snug text-slate-800">
                          {slotDisplayName(selectedMatch.teamB)}
                        </p>
                      </div>
                    </div>

                    {/* Per-Game Score Breakdown (เกมที่ 1, 2, 3) */}
                    <div className="space-y-2.5">
                      <p className="text-xs font-black text-slate-700">
                        คะแนนแต่ละเกม (A - B)
                      </p>
                      {(() => {
                        const visibleGames = canScore
                          ? draftGames
                          : draftGames.filter(
                              (g) => g.scoreA !== null || g.scoreB !== null
                            );
                        if (!canScore && visibleGames.length === 0) {
                          return (
                            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                              ยังไม่มีรายละเอียดคะแนนรายเกม
                            </div>
                          );
                        }
                        return visibleGames.map((g) => {
                          const idx = g.game - 1;
                          return (
                            <div
                              key={g.game}
                              className="rounded-2xl border border-slate-200 bg-white p-3.5"
                            >
                              <div className="mb-2.5 flex items-center justify-between gap-2">
                                <span className="text-xs font-black text-slate-800">
                                  เกมที่ {g.game}
                                </span>
                                {g.status === "finished" && g.winner ? (
                                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                                    {g.winner === "A"
                                      ? `${selectedMatch.teamA?.org ?? "A"} ชนะเกม ${g.game}`
                                      : `${selectedMatch.teamB?.org ?? "B"} ชนะเกม ${g.game}`}
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">
                                    ยังไม่จบเกม
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-3">
                                {(["A", "B"] as const).map((side) => {
                                  const val = side === "A" ? g.scoreA : g.scoreB;
                                  const slot =
                                    side === "A"
                                      ? selectedMatch.teamA
                                      : selectedMatch.teamB;
                                  const isWin =
                                    g.status === "finished" && g.winner === side;
                                  const isLose =
                                    g.status === "finished" &&
                                    g.winner !== null &&
                                    g.winner !== side;
                                  return (
                                    <div
                                      key={side}
                                      className={`rounded-xl border p-2.5 text-center ${
                                        isWin
                                          ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                          : isLose
                                          ? "border-rose-200 bg-rose-50/70 text-rose-700"
                                          : "border-slate-200 bg-slate-50 text-slate-700"
                                      }`}
                                    >
                                      <p className="mb-1.5 truncate text-[11px] font-bold">
                                        {slot?.org && slot.org !== "-"
                                          ? orgShorts[slot.org] || slot.org
                                          : side === "A"
                                          ? "คู่ A"
                                          : "คู่ B"}
                                      </p>
                                      {canScore ? (
                                        <div className="flex items-center justify-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateDraftGame(
                                                idx,
                                                {
                                                  [side === "A" ? "scoreA" : "scoreB"]:
                                                    Math.max(0, (val ?? 0) - 1),
                                                },
                                                true
                                              )
                                            }
                                            className="rounded-lg bg-white p-1.5 text-slate-700 ring-1 ring-slate-200"
                                          >
                                            <Minus className="h-3.5 w-3.5" />
                                          </button>
                                          <input
                                            type="number"
                                            min={0}
                                            max={30}
                                            value={val ?? ""}
                                            onChange={(e) => {
                                              const parsed =
                                                e.target.value === ""
                                                  ? null
                                                  : Math.min(
                                                      30,
                                                      Math.max(
                                                        0,
                                                        Math.floor(Number(e.target.value))
                                                      )
                                                    );
                                              updateDraftGame(idx, {
                                                [side === "A" ? "scoreA" : "scoreB"]:
                                                  parsed,
                                              });
                                            }}
                                            placeholder="0"
                                            className="w-16 rounded-lg border border-slate-200 bg-white py-1 text-center text-lg font-black text-slate-900 tabular-nums"
                                          />
                                          <button
                                            type="button"
                                            disabled={(val ?? 0) >= 30}
                                            onClick={() =>
                                              updateDraftGame(
                                                idx,
                                                {
                                                  [side === "A" ? "scoreA" : "scoreB"]:
                                                    Math.min(30, (val ?? 0) + 1),
                                                },
                                                true
                                              )
                                            }
                                            className="rounded-lg bg-purple-700 p-1.5 text-white disabled:opacity-40"
                                          >
                                            <Plus className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      ) : (
                                        <div className="mx-auto w-20 rounded-lg border border-slate-200 bg-white py-1.5 text-center text-2xl font-black text-slate-900 tabular-nums">
                                          {val ?? 0}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>

                              {canScore && (
                                <div className="mt-2.5 flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateDraftGame(
                                        idx,
                                        {
                                          status: "finished",
                                          scoreA: g.scoreA ?? 0,
                                          scoreB: g.scoreB ?? 0,
                                          winner:
                                            (g.scoreA ?? 0) > (g.scoreB ?? 0)
                                              ? "A"
                                              : (g.scoreB ?? 0) > (g.scoreA ?? 0)
                                              ? "B"
                                              : null,
                                        },
                                        true
                                      )
                                    }
                                    disabled={
                                      g.scoreA === null ||
                                      g.scoreB === null ||
                                      g.scoreA === g.scoreB
                                    }
                                    className="rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
                                  >
                                    ยืนยันจบเกม {g.game}
                                  </button>
                                  {g.status === "finished" && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateDraftGame(
                                          idx,
                                          { status: "pending", winner: null },
                                          true
                                        )
                                      }
                                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600"
                                    >
                                      ยกเลิกจบเกม
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        });
                      })()}
                    </div>

                    {draftGamesSummary && (
                      <div
                        className={`rounded-2xl border p-3.5 text-center text-xs font-black ${
                          draftGamesSummary.done
                            ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                            : "border-purple-200 bg-purple-50 text-purple-900"
                        }`}
                      >
                        {draftGamesSummary.text}
                      </div>
                    )}

                    {modalError && (
                      <div className="space-y-2 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">
                        <p>{modalError}</p>
                        {impactPending && user?.role === "admin" && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              saveScore({
                                ...(impactPending as Record<string, unknown>),
                                force: true,
                              })
                            }
                            className="rounded-lg bg-rose-700 px-3 py-1.5 text-[11px] font-bold text-white"
                          >
                            ยืนยันแก้ไขผลย้อนหลัง (Force Update)
                          </button>
                        )}
                      </div>
                    )}

                    {canScore && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            saveScore({
                              status: "live",
                              keepOpen: true,
                              games: draftGames,
                            })
                          }
                          className={`flex-1 rounded-xl border py-3 text-xs font-bold transition ${
                            selectedMatch.status === "live"
                              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                              : "border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100"
                          }`}
                        >
                          {selectedMatch.status === "live"
                            ? "● กำลังแข่งขัน (LIVE)"
                            : "บันทึกเป็นกำลังแข่งขัน (LIVE)"}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleUndoScore}
                          className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs font-bold text-amber-800 hover:bg-amber-100"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          Undo
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            const finalized: GameScore[] = draftGames.map((g) => {
                              if (
                                g.scoreA !== null &&
                                g.scoreB !== null &&
                                g.scoreA !== g.scoreB
                              ) {
                                return {
                                  ...g,
                                  status: "finished",
                                  winner: g.scoreA > g.scoreB ? "A" : "B",
                                };
                              }
                              return g;
                            });
                            setDraftGames(finalized);
                            saveScore({
                              status: "finished",
                              games: finalized,
                            });
                          }}
                          className="flex-1 rounded-xl bg-emerald-700 py-3 text-xs font-bold text-white hover:bg-emerald-800"
                        >
                          ยืนยันจบการแข่งขัน
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => saveScore({ action: "reset" })}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs font-bold text-slate-600 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
