"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, Medal, Search, X } from "lucide-react";
import type { BracketSlot, CategoryId, HydratedMatch } from "@/lib/types";

export function OrgLogo({
  org,
  logos,
  size = "sm",
}: {
  org: string;
  logos: Record<string, string>;
  size?: "xs" | "sm" | "md";
}) {
  const [failed, setFailed] = useState(false);
  const src = org && org !== "-" ? logos[org] ?? logos[org.toUpperCase()] : undefined;

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const boxCls =
    size === "xs"
      ? "h-6 w-6 rounded-md text-[8px]"
      : size === "md"
      ? "h-10 w-10 rounded-xl text-[10px]"
      : "h-7 w-7 rounded-lg text-[9px]";

  if (!org || org === "-") {
    return (
      <div
        className={`${boxCls} grid shrink-0 place-items-center bg-slate-100 font-bold text-slate-400`}
      >
        -
      </div>
    );
  }

  if (src && !failed) {
    return (
      <div
        className={`${boxCls} flex shrink-0 items-center justify-center overflow-hidden bg-white p-0.5 ring-1 ring-slate-200`}
      >
        <img
          src={src}
          alt={org}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-contain"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={`${boxCls} grid shrink-0 place-items-center bg-purple-50 px-0.5 font-black text-purple-900 ring-1 ring-purple-100`}
    >
      {org.slice(0, 4)}
    </div>
  );
}

const THAI_SHORT_MONTHS = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

export function formatThaiDate(dateStr?: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("/");
  if (parts.length !== 3) return dateStr;
  const d = Number(parts[0]);
  const m = Number(parts[1]);
  const y = parts[2];
  if (!d || !m || m < 1 || m > 12) return dateStr;
  return `${d} ${THAI_SHORT_MONTHS[m - 1]} ${y}`;
}

export function formatThaiDateShort(dateStr?: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("/");
  if (parts.length !== 3) return dateStr;
  const d = Number(parts[0]);
  const m = Number(parts[1]);
  const y = parts[2].slice(-2);
  if (!d || !m || m < 1 || m > 12) return dateStr;
  return `${d} ${THAI_SHORT_MONTHS[m - 1]} ${y}`;
}

function slotDisplayName(slot: BracketSlot | null): string {
  if (!slot) return "รอผู้ชนะ";
  if (slot.isBye) return "Bye";
  return slot.seed ? `${slot.name} (${slot.seed})` : slot.name;
}

const CARD_W = 240;
const CONN_W = 32;
const TEAM_CARD_H = 108;
const PAIR_CARD_H = 82;
const BASE_GAP = 8;

function BracketTree({
  matches,
  allMatches,
  isTeam,
  logos,
  onSelectMatch,
  onChangeCategory,
}: {
  matches: HydratedMatch[];
  allMatches?: HydratedMatch[];
  isTeam: boolean;
  logos: Record<string, string>;
  onSelectMatch: (m: HydratedMatch) => void;
  onChangeCategory?: (cat: CategoryId) => void;
}) {
  const [startRoundIdx, setStartRoundIdx] = useState<number>(0);
  const [compactStack, setCompactStack] = useState<boolean>(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const matchCardRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const switchingFromSearchRef = useRef(false);
  const [activeRoundIdx, setActiveRoundIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCursor, setSearchCursor] = useState(0);
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null);

  const currentCategory = matches[0]?.category;

  // Reset round filter when switching category manually (preserve search when jumping via search)
  const firstMatchId = matches[0]?.id ?? "";
  useEffect(() => {
    setStartRoundIdx(0);
    setActiveRoundIdx(0);
    if (switchingFromSearchRef.current) {
      switchingFromSearchRef.current = false;
    } else {
      setSearchQuery("");
      setSearchCursor(0);
      setPendingScrollId(null);
      if (scrollRef.current) scrollRef.current.scrollTo({ left: 0 });
    }
  }, [firstMatchId]);

  // Remember user's compactStack preference in localStorage (never override on mobile resize!)
  useEffect(() => {
    try {
      const saved = localStorage.getItem("cmu_bracket_compact");
      if (saved === "1") setCompactStack(true);
      else if (saved === "0") setCompactStack(false);
    } catch {
      // ignore storage restrictions
    }
  }, []);

  function toggleCompactStack() {
    setCompactStack((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("cmu_bracket_compact", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  function handleBracketScroll() {
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    // Let native iOS/desktop momentum scroll finish smoothly with zero mid-swipe reflows
    scrollTimerRef.current = setTimeout(() => {
      const el = scrollRef.current;
      if (!el) return;
      const step = CARD_W + CONN_W;
      const maxIdx = Math.max(0, visibleRounds.length - 1);
      const nextIdx = Math.min(maxIdx, Math.max(0, Math.round(el.scrollLeft / step)));
      setActiveRoundIdx((prev) => (prev === nextIdx ? prev : nextIdx));
    }, 110);
  }

  function jumpToRound(idx: number) {
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    const el = scrollRef.current;
    if (!el) return;
    const step = CARD_W + CONN_W;
    el.scrollTo({ left: idx * step, behavior: "smooth" });
    setActiveRoundIdx(idx);
  }

  const rounds = useMemo(() => {
    const map = new Map<number, { label: string; items: HydratedMatch[] }>();
    for (const m of matches) {
      const existing = map.get(m.roundIndex);
      if (existing) existing.items.push(m);
      else map.set(m.roundIndex, { label: m.round, items: [m] });
    }
    return [...map.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, val]) => ({
        label: val.label,
        items: [...val.items].sort((a, b) => a.matchNumber - b.matchNumber),
      }));
  }, [matches]);

  // Slice rounds starting from startRoundIdx so later rounds auto-compact vertically to fit ONE screen!
  const visibleRounds = useMemo(() => {
    return rounds.slice(Math.min(startRoundIdx, Math.max(0, rounds.length - 1)));
  }, [rounds, startRoundIdx]);

  const cardH = isTeam ? TEAM_CARD_H : PAIR_CARD_H;
  const unitH = cardH + BASE_GAP;
  const focusCol = Math.min(activeRoundIdx, Math.max(0, visibleRounds.length - 1));
  const activeColCount = visibleRounds[focusCol]?.items.length ?? 1;
  const totalH = Math.max(activeColCount * unitH, 180);
  const svgH = totalH;
  const championSlot = rounds[rounds.length - 1]?.items[0]?.winnerSlot ?? null;

  // Dynamic Tree Auto-Compact:
  // - Columns scrolled off-screen to the left (r < focusCol) fade out cleanly and reappear when scrolled back.
  // - The leftmost visible column (r === focusCol) packs tightly at unitH (cardH + 8px).
  // - Subsequent columns (r > focusCol) center cleanly between their 2 feeder matches with elbow connectors!
  const centerYs = useMemo(() => {
    const res: number[][] = [];
    for (let r = 0; r < visibleRounds.length; r++) {
      const count = visibleRounds[r].items.length;
      if (compactStack || r <= focusCol) {
        res.push(Array.from({ length: count }, (_, i) => i * unitH + cardH / 2));
      } else {
        const prev = res[r - 1];
        res.push(
          Array.from({ length: count }, (_, i) => {
            const top = prev[i * 2] ?? i * unitH + cardH / 2;
            const bot = prev[i * 2 + 1] ?? top;
            return (top + bot) / 2;
          })
        );
      }
    }
    return res;
  }, [visibleRounds, unitH, cardH, compactStack, focusCol]);

  const showChampion = true;

  // Search matches across ALL categories by Match ID, #Match No, player name, or org code
  const matchedMatches = useMemo(() => {
    const raw = searchQuery.trim().toLowerCase();
    if (!raw) return [];
    const pool = allMatches && allMatches.length > 0 ? allMatches : matches;
    const exactNumMatch = raw.match(/^#?(\d+)$/);
    const exactNum = exactNumMatch ? Number(exactNumMatch[1]) : null;
    const isHashExact = raw.startsWith("#") && exactNum !== null;

    const exact: HydratedMatch[] = [];
    const partial: HydratedMatch[] = [];

    for (const m of pool) {
      if (m.id.toLowerCase() === raw) {
        exact.push(m);
        continue;
      }
      if (exactNum !== null && m.matchNumber === exactNum) {
        exact.push(m);
        continue;
      }
      if (isHashExact) continue;
      const hay = [
        m.id,
        m.category,
        `#${m.matchNumber}`,
        m.teamA?.name ?? "",
        m.teamA?.org ?? "",
        m.teamB?.name ?? "",
        m.teamB?.org ?? "",
        m.schedule?.date ?? "",
        m.schedule?.code ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (hay.includes(raw)) {
        partial.push(m);
      }
    }

    // Prioritize current category matches first, then other categories
    const sortMatches = (arr: HydratedMatch[]) =>
      arr.sort((a, b) => {
        const aCur = a.category === currentCategory ? 0 : 1;
        const bCur = b.category === currentCategory ? 0 : 1;
        if (aCur !== bCur) return aCur - bCur;
        if (a.category !== b.category) return a.category.localeCompare(b.category);
        return a.matchNumber - b.matchNumber;
      });

    return [...sortMatches(exact), ...sortMatches(partial)];
  }, [allMatches, matches, searchQuery, currentCategory]);

  const matchedIdSet = useMemo(
    () => new Set(matchedMatches.map((m) => m.id)),
    [matchedMatches]
  );

  const activeSearchMatch =
    matchedMatches.length > 0
      ? matchedMatches[searchCursor % matchedMatches.length]
      : null;

  const focusMatchCard = useCallback(
    (target: HydratedMatch) => {
      if (target.category !== currentCategory && onChangeCategory) {
        switchingFromSearchRef.current = true;
        setPendingScrollId(target.id);
        onChangeCategory(target.category);
        return;
      }
      const targetRoundPos = rounds.findIndex((r) =>
        r.items.some((item) => item.id === target.id)
      );
      let needsLayoutReset = false;
      if (targetRoundPos >= 0 && startRoundIdx > targetRoundPos) {
        setStartRoundIdx(targetRoundPos);
        needsLayoutReset = true;
      }
      if (needsLayoutReset) {
        setPendingScrollId(target.id);
        return;
      }
      const el = matchCardRefs.current[target.id];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
      } else {
        setPendingScrollId(target.id);
      }
    },
    [rounds, startRoundIdx, currentCategory, onChangeCategory]
  );

  // Reset cursor when search query changes without stealing vertical scroll while typing on mobile
  useEffect(() => {
    setSearchCursor(0);
  }, [searchQuery]);

  // Complete pending scroll after category/filters switch and target card mounts
  useEffect(() => {
    if (!pendingScrollId) return;
    const raf = requestAnimationFrame(() => {
      const el = matchCardRefs.current[pendingScrollId];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
        setPendingScrollId(null);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [pendingScrollId, visibleRounds]);

  function stepSearchResult(delta: number) {
    if (matchedMatches.length === 0) return;
    searchInputRef.current?.blur();
    const nextIdx =
      (searchCursor + delta + matchedMatches.length) % matchedMatches.length;
    setSearchCursor(nextIdx);
    focusMatchCard(matchedMatches[nextIdx]);
  }

  function jumpToCurrentSearchResult() {
    if (matchedMatches.length === 0) return;
    searchInputRef.current?.blur();
    const idx = searchCursor % matchedMatches.length;
    focusMatchCard(matchedMatches[idx]);
  }

  return (
    <div className="space-y-3">
      {/* Round Zoom / Compact View Bar */}
      <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-2 md:flex-row md:flex-wrap md:items-center md:justify-between md:p-2.5">
        {/* Desktop-only start-round selector (mobile uses the single horizontal round strip below) */}
        <div className="hidden flex-wrap items-center gap-1.5 md:flex">
          <span className="px-1 text-xs font-bold text-slate-500">เริ่มจากรอบ:</span>
          {rounds.slice(0, Math.max(1, rounds.length)).map((r, idx) => {
            if (r.items.length === 1 && rounds.length > 2) return null;
            const active = startRoundIdx === idx;
            return (
              <button
                key={r.label}
                type="button"
                onClick={() => {
                  setStartRoundIdx(idx);
                  setActiveRoundIdx(0);
                  if (scrollRef.current) scrollRef.current.scrollTo({ left: 0, behavior: "smooth" });
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  active
                    ? "bg-purple-700 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-purple-50 hover:text-purple-800"
                }`}
              >
                {r.label}
              </button>
            );
          })}
          {startRoundIdx > 0 && (
            <button
              type="button"
              onClick={() => {
                setStartRoundIdx(0);
                setActiveRoundIdx(0);
                if (scrollRef.current) scrollRef.current.scrollTo({ left: 0, behavior: "smooth" });
              }}
              className="rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-bold text-purple-800 hover:bg-purple-100"
            >
              ดูสายเต็มตั้งแต่รอบแรก
            </button>
          )}
        </div>

        <div className="flex w-full flex-col gap-1.5 md:w-auto md:flex-row md:flex-wrap md:items-center">
          <div className="flex w-full items-center gap-1.5 md:w-auto">
            {/* Quick Search #Match No, Player Name, or Org (16px on mobile prevents iOS Safari auto-zoom!) */}
            <div className="relative flex min-w-0 flex-1 items-center md:flex-none">
              <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-400 md:h-3.5 md:w-3.5" />
              <input
                ref={searchInputRef}
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (e.shiftKey) stepSearchResult(-1);
                    else jumpToCurrentSearchResult();
                  } else if (e.key === "Escape") {
                    setSearchQuery("");
                    searchInputRef.current?.blur();
                  }
                }}
                placeholder="ค้นหาทุกประเภท (Match, ชื่อ, คณะ)..."
                aria-label="ค้นหาทุกประเภท เช่น MD#20, ชื่อนักกีฬา หรือหน่วยงาน"
                className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-8 text-[16px] font-medium text-slate-800 outline-none transition placeholder:text-xs placeholder:text-slate-400 focus:border-purple-500 focus:ring-2 focus:ring-purple-100 md:h-7 md:w-64 md:rounded-lg md:text-xs md:focus:w-72"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="ล้างคำค้นหา"
                  className="absolute right-2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4 md:h-3.5 md:w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={toggleCompactStack}
              className={`shrink-0 rounded-xl px-2.5 py-2 text-[11px] font-bold transition md:rounded-lg md:py-1 md:text-xs ${
                compactStack
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-emerald-50"
              }`}
            >
              {compactStack ? "เรียงชิด ✓" : "เรียงชิด"}
            </button>
          </div>

          {searchQuery.trim() && (
            <div className="flex items-center justify-between gap-1.5 rounded-xl border border-purple-200 bg-purple-50/70 px-2.5 py-1.5 text-xs font-bold md:rounded-lg md:border-slate-200 md:bg-white md:px-1.5 md:py-0.5 md:text-[11px]">
              {matchedMatches.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={jumpToCurrentSearchResult}
                    className="flex min-w-0 items-center gap-1.5 truncate text-left"
                  >
                    {activeSearchMatch && (
                      <span className="shrink-0 rounded bg-purple-700 px-1.5 py-0.5 text-[10px] font-black text-white">
                        {activeSearchMatch.id}
                      </span>
                    )}
                    <span className="text-purple-800 tabular-nums">
                      พบ {(searchCursor % matchedMatches.length) + 1}/{matchedMatches.length}
                    </span>
                    <span className="truncate text-[10px] font-semibold text-purple-600 md:hidden">
                      · แตะเพื่อไปที่แมตช์
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => stepSearchResult(-1)}
                      aria-label="แมตช์ก่อนหน้า"
                      className="rounded-lg bg-white p-1 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 md:p-0.5 md:ring-0"
                    >
                      <ChevronUp className="h-4 w-4 md:h-3.5 md:w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepSearchResult(1)}
                      aria-label="แมตช์ถัดไป"
                      className="rounded-lg bg-white p-1 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 md:p-0.5 md:ring-0"
                    >
                      <ChevronDown className="h-4 w-4 md:h-3.5 md:w-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <span className="px-1 text-rose-600">ไม่พบแมตช์ที่ตรงกับคำค้นหา</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Round Jump Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:hidden">
        {visibleRounds.map((r, idx) => (
          <button
            key={r.label}
            type="button"
            onClick={() => jumpToRound(idx)}
            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-all duration-300 ${
              activeRoundIdx === idx
                ? "scale-105 bg-purple-700 text-white shadow-sm"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            {r.label}
          </button>
        ))}
        {showChampion && (
          <button
            type="button"
            onClick={() => jumpToRound(visibleRounds.length)}
            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-all duration-300 ${
              activeRoundIdx >= visibleRounds.length
                ? "scale-105 bg-emerald-700 text-white shadow-sm"
                : "bg-emerald-50 text-emerald-700"
            }`}
          >
            แชมป์
          </button>
        )}
      </div>

      <div
        ref={scrollRef}
        onScroll={handleBracketScroll}
        className="overflow-x-auto overscroll-x-contain pb-4"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        <div className="inline-flex flex-col">
          {/* Round Headers */}
          <div className="mb-3 flex items-center">
            {visibleRounds.map((r, rIdx) => (
              <div
                key={r.label}
                className={`flex items-center transition-opacity duration-300 ease-out ${
                  rIdx < focusCol ? "opacity-0" : "opacity-100"
                }`}
              >
                <div
                  style={{ width: CARD_W }}
                  className="rounded-xl bg-slate-100 px-3 py-2 text-center text-xs font-black text-slate-700"
                >
                  {r.label}
                  <span className="ml-1 font-semibold text-slate-400">
                    ({r.items.length})
                  </span>
                </div>
                {(rIdx < visibleRounds.length - 1 || showChampion) && (
                  <div style={{ width: CONN_W }} />
                )}
              </div>
            ))}
            {showChampion && (
              <div
                style={{ width: 176 }}
                className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-xs font-black text-emerald-800 ring-1 ring-emerald-200"
              >
                แชมป์
              </div>
            )}
          </div>

          {/* Bracket Grid + SVG Connectors */}
          <div
            className="flex items-stretch overflow-y-hidden transition-[height] duration-300 ease-out"
            style={{ height: totalH }}
          >
            {visibleRounds.map((r, rIdx) => {
              const nextR = visibleRounds[rIdx + 1];
              const colCenters = centerYs[rIdx];
              const nextCenters = centerYs[rIdx + 1];
              const isPassedRound = rIdx < focusCol;

              return (
                <div
                  key={r.label}
                  className={`flex items-stretch transition-opacity duration-300 ease-out ${
                    isPassedRound ? "pointer-events-none opacity-0" : "opacity-100"
                  }`}
                >
                  {/* Match Column */}
                  <div
                    className="relative shrink-0 origin-top"
                    style={{
                      width: CARD_W,
                      height: totalH,
                    }}
                  >
                    {r.items.map((m, i) => {
                      const top = colCenters[i] - cardH / 2;
                      const isBye = m.status === "bye";
                      const finished = m.status === "finished";
                      const winA = m.winner === "A";
                      const winB = m.winner === "B";

                      const rowClass = (
                        isWin: boolean,
                        isLose: boolean,
                        slot: BracketSlot | null
                      ) => {
                        if (slot?.isBye)
                          return "bg-slate-50 text-slate-400 italic";
                        if (finished && isWin)
                          return "bg-emerald-50 text-emerald-950 font-black";
                        if (finished && isLose)
                          return "bg-rose-50 text-rose-900/80";
                        if (isBye && isWin)
                          return "bg-blue-50/70 text-blue-950 font-bold";
                        return "bg-white text-slate-800";
                      };

                      const isActiveHit = activeSearchMatch?.id === m.id;
                      const isSearchHit = matchedIdSet.has(m.id);

                      return (
                        <button
                          key={m.id}
                          ref={(el) => {
                            matchCardRefs.current[m.id] = el;
                          }}
                          type="button"
                          onClick={() => onSelectMatch(m)}
                          style={{
                            top: 0,
                            transform: `translate3d(0, ${top}px, 0)`,
                            height: cardH,
                            width: CARD_W,
                          }}
                          className={`group absolute left-0 flex scroll-mt-44 flex-col justify-between overflow-hidden rounded-xl border text-left shadow-sm transition-[transform,opacity,border-color,box-shadow] duration-300 ease-out will-change-transform hover:z-10 hover:border-purple-500 hover:shadow-md ${
                            isActiveHit
                              ? "z-20 border-amber-500 bg-amber-50/40 ring-2 ring-amber-400 shadow-lg shadow-amber-200/70"
                              : isSearchHit
                              ? "z-10 border-purple-400 bg-white ring-2 ring-purple-300/70"
                              : m.status === "live"
                              ? "border-emerald-400 ring-1 ring-emerald-200"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          {/* Top Meta Bar */}
                          <div className="flex items-center justify-between gap-1 border-b border-slate-100 bg-slate-50/90 px-2 py-1 text-[10px] font-bold">
                            <span className="truncate text-slate-500">
                              #{m.matchNumber}
                              {m.schedule
                                ? ` · ${formatThaiDateShort(m.schedule.date)} ${m.schedule.time}`
                                : ""}
                            </span>
                            {m.status === "live" && (
                              <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] text-emerald-800">
                                LIVE
                              </span>
                            )}
                            {finished && (
                              <span className="shrink-0 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] text-white">
                                จบ
                              </span>
                            )}
                            {isBye && (
                              <span className="shrink-0 rounded-full bg-blue-100 px-1.5 py-0.5 text-[9px] text-blue-700">
                                บาย
                              </span>
                            )}
                          </div>

                          {/* Team A & Team B */}
                          <div className="flex flex-1 flex-col divide-y divide-slate-100">
                            <div
                              className={`flex flex-1 items-center gap-1.5 px-2 ${rowClass(
                                winA,
                                winB,
                                m.teamA
                              )}`}
                            >
                              <OrgLogo
                                org={m.teamA?.org ?? "-"}
                                logos={logos}
                                size="xs"
                              />
                              <span className="min-w-0 flex-1 truncate text-[11px] font-bold leading-tight">
                                {slotDisplayName(m.teamA)}
                              </span>
                              {!isBye && m.scoreA !== null && (
                                <span
                                  className={`min-w-[18px] rounded px-1 py-0.5 text-center text-[11px] font-black tabular-nums ${
                                    finished && winA
                                      ? "bg-emerald-600 text-white"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {m.scoreA}
                                </span>
                              )}
                              {((finished || isBye) && winA) && (
                                <Check className="h-3 w-3 shrink-0 text-emerald-600" />
                              )}
                              {finished && winB && (
                                <X className="h-3 w-3 shrink-0 text-rose-500" />
                              )}
                            </div>

                            <div
                              className={`flex flex-1 items-center gap-1.5 px-2 ${rowClass(
                                winB,
                                winA,
                                m.teamB
                              )}`}
                            >
                              <OrgLogo
                                org={m.teamB?.org ?? "-"}
                                logos={logos}
                                size="xs"
                              />
                              <span className="min-w-0 flex-1 truncate text-[11px] font-bold leading-tight">
                                {slotDisplayName(m.teamB)}
                              </span>
                              {!isBye && m.scoreB !== null && (
                                <span
                                  className={`min-w-[18px] rounded px-1 py-0.5 text-center text-[11px] font-black tabular-nums ${
                                    finished && winB
                                      ? "bg-emerald-600 text-white"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {m.scoreB}
                                </span>
                              )}
                              {((finished || isBye) && winB) && (
                                <Check className="h-3 w-3 shrink-0 text-emerald-600" />
                              )}
                              {finished && winA && (
                                <X className="h-3 w-3 shrink-0 text-rose-500" />
                              )}
                            </div>
                          </div>

                          {/* Team 3-rubber mini bar */}
                          {isTeam && !isBye && m.rubbers && (
                            <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/70 text-center text-[9px]">
                              {m.rubbers.map((rb) => (
                                <div key={rb.type} className="px-1 py-0.5 leading-tight">
                                  <span className="text-slate-400">{rb.type}</span>{" "}
                                  <strong
                                    className={`tabular-nums ${
                                      rb.status === "finished"
                                        ? "text-emerald-700"
                                        : "text-slate-400"
                                    }`}
                                  >
                                    {rb.scoreA !== null || rb.scoreB !== null
                                      ? `${rb.scoreA ?? 0}-${rb.scoreB ?? 0}`
                                      : "-"}
                                  </strong>
                                </div>
                              ))}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* SVG Connector Column */}
                  {nextR && (
                    <svg
                      width={CONN_W}
                      height={svgH}
                      className="shrink-0 overflow-hidden"
                      aria-hidden="true"
                    >
                      {nextR.items.map((_, j) => {
                        const yTop = colCenters[j * 2];
                        const yBot = colCenters[j * 2 + 1];
                        const yMid = nextCenters[j];
                        if (yTop === undefined || yMid === undefined) return null;

                        const mTop = r.items[j * 2];
                        const mBot = r.items[j * 2 + 1];
                        const doneTop =
                          mTop?.status === "finished" || mTop?.status === "bye";
                        const doneBot =
                          mBot?.status === "finished" || mBot?.status === "bye";
                        const midX = CONN_W / 2;

                        if (compactStack) {
                          return (
                            <g key={j}>
                              <path
                                d={`M 0 ${yTop} C ${midX} ${yTop}, ${midX} ${yMid}, ${CONN_W - 2} ${yMid}`}
                                fill="none"
                                stroke={doneTop ? "#16a34a" : "#cbd5e1"}
                                strokeWidth={doneTop ? 2 : 1.3}
                                strokeOpacity={doneTop ? 0.9 : 0.6}
                              />
                              {yBot !== undefined && (
                                <path
                                  d={`M 0 ${yBot} C ${midX} ${yBot}, ${midX} ${yMid}, ${CONN_W - 2} ${yMid}`}
                                  fill="none"
                                  stroke={doneBot ? "#16a34a" : "#cbd5e1"}
                                  strokeWidth={doneBot ? 2 : 1.3}
                                  strokeOpacity={doneBot ? 0.9 : 0.6}
                                />
                              )}
                            </g>
                          );
                        }

                        return (
                          <g key={j}>
                            {/* Top child elbow */}
                            <path
                              d={`M 0 ${yTop} H ${midX} V ${yMid}`}
                              fill="none"
                              stroke={doneTop ? "#16a34a" : "#cbd5e1"}
                              strokeWidth={doneTop ? 2.2 : 1.6}
                              strokeLinejoin="round"
                            />
                            {/* Bottom child elbow */}
                            {yBot !== undefined && (
                              <path
                                d={`M 0 ${yBot} H ${midX} V ${yMid}`}
                                fill="none"
                                stroke={doneBot ? "#16a34a" : "#cbd5e1"}
                                strokeWidth={doneBot ? 2.2 : 1.6}
                                strokeLinejoin="round"
                              />
                            )}
                            {/* Trunk to next round with arrow */}
                            <path
                              d={`M ${midX} ${yMid} H ${CONN_W - 2}`}
                              fill="none"
                              stroke={doneTop || doneBot ? "#16a34a" : "#cbd5e1"}
                              strokeWidth={doneTop || doneBot ? 2.2 : 1.6}
                            />
                            <path
                              d={`M ${CONN_W - 6} ${yMid - 4} L ${CONN_W - 1} ${yMid} L ${CONN_W - 6} ${yMid + 4}`}
                              fill="none"
                              stroke={doneTop || doneBot ? "#16a34a" : "#cbd5e1"}
                              strokeWidth={doneTop || doneBot ? 2 : 1.5}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </g>
                        );
                      })}
                    </svg>
                  )}

                  {/* Final -> Champion connector */}
                  {!nextR && showChampion && (
                    <svg
                      width={CONN_W}
                      height={totalH}
                      className="shrink-0 overflow-visible"
                      aria-hidden="true"
                    >
                      <path
                        d={`M 0 ${colCenters[0]} H ${CONN_W - 2}`}
                        fill="none"
                        stroke={championSlot ? "#16a34a" : "#cbd5e1"}
                        strokeWidth={championSlot ? 2.5 : 1.6}
                      />
                      <path
                        d={`M ${CONN_W - 6} ${colCenters[0] - 4} L ${CONN_W - 1} ${colCenters[0]} L ${CONN_W - 6} ${colCenters[0] + 4}`}
                        fill="none"
                        stroke={championSlot ? "#16a34a" : "#cbd5e1"}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </div>
              );
            })}

            {/* Champion Box */}
            {showChampion && (
              <div
                className="relative shrink-0 snap-center origin-top transition-all duration-300 ease-out"
                style={{
                  width: 176,
                  height: totalH,
                }}
              >
                <div
                  style={{
                    top:
                      (centerYs[centerYs.length - 1]?.[0] ?? totalH / 2) - 62,
                    height: 124,
                    width: 176,
                  }}
                  className="absolute left-0 flex flex-col items-center justify-center rounded-2xl border-2 border-emerald-400 bg-gradient-to-br from-[#142d55] to-[#1e4680] p-3 text-center text-white shadow-lg"
                >
                  <Medal className="mb-1.5 h-8 w-8 text-amber-400" />
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    CHAMPION
                  </p>
                  {championSlot ? (
                    <>
                      <p className="mt-1 line-clamp-2 text-xs font-black">
                        {championSlot.name}
                      </p>
                      <p className="text-[10px] text-blue-200">{championSlot.org}</p>
                    </>
                  ) : (
                    <p className="mt-1 text-xs font-bold text-blue-100/80">
                      รอผลรอบชิง
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default memo(BracketTree);
