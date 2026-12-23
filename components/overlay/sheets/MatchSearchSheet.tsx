'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  Loader2,
  Medal,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  fetchOverlayMatches,
  SAMPLE_MATCHES,
} from '@/lib/overlay/scorebadService';
import type {
  BadmintonCategory,
  FieldVisibility,
  MatchOverlayData,
  MedalType,
} from '@/lib/overlay/types';

interface MatchSearchSheetProps {
  match: MatchOverlayData;
  visibility: FieldVisibility;
  onApplyMatch: (selected: MatchOverlayData) => void;
  onChangeMatch: (patch: Partial<MatchOverlayData>) => void;
  onChangeVisibility: (patch: Partial<FieldVisibility>) => void;
}

const MEDALS: Array<{ id: MedalType; label: string; color: string }> = [
  { id: 'none', label: 'ไม่มี', color: 'text-slate-600' },
  { id: 'gold', label: 'ทอง', color: 'text-amber-600' },
  { id: 'silver', label: 'เงิน', color: 'text-slate-500' },
  { id: 'bronze', label: 'ทองแดง', color: 'text-orange-600' },
];

const CATEGORIES: Array<{ id: BadmintonCategory; label: string }> = [
  { id: '', label: '-' },
  { id: 'MS', label: 'MS' },
  { id: 'WS', label: 'WS' },
  { id: 'MD', label: 'MD' },
  { id: 'WD', label: 'WD' },
  { id: 'XD', label: 'XD' },
];

