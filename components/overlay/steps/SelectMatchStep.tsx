'use client';

import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Edit3,
  Loader2,
  Menu,
  RefreshCw,
  Search,
  Trophy,
  X,
} from 'lucide-react';
import {
  fetchOverlayMatches,
  isPodiumEligible,
  SAMPLE_MATCHES,
  type OverlayCategoryOption,
} from '@/lib/overlay/scorebadService';
import type { CategoryPodium, MatchOverlayData } from '@/lib/overlay/types';

interface SelectMatchStepProps {
  selectedMatchId?: string;
  downloadCount?: number | null;
  onOpenMenu?: () => void;
  onSelectMatch: (
    match: MatchOverlayData,
    podiums: Record<string, CategoryPodium>
  ) => void;
  onManualEntry: (podiums: Record<string, CategoryPodium>) => void;
}

const ROUND_RANK: Record<string, number> = {
  FINAL: 0,
  SF: 1,
  QF: 2,
  R16: 3,
  R32: 4,
  R64: 5,
};

function matchesToken(token: string, haystack: string): boolean {
  // For pure ASCII tokens (like "med", "eng", "sci", "li", "mc"), require a left word boundary
  // so searching "MED" matches "MED", "MED_1", "(MED)" and NOT "VETMED".
  if (/^[a-z0-9_]+$/.test(token)) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}`, 'i');
    return re.test(haystack);
  }
  return haystack.includes(token);
}

/**
 * Strict search matcher against player names and organization/faculty names (abbr + orgName),
 * combined with exact competition category filter and relevance sorting.
 */
function filterMatchesByPlayerOrOrg(
  allMatches: MatchOverlayData[],
  query: string,
  categoryFilter: string
): MatchOverlayData[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  let pool = allMatches;
  if (categoryFilter && categoryFilter !== 'ALL') {
    const cat = categoryFilter.toUpperCase();
    pool = pool.filter((m) =>
      m.categoryId
        ? m.categoryId.toUpperCase() === cat
        : (m.category ?? '').toUpperCase() === cat
    );
  }

  const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const matched = pool.filter((item) => {
    const orgText = `${item.teamA.abbr} ${item.teamB.abbr} ${
      item.teamA.orgName ?? ''
    } ${item.teamB.orgName ?? ''}`.toLowerCase();
    const playersText = [...item.teamA.players, ...item.teamB.players]
      .join(' ')
      .toLowerCase();
    const haystack = `${orgText} ${playersText}`;
    return tokens.every((t) => matchesToken(t, haystack));
  });

  const qUpper = trimmed.toUpperCase();
  return matched.sort((a, b) => {
    const aExact =
      a.teamA.abbr.toUpperCase() === qUpper ||
      a.teamB.abbr.toUpperCase() === qUpper ||
      a.teamA.abbr.toUpperCase().startsWith(`${qUpper}_`) ||
      a.teamB.abbr.toUpperCase().startsWith(`${qUpper}_`)
        ? 0
        : 1;
    const bExact =
      b.teamA.abbr.toUpperCase() === qUpper ||
      b.teamB.abbr.toUpperCase() === qUpper ||
      b.teamA.abbr.toUpperCase().startsWith(`${qUpper}_`) ||
      b.teamB.abbr.toUpperCase().startsWith(`${qUpper}_`)
        ? 0
        : 1;
    if (aExact !== bExact) return aExact - bExact;

    const aRound = ROUND_RANK[(a.round ?? '').toUpperCase()] ?? 9;
    const bRound = ROUND_RANK[(b.round ?? '').toUpperCase()] ?? 9;
    if (aRound !== bRound) return aRound - bRound;

    return 0;
  });
}

export default function SelectMatchStep({
  selectedMatchId,
  downloadCount,
  onOpenMenu,
  onSelectMatch,
  onManualEntry,
}: SelectMatchStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [category, setCategory] = useState<string>('ALL');
  const [allMatches, setAllMatches] = useState<MatchOverlayData[]>([]);
  const [categories, setCategories] = useState<OverlayCategoryOption[]>([]);
  const [podiums, setPodiums] = useState<Record<string, CategoryPodium>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);

    fetchOverlayMatches('', { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setAllMatches(res.matches);
        if (res.categories && res.categories.length > 0) {
          setCategories(res.categories);
        }
        if (res.podiums) {
          setPodiums(res.podiums);
        }
      })
      .catch(() => {
        if (active) setAllMatches(SAMPLE_MATCHES);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const handleRefresh = () => {
    setLoading(true);
    fetchOverlayMatches('', { forceRefresh: true })
      .then((res) => {
        setAllMatches(res.matches);
        if (res.categories && res.categories.length > 0) {
          setCategories(res.categories);
        }
        if (res.podiums) {
          setPodiums(res.podiums);
        }
      })
      .finally(() => setLoading(false));
  };

  const handleClearQuery = () => {
    setQuery('');
    inputRef.current?.focus();
  };

  const categoryPills = useMemo(() => {
    if (categories.length > 0) return categories;
    const seen = new Map<string, OverlayCategoryOption>();
    for (const m of allMatches) {
      const id = m.categoryId || m.category || '';
      if (id && !seen.has(id)) {
        seen.set(id, {
          id,
          shortName: id,
          name: m.categoryLabel || id,
        });
      }
    }
    return Array.from(seen.values());
  }, [categories, allMatches]);

  const trimmedQuery = query.trim();
  const trimmedDeferredQuery = deferredQuery.trim();
  const hasQuery = trimmedQuery.length > 0;
  const isStale = trimmedQuery !== trimmedDeferredQuery;

  const filteredMatches = useMemo(
    () =>
      trimmedDeferredQuery.length > 0
        ? filterMatchesByPlayerOrOrg(allMatches, trimmedDeferredQuery, category)
        : [],
    [allMatches, trimmedDeferredQuery, category]
  );

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#f4f7fc] text-slate-900 font-['Prompt',sans-serif]">
      {/* Sticky ScoreBad Light Liquid Glass Header + 3-Step Indicator */}
      <header className="shrink-0 border-b border-slate-200/80 bg-white/85 pt-safe px-3 sm:px-5 pt-2.5 pb-2.5 backdrop-blur-xl shadow-sm">
        <div className="mx-auto max-w-2xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenMenu}
              aria-label="เปิดเมนู ScoreBad"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition active:scale-95 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5 text-purple-700" strokeWidth={2.2} />
            </button>
            <span className="hidden lg:inline-block text-sm font-bold text-slate-800">
              แต่งรูปแชร์สกอร์
            </span>

            <button
              type="button"
              onClick={() => onManualEntry(podiums)}
              className="flex h-11 items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3.5 text-xs font-semibold text-purple-700 transition active:scale-95 hover:bg-purple-100"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>กรอกข้อมูลแมตช์เอง</span>
            </button>
          </div>

          {/* Compact 3-Step Progress Pill */}
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1">
            <div className="flex items-center justify-center gap-1.5 rounded-xl bg-purple-700 px-2 py-1.5 text-[11px] font-semibold text-white shadow-sm">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/25 text-[10px]">
                1
              </span>
              <span className="truncate">เลือกแมตช์</span>
            </div>
            <div className="flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-medium text-slate-500">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] text-slate-600">
                2
              </span>
              <span className="truncate">อัปโหลดรูป</span>
            </div>
            <div className="flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-medium text-slate-500">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] text-slate-600">
                3
              </span>
              <span className="truncate">แต่ง & บันทึก</span>
            </div>
          </div>
        </div>
      </header>

      {/* Unified Full-Screen White/Glass Search Card (Single Stable DOM Tree) */}
      <main className="flex flex-1 min-h-0 flex-col px-3 sm:px-5 py-3 sm:py-4 pb-safe">
        <div className="mx-auto flex w-full max-w-2xl flex-1 min-h-0 flex-col overflow-hidden rounded-[28px] border border-slate-200/90 bg-white/95 shadow-[0_14px_40px_rgba(30,22,64,0.08)] backdrop-blur-xl">
          {/* Rock-Solid Search Header: Never Unmounts or Jumps While Typing */}
          <div className="shrink-0 border-b border-slate-100/90 bg-white/95 px-4 sm:px-6 pt-4 sm:pt-5 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2c1a57] via-[#5c3b96] to-[#2e6f5e] text-white shadow-[0_8px_20px_rgba(92,59,150,0.24)]">
                <Search className="h-5 w-5" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                  ค้นหาแมตช์ของคุณ
                </h1>
                <p className="mt-0.5 text-xs text-slate-500">
                  พิมพ์ชื่อนักกีฬา หรือชื่อหน่วยงาน/คณะ เพื่อค้นหาแมตช์ที่ต้องการแชร์
                </p>
              </div>
            </div>

            {/* Single Permanently Mounted Search Input */}
            <div className="mt-3.5 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={inputRef}
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="พิมพ์ชื่อนักกีฬา หรือชื่อหน่วยงาน/คณะ..."
                  className="h-12 w-full rounded-2xl border border-slate-200/90 bg-slate-50/80 pl-10 pr-10 text-base text-slate-900 placeholder:text-slate-400 shadow-sm transition-colors focus:border-purple-600 focus:bg-white focus:ring-2 focus:ring-purple-600/15 focus:outline-none"
                />
                {hasQuery && (
                  <button
                    type="button"
                    onClick={handleClearQuery}
                    aria-label="ล้างคำค้นหา"
                    className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                aria-label="รีเฟรชรายการแมตช์"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200/90 bg-white text-slate-600 shadow-sm transition active:scale-95 hover:bg-slate-50"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-purple-700" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* Horizontal Scrollable Category Filter Pills */}
            <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              <button
                type="button"
                onClick={() => setCategory('ALL')}
                className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition active:scale-95 ${
                  category === 'ALL'
                    ? 'border-purple-700 bg-purple-700 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-purple-50 hover:text-purple-700'
                }`}
              >
                ทั้งหมด
              </button>
              {categoryPills.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition active:scale-95 ${
                      active
                        ? 'border-purple-700 bg-purple-700 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-purple-50 hover:text-purple-700'
                    }`}
                  >
                    {cat.shortName}
                    {cat.name && cat.name !== cat.shortName
                      ? ` • ${cat.name}`
                      : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Results Region */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4">
            {!hasQuery ? (
              <div className="flex h-full min-h-[160px] flex-col items-center justify-center px-4 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-50 text-purple-600/80">
                  <Search className="h-5 w-5" strokeWidth={2} />
                </div>
                <p className="text-sm font-medium text-slate-500">
                  เริ่มพิมพ์ด้านบนเพื่อค้นหาแมตช์ของคุณ
                </p>
              </div>
            ) : (
              <div>
                <div className="mb-3 flex items-center justify-between px-0.5 text-xs text-slate-500">
                  <span>ผลการค้นหาจากชื่อนักกีฬา / หน่วยงาน</span>
                  <span className="font-semibold text-purple-700">
                    พบ {filteredMatches.length} แมตช์
                  </span>
                </div>

                <div
                  className={`space-y-2.5 transition-opacity duration-150 ${
                    isStale ? 'opacity-70' : 'opacity-100'
                  }`}
                >
                  {filteredMatches.slice(0, 60).map((item, idx) => {
                    const isSelected = Boolean(
                      item.id && item.id === selectedMatchId
                    );
                    const hasPodium = isPodiumEligible(item, podiums);
                    const scoreLine = item.gameScores
                      .map((g) => `${g.a}-${g.b}`)
                      .join('  •  ');
                    const statusBadge =
                      item.status === 'live'
                        ? {
                            label: 'LIVE',
                            cls: 'bg-amber-100 text-amber-800 border-amber-200',
                          }
                        : item.status === 'finished'
                        ? {
                            label: 'จบการแข่งขัน',
                            cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                          }
                        : {
                            label: 'รอแข่งขัน',
                            cls: 'bg-blue-50 text-blue-700 border-blue-200',
                          };

                    return (
                      <button
                        key={item.id ?? `${item.matchOrder}-${idx}`}
                        type="button"
                        onClick={() => onSelectMatch(item, podiums)}
                        className={`group w-full rounded-2xl border p-3.5 text-left shadow-sm transition-all active:scale-[0.985] ${
                          isSelected
                            ? 'border-purple-600 bg-purple-50/70 ring-2 ring-purple-600/15'
                            : 'border-slate-200/80 bg-white hover:border-purple-300 hover:shadow-md'
                        }`}
                      >
                        {/* Top Meta Row */}
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            {(item.categoryLabel ||
                              item.categoryId ||
                              item.category) && (
                              <span className="truncate rounded-lg bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700">
                                {item.categoryLabel ||
                                  item.categoryId ||
                                  item.category}
                              </span>
                            )}
                            <span className="shrink-0 text-[11px] font-medium text-slate-500">
                              {[item.matchDay, item.matchOrder]
                                .filter(Boolean)
                                .join(' • ')}
                            </span>
                            {hasPodium && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                <Trophy className="h-3 w-3 text-amber-600" />
                                Podium
                              </span>
                            )}
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusBadge.cls}`}
                          >
                            {statusBadge.label}
                          </span>
                        </div>

                        {/* Score & Teams Grid */}
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                          {/* Team A */}
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-slate-900">
                              {item.teamA.abbr}
                            </div>
                            {item.teamA.orgName && (
                              <div className="truncate text-[10px] text-slate-500">
                                {item.teamA.orgName}
                              </div>
                            )}
                            <div className="mt-0.5 truncate text-[11px] text-slate-700">
                              {item.teamA.players.join(' / ')}
                            </div>
                          </div>

                          {/* Center Score */}
                          <div className="flex flex-col items-center px-1.5">
                            <div className="font-['Barlow_Condensed',sans-serif] text-2xl font-extrabold leading-none tracking-wide text-purple-700">
                              {item.teamA.setsWon} - {item.teamB.setsWon}
                            </div>
                            {scoreLine && (
                              <div className="mt-1 whitespace-nowrap font-mono text-[10px] text-slate-500">
                                {scoreLine}
                              </div>
                            )}
                          </div>

                          {/* Team B */}
                          <div className="min-w-0 text-right">
                            <div className="truncate text-sm font-bold text-slate-900">
                              {item.teamB.abbr}
                            </div>
                            {item.teamB.orgName && (
                              <div className="truncate text-[10px] text-slate-500">
                                {item.teamB.orgName}
                              </div>
                            )}
                            <div className="mt-0.5 truncate text-[11px] text-slate-700">
                              {item.teamB.players.join(' / ')}
                            </div>
                          </div>
                        </div>

                        {/* Subtle Footer Action Cue */}
                        <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[10px] text-slate-500">
                          <span className="truncate">
                            {[item.round, item.courtVenue]
                              .filter(Boolean)
                              .join(' • ') || 'แตะเพื่อเลือกแมตช์นี้'}
                          </span>
                          <span className="flex shrink-0 items-center gap-0.5 font-semibold text-purple-700 transition-transform group-hover:translate-x-0.5">
                            <span>เลือกแมตช์นี้</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </button>
                    );
                  })}

                  {filteredMatches.length === 0 && !loading && !isStale && (
                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 px-5 py-10 text-center">
                      <Trophy className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
                      <div className="text-sm font-semibold text-slate-800">
                        ไม่พบแมตช์ที่ตรงกัน
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        ไม่พบรายการที่ตรงกับ &ldquo;{trimmedQuery}&rdquo; ลองเปลี่ยนคำค้นหาหรือกรอกข้อมูลเอง
                      </p>
                      <button
                        type="button"
                        onClick={() => onManualEntry(podiums)}
                        className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-purple-700 px-5 text-xs font-semibold text-white shadow-sm transition active:scale-95 hover:bg-purple-600"
                      >
                        <Edit3 className="h-4 w-4" />
                        <span>กรอกข้อมูลแมตช์เอง</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          {typeof downloadCount === 'number' && (
            <div className="shrink-0 border-t border-slate-100/80 bg-white/80 px-5 py-2 text-right text-[11px] text-slate-400">
              สร้างภาพแล้ว {downloadCount.toLocaleString('en-US')} ภาพ
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