export default function MatchSearchSheet({
  match,
  visibility,
  onApplyMatch,
  onChangeMatch,
  onChangeVisibility,
}: MatchSearchSheetProps) {
  const [subTab, setSubTab] = useState<'search' | 'edit'>('search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MatchOverlayData[]>(SAMPLE_MATCHES);
  const [source, setSource] = useState<'api' | 'fallback'>('api');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);

    const timer = window.setTimeout(() => {
      fetchOverlayMatches(query, { signal: controller.signal })
        .then((res) => {
          if (!active) return;
          setResults(res.matches);
          setSource(res.source);
        })
        .catch(() => {
          // Aborted or handled by fallback
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleRefresh = () => {
    setLoading(true);
    fetchOverlayMatches(query, { forceRefresh: true })
      .then((res) => {
        setResults(res.matches);
        setSource(res.source);
      })
      .finally(() => setLoading(false));
  };

  const handleSelectMedal = (medal: MedalType) => {
    onChangeMatch({ medal });
    if (medal !== 'none') {
      onChangeVisibility({ showMedal: true });
    } else {
      onChangeVisibility({ showMedal: false });
    }
  };

  const updateGameScore = (idx: number, side: 'a' | 'b', val: number) => {
    const next = match.gameScores.map((g, i) =>
      i === idx ? { ...g, [side]: Math.max(0, Math.min(30, val)) } : g
    );
    onChangeMatch({ gameScores: next });
  };

  const addGameScore = () => {
    if (match.gameScores.length >= 5) return;
    onChangeMatch({
      gameScores: [...match.gameScores, { a: 21, b: 18 }],
    });
  };

  const removeGameScore = (idx: number) => {
    if (match.gameScores.length <= 1) return;
    onChangeMatch({
      gameScores: match.gameScores.filter((_, i) => i !== idx),
    });
  };

  const updatePlayers = (side: 'teamA' | 'teamB', raw: string) => {
    const players = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s, idx, arr) => s.length > 0 || (idx === 0 && arr.length === 1));
    onChangeMatch({
      [side]: {
        ...match[side],
        players: players.length > 0 ? players : [''],
      },
    });
  };

  return (
    <div className="space-y-2.5 pb-1 font-['Prompt',sans-serif]">
      {/* Compact Mode Switch: ScoreBad Search vs Quick Edit */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200/80 bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setSubTab('search')}
          className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all ${
            subTab === 'search'
              ? 'bg-purple-700 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          <span>ค้นหา ScoreBad</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('edit')}
          className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all ${
            subTab === 'edit'
              ? 'bg-purple-700 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Edit3 className="h-3.5 w-3.5" />
          <span>แก้ไขสกอร์ / เหรียญ</span>
        </button>
      </div>

      {subTab === 'search' ? (
        <div className="space-y-2">
          {/* Search Input */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อนักกีฬา, คณะ (DENT), วัน, #36..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-purple-600 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              aria-label="รีเฟรชข้อมูลแมตช์"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition active:scale-95 hover:bg-slate-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin text-purple-700" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between px-0.5 text-[10px] text-slate-500">
            <span>
              {source === 'api'
                ? 'เชื่อมต่อข้อมูล ScoreBad แล้ว'
                : 'โหมดออฟไลน์ (แสดงแมตช์ตัวอย่าง)'}
            </span>
            <span>{results.length} แมตช์</span>
          </div>

          {/* Tap-to-Apply Match List */}
          <div className="space-y-1.5">
            {results.slice(0, 25).map((item, idx) => {
              const isSelected = Boolean(item.id && item.id === match.id);
              const scoreText = item.gameScores
                .map((g) => `${g.a}-${g.b}`)
                .join('  ');
              return (
                <button
                  key={item.id ?? `${item.matchOrder}-${idx}`}
                  type="button"
                  onClick={() => onApplyMatch(item)}
                  className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition active:scale-[0.99] ${
                    isSelected
                      ? 'border-purple-600 bg-purple-50'
                      : 'border-slate-200/80 bg-white hover:border-purple-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                      <span className="font-semibold text-slate-700">
                        {item.matchDay} • {item.matchOrder}
                      </span>
                      {(item.categoryLabel || item.category) && (
                        <span className="rounded bg-purple-50 px-1.5 py-0.5 text-[9px] font-bold text-purple-700">
                          {item.categoryLabel || item.category}
                        </span>
                      )}
                      {item.status === 'live' && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                          LIVE
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-1.5">
                      <span className="text-xs font-bold text-slate-900">
                        {item.teamA.abbr}
                      </span>
                      <span className="font-['Barlow_Condensed',sans-serif] text-base font-bold text-purple-700">
                        {item.teamA.setsWon} - {item.teamB.setsWon}
                      </span>
                      <span className="text-xs font-bold text-slate-900">
                        {item.teamB.abbr}
                      </span>
                      {scoreText && (
                        <span className="truncate text-[10px] text-slate-500">
                          ({scoreText})
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[10px] text-slate-500">
                      {item.teamA.players.join(' / ')} vs{' '}
                      {item.teamB.players.join(' / ')}
                    </div>
                  </div>
                  {isSelected && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-700 text-white">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                  )}
                </button>
              );
            })}

            {results.length === 0 && !loading && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
                ไม่พบแมตช์ที่ค้นหา — แตะแท็บ &ldquo;แก้ไขสกอร์&rdquo; เพื่อกรอกข้อมูลเองได้ทันที
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Compact Quick-Edit Form */
        <div className="space-y-3">
          {/* Day & Match Order */}
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                วันแข่งขัน
              </span>
              <input
                type="text"
                value={match.matchDay}
                onChange={(e) => onChangeMatch({ matchDay: e.target.value })}
                placeholder="DAY 2"
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                ลำดับแมตช์
              </span>
              <input
                type="text"
                value={match.matchOrder}
                onChange={(e) => onChangeMatch({ matchOrder: e.target.value })}
                placeholder="MATCH #36"
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
            </label>
          </div>

          {/* Team A & Team B */}
          <div className="grid grid-cols-2 gap-2">
            {/* Team A */}
            <div className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-2.5">
              <div className="text-[10px] font-bold text-purple-700">
                ฝั่ง A (Team A)
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={match.teamA.abbr}
                  onChange={(e) =>
                    onChangeMatch({
                      teamA: { ...match.teamA, abbr: e.target.value.toUpperCase() },
                    })
                  }
                  placeholder="DENT"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-900 focus:border-purple-600 focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  max={9}
                  value={match.teamA.setsWon}
                  onChange={(e) =>
                    onChangeMatch({
                      teamA: {
                        ...match.teamA,
                        setsWon: Math.max(0, Number(e.target.value) || 0),
                      },
                    })
                  }
                  aria-label="เซตฝั่ง A"
                  className="h-9 w-12 rounded-lg border border-slate-200 bg-white text-center font-['Barlow_Condensed',sans-serif] text-base font-bold text-purple-700 focus:border-purple-600 focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={match.teamA.players.join(', ')}
                onChange={(e) => updatePlayers('teamA', e.target.value)}
                placeholder="ชื่อนักกีฬา (คั่นด้วย , สำหรับคู่)"
                className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-purple-600 focus:outline-none"
              />
            </div>

            {/* Team B */}
            <div className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-2.5">
              <div className="text-[10px] font-bold text-slate-600">
                ฝั่ง B (Team B)
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={match.teamB.abbr}
                  onChange={(e) =>
                    onChangeMatch({
                      teamB: { ...match.teamB, abbr: e.target.value.toUpperCase() },
                    })
                  }
                  placeholder="ENG"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-900 focus:border-purple-600 focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  max={9}
                  value={match.teamB.setsWon}
                  onChange={(e) =>
                    onChangeMatch({
                      teamB: {
                        ...match.teamB,
                        setsWon: Math.max(0, Number(e.target.value) || 0),
                      },
                    })
                  }
                  aria-label="เซตฝั่ง B"
                  className="h-9 w-12 rounded-lg border border-slate-200 bg-white text-center font-['Barlow_Condensed',sans-serif] text-base font-bold text-purple-700 focus:border-purple-600 focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={match.teamB.players.join(', ')}
                onChange={(e) => updatePlayers('teamB', e.target.value)}
                placeholder="ชื่อนักกีฬา (คั่นด้วย , สำหรับคู่)"
                className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-purple-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Game Scores */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-700">
                คะแนนแต่ละเกม (Game Scores)
              </span>
              {match.gameScores.length < 5 && (
                <button
                  type="button"
                  onClick={addGameScore}
                  className="flex items-center gap-1 rounded-lg bg-purple-50 px-2 py-1 text-[10px] font-semibold text-purple-700 hover:bg-purple-100"
                >
                  <Plus className="h-3 w-3" /> เพิ่มเกม
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {match.gameScores.map((g, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1"
                >
                  <span className="text-[10px] font-medium text-slate-400">
                    G{idx + 1}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={g.a}
                    onChange={(e) =>
                      updateGameScore(idx, 'a', Number(e.target.value) || 0)
                    }
                    className="h-7 w-10 rounded bg-slate-100 text-center text-xs font-bold text-slate-900 focus:outline-none"
                  />
                  <span className="text-slate-400">-</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={g.b}
                    onChange={(e) =>
                      updateGameScore(idx, 'b', Number(e.target.value) || 0)
                    }
                    className="h-7 w-10 rounded bg-slate-100 text-center text-xs font-bold text-slate-900 focus:outline-none"
                  />
                  {match.gameScores.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeGameScore(idx)}
                      aria-label={`ลบเกม ${idx + 1}`}
                      className="ml-0.5 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Medal Picker (auto-enables showMedal) */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1 font-semibold text-slate-700">
                <Medal className="h-3.5 w-3.5 text-amber-500" />
                เหรียญรางวัล (Medal)
              </span>
              <span className="text-[10px] text-slate-500">
                {visibility.showMedal ? 'แสดงผลอยู่' : 'ซ่อนอยู่'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {MEDALS.map((m) => {
                const active = match.medal === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectMedal(m.id)}
                    className={`min-h-[34px] rounded-xl border text-[11px] font-semibold transition ${
                      active
                        ? 'border-purple-600 bg-purple-50 text-purple-800'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    } ${active ? '' : m.color}`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Extra Stats: Max Smash, Category, Round, Duration, Court, Gear */}
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                Max Smash (KM/H)
              </span>
              <input
                type="number"
                min={0}
                max={600}
                value={match.maxSmashKmh ?? ''}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : undefined;
                  onChangeMatch({ maxSmashKmh: val });
                  if (val && val > 0 && !visibility.showMaxSmash) {
                    onChangeVisibility({ showMaxSmash: true });
                  }
                }}
                placeholder="328"
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
            </label>

            <div>
              <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                ประเภท (Category)
              </span>
              <div className="grid grid-cols-6 gap-0.5 rounded-xl border border-slate-200 bg-slate-100 p-1">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id || 'none'}
                    type="button"
                    onClick={() => onChangeMatch({ category: c.id })}
                    className={`h-7 rounded-lg text-[10px] font-bold transition ${
                      (match.category ?? '') === c.id
                        ? 'bg-purple-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                รอบ (Round)
              </span>
              <input
                type="text"
                value={match.round ?? ''}
                onChange={(e) => onChangeMatch({ round: e.target.value })}
                placeholder="GROUP / QF / SF / FINAL"
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                เวลาแข่ง (นาที)
              </span>
              <input
                type="number"
                min={0}
                max={240}
                value={match.durationMin ?? ''}
                onChange={(e) =>
                  onChangeMatch({
                    durationMin: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                placeholder="42"
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                สนาม (Court)
              </span>
              <input
                type="text"
                value={match.courtVenue ?? ''}
                onChange={(e) => onChangeMatch({ courtVenue: e.target.value })}
                placeholder="COURT 3 • CMU"
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                ไม้แบด (Gear)
              </span>
              <input
                type="text"
                value={match.gearTag ?? ''}
                onChange={(e) => onChangeMatch({ gearTag: e.target.value })}
                placeholder="ASTROX 88D PRO"
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
