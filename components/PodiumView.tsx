"use client";

import { useMemo, useState } from "react";
import { Award, Crown, GitBranch, Medal, Trophy } from "lucide-react";
import { OrgLogo } from "@/components/BracketTree";
import {
  CATEGORIES,
  type BracketSlot,
  type CategoryId,
  type CategoryMeta,
  type HydratedMatch,
} from "@/lib/types";

const FULL_CATEGORY_TITLES: Record<CategoryId, string> = {
  TEAM: "ประเภททีม (ชายคู่ · หญิงคู่ · คู่ผสม)",
  MD: "ประเภทชายคู่ ทั่วไป",
  WD: "ประเภทหญิงคู่ ทั่วไป",
  XD: "ประเภทคู่ผสม ทั่วไป",
  MD35: "ประเภทชายคู่ รุ่นอายุ 35 ปีขึ้นไป",
  XD35: "ประเภทคู่ผสม รุ่นอายุ 35 ปีขึ้นไป",
  WD40: "ประเภทหญิงคู่ รุ่นอายุ 40 ปีขึ้นไป",
  XD40: "ประเภทคู่ผสม รุ่นอายุ 40 ปีขึ้นไป",
  OPEN: "ประเภท Open",
};

// QAworld LeaderboardView podium color & ring themes
const PODIUM_THEME = {
  gold: {
    pillarBg: "linear-gradient(180deg, #FBBF24 0%, #D97706 100%)",
    badgeBg: "#FEF3C7",
    badgeText: "#92400E",
    ring: "2px solid #F59E0B",
    shortLabel: "1st",
    medalLabel: "เหรียญทอง",
    thaiRank: "ชนะเลิศอันดับ 1",
  },
  silver: {
    pillarBg: "linear-gradient(180deg, #D1D5DB 0%, #6B7280 100%)",
    badgeBg: "#F3F4F6",
    badgeText: "#1F2937",
    ring: "2px solid #9CA3AF",
    shortLabel: "2nd",
    medalLabel: "เหรียญเงิน",
    thaiRank: "ชนะเลิศอันดับ 2",
  },
  bronze: {
    pillarBg: "linear-gradient(180deg, #FDBA74 0%, #C2410C 100%)",
    badgeBg: "#FFEDD5",
    badgeText: "#9A3412",
    ring: "2px solid #FB923C",
    shortLabel: "3rd · 4th",
    medalLabel: "เหรียญทองแดงร่วม",
    thaiRank: "อันดับ 3 และ 4 ร่วม",
  },
} as const;

type CategoryPodiumData = {
  meta: CategoryMeta;
  fullTitle: string;
  gold: BracketSlot | null;
  silver: BracketSlot | null;
  bronze: BracketSlot[];
  finalScore: string | null;
  finalMatchId: string | null;
  status: "decided" | "in_progress" | "pending";
};

function computeCategoryPodium(
  meta: CategoryMeta,
  allMatches: HydratedMatch[]
): CategoryPodiumData {
  const catMatches = allMatches.filter((m) => m.category === meta.id);
  if (catMatches.length === 0) {
    return {
      meta,
      fullTitle: FULL_CATEGORY_TITLES[meta.id] ?? meta.name,
      gold: null,
      silver: null,
      bronze: [],
      finalScore: null,
      finalMatchId: null,
      status: "pending",
    };
  }

  const maxRound = Math.max(...catMatches.map((m) => m.roundIndex));
  const finalMatch = catMatches.find((m) => m.roundIndex === maxRound) ?? null;
  const semiMatches = catMatches
    .filter((m) => m.roundIndex === maxRound - 1)
    .sort((a, b) => a.matchNumber - b.matchNumber);

  let gold: BracketSlot | null = null;
  let silver: BracketSlot | null = null;
  let finalScore: string | null = null;

  if (finalMatch && finalMatch.status === "finished" && finalMatch.winner) {
    gold = finalMatch.winner === "A" ? finalMatch.teamA : finalMatch.teamB;
    silver = finalMatch.winner === "A" ? finalMatch.teamB : finalMatch.teamA;
    if (finalMatch.scoreA !== null && finalMatch.scoreB !== null) {
      finalScore =
        finalMatch.winner === "A"
          ? `${finalMatch.scoreA}–${finalMatch.scoreB}`
          : `${finalMatch.scoreB}–${finalMatch.scoreA}`;
    }
  }

  const bronze: BracketSlot[] = [];
  for (const sm of semiMatches) {
    if (sm.status === "finished" && sm.winner) {
      const loser = sm.winner === "A" ? sm.teamB : sm.teamA;
      if (loser && !loser.isBye) {
        bronze.push(loser);
      }
    }
  }

  const hasAnyFinished = catMatches.some(
    (m) => m.status === "finished" || m.status === "live"
  );
  const status: CategoryPodiumData["status"] =
    gold && silver
      ? "decided"
      : bronze.length > 0 || hasAnyFinished
      ? "in_progress"
      : "pending";

  return {
    meta,
    fullTitle: FULL_CATEGORY_TITLES[meta.id] ?? meta.name,
    gold,
    silver,
    bronze,
    finalScore,
    finalMatchId: finalMatch?.id ?? null,
    status,
  };
}

function displayShortOrg(org: string, orgShorts: Record<string, string>): string {
  return orgShorts[org] ?? org;
}

function PodiumWinnerHeader({
  slot,
  orgLogos,
  orgNames,
  orgShorts,
  isFirst = false,
  isTeam = false,
}: {
  slot: BracketSlot | null;
  orgLogos: Record<string, string>;
  orgNames: Record<string, string>;
  orgShorts: Record<string, string>;
  isFirst?: boolean;
  isTeam?: boolean;
}) {
  if (!slot) {
    return (
      <div className="mb-2 flex w-full flex-col items-center gap-1 px-1 text-center">
        {isFirst && (
          <Crown
            className="h-6 w-6 opacity-35 sm:h-7 sm:w-7"
            style={{ color: "#F59E0B", fill: "#FDE68A" }}
            aria-hidden="true"
          />
        )}
        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-xs font-bold text-slate-400">
          ?
        </div>
        <div className="text-xs font-semibold text-slate-400">
          รอผลการแข่งขัน
        </div>
      </div>
    );
  }

  const shortOrg = displayShortOrg(slot.org, orgShorts);
  const fullOrg = orgNames[slot.org] ?? orgNames[slot.org.toUpperCase()] ?? slot.org;

  return (
    <div className="mb-2 flex w-full flex-col items-center gap-1 px-1 text-center">
      {isFirst && (
        <Crown
          className="h-6 w-6 drop-shadow-sm sm:h-7 sm:w-7"
          style={{ color: "#F59E0B", fill: "#FDE68A" }}
          aria-hidden="true"
        />
      )}
      <div
        className={`rounded-full p-0.5 ${
          isFirst
            ? "bg-gradient-to-br from-amber-300 to-amber-500 shadow-md"
            : "bg-slate-200/90 shadow-sm"
        }`}
      >
        <OrgLogo org={slot.org} logos={orgLogos} size={isFirst ? "md" : "sm"} />
      </div>
      <div
        className={`w-full truncate font-extrabold leading-tight text-slate-900 ${
          isFirst ? "text-xs sm:text-base" : "text-[11px] sm:text-sm"
        }`}
        title={`${slot.name} (${fullOrg})`}
      >
        {slot.name}
      </div>
      {(!isTeam || slot.name !== shortOrg) && (
        <span
          className="inline-block max-w-full truncate rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700 ring-1 ring-purple-100 sm:text-[11px]"
          title={fullOrg}
        >
          {shortOrg}
        </span>
      )}
    </div>
  );
}

function JointBronzeHeader({
  slots,
  orgLogos,
  orgNames,
  orgShorts,
  isTeam,
}: {
  slots: BracketSlot[];
  orgLogos: Record<string, string>;
  orgNames: Record<string, string>;
  orgShorts: Record<string, string>;
  isTeam: boolean;
}) {
  if (slots.length === 0) {
    return (
      <div className="mb-2 flex w-full flex-col items-center gap-1 px-1 text-center">
        <div className="flex items-center gap-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-orange-300 bg-orange-50/50 text-[11px] font-bold text-orange-400">
            3
          </div>
          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-orange-300 bg-orange-50/50 text-[11px] font-bold text-orange-400">
            4
          </div>
        </div>
        <div className="text-xs font-semibold text-slate-400">
          รอผลรอบรองฯ (2 รางวัล)
        </div>
      </div>
    );
  }

  return (
    <div className="mb-2 flex w-full flex-col gap-1.5 px-0.5">
      {slots.map((slot, idx) => {
        const shortOrg = displayShortOrg(slot.org, orgShorts);
        const fullOrg =
          orgNames[slot.org] ?? orgNames[slot.org.toUpperCase()] ?? slot.org;
        return (
          <div
            key={`${slot.name}-${slot.org}-${idx}`}
            className="flex items-center gap-1.5 rounded-xl border border-orange-200/80 bg-orange-50/60 px-2 py-1 text-left shadow-2xs"
            title={`${slot.name} (${fullOrg})`}
          >
            <OrgLogo org={slot.org} logos={orgLogos} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] font-extrabold leading-tight text-slate-900 sm:text-xs">
                {slot.name}
              </div>
              {(!isTeam || slot.name !== shortOrg) && (
                <div className="truncate text-[10px] font-bold text-orange-800">
                  {shortOrg}
                </div>
              )}
            </div>
          </div>
        );
      })}
      {slots.length === 1 && (
        <div className="rounded-xl border border-dashed border-orange-200 bg-slate-50 px-2 py-1 text-center text-[10px] font-semibold text-slate-400">
          รอผลรอบรองฯ อีก 1 คู่
        </div>
      )}
    </div>
  );
}

export default function PodiumView({
  matches,
  orgLogos,
  orgNames,
  orgShorts,
  onJumpToBracket,
}: {
  matches: HydratedMatch[];
  orgLogos: Record<string, string>;
  orgNames: Record<string, string>;
  orgShorts: Record<string, string>;
  onJumpToBracket?: (catId: CategoryId) => void;
}) {
  const [selectedCat, setSelectedCat] = useState<CategoryId | "ALL">("ALL");
  const [onlyDecided, setOnlyDecided] = useState(false);

  const podiums = useMemo(
    () => CATEGORIES.map((meta) => computeCategoryPodium(meta, matches)),
    [matches]
  );

  const decidedCount = useMemo(
    () => podiums.filter((p) => p.status === "decided").length,
    [podiums]
  );

  const medalTally = useMemo(() => {
    const map = new Map<
      string,
      { org: string; gold: number; silver: number; bronze: number; total: number }
    >();
    const add = (org: string, kind: "gold" | "silver" | "bronze") => {
      if (!org || org === "-") return;
      const key = org.toUpperCase();
      const cur = map.get(key) ?? {
        org,
        gold: 0,
        silver: 0,
        bronze: 0,
        total: 0,
      };
      cur[kind] += 1;
      cur.total += 1;
      map.set(key, cur);
    };
    for (const p of podiums) {
      if (p.gold) add(p.gold.org, "gold");
      if (p.silver) add(p.silver.org, "silver");
      for (const b of p.bronze) add(b.org, "bronze");
    }
    return [...map.values()].sort(
      (a, b) =>
        b.gold - a.gold ||
        b.silver - a.silver ||
        b.bronze - a.bronze ||
        a.org.localeCompare(b.org)
    );
  }, [podiums]);

  const visiblePodiums = useMemo(() => {
    return podiums.filter((p) => {
      if (selectedCat !== "ALL" && p.meta.id !== selectedCat) return false;
      if (onlyDecided && p.status !== "decided") return false;
      return true;
    });
  }, [podiums, selectedCat, onlyDecided]);

  return (
    <div className="space-y-5">
      {/* Header + Filter Controls */}
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900 sm:text-xl">
              <Trophy className="h-5 w-5 text-amber-500" />
              Podium · สรุปอันดับและเหรียญรางวัล
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              แยกตามประเภทการแข่งขัน · อันดับ 1 เหรียญทอง · อันดับ 2 เหรียญเงิน · อันดับ 3 และ 4 รับเหรียญทองแดงร่วมกัน
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
              <Medal className="h-3.5 w-3.5 text-amber-600" />
              ตัดสินผลแล้ว {decidedCount} / {CATEGORIES.length} ประเภท
            </span>
            {decidedCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyDecided((v) => !v)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  onlyDecided
                    ? "bg-purple-700 text-white shadow-sm"
                    : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {onlyDecided ? "แสดงเฉพาะที่มีผลแล้ว ✓" : "เฉพาะที่มีผลแล้ว"}
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCat("ALL")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              selectedCat === "ALL"
                ? "bg-purple-700 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-purple-50"
            }`}
          >
            ทุกประเภท ({CATEGORIES.length})
          </button>
          {podiums.map((p) => {
            const active = selectedCat === p.meta.id;
            return (
              <button
                key={p.meta.id}
                type="button"
                onClick={() => setSelectedCat(p.meta.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-purple-700 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-purple-50"
                }`}
              >
                {p.status === "decided" && (
                  <span
                    className={`h-2 w-2 rounded-full ${
                      active ? "bg-amber-300" : "bg-amber-500"
                    }`}
                    title="ตัดสินผลแล้ว"
                  />
                )}
                {p.meta.shortName}
              </button>
            );
          })}
        </div>

        {/* Compact Medal Tally Bar (shown when any medals are awarded) */}
        {medalTally.length > 0 && (
          <div className="mt-4 rounded-2xl border border-amber-200/70 bg-gradient-to-r from-amber-50/70 via-white to-orange-50/60 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-amber-900">
              <Award className="h-4 w-4 text-amber-600" />
              สรุปเหรียญรางวัลรวมตามหน่วยงาน
            </div>
            <div className="flex flex-wrap gap-2">
              {medalTally.map((row) => (
                <div
                  key={row.org}
                  className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 shadow-2xs"
                >
                  <OrgLogo org={row.org} logos={orgLogos} size="sm" />
                  <span className="text-xs font-extrabold text-slate-900">
                    {displayShortOrg(row.org, orgShorts)}
                  </span>
                  <div className="flex items-center gap-1 text-[11px] font-bold tabular-nums">
                    {row.gold > 0 && (
                      <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-amber-900">
                        🥇 {row.gold}
                      </span>
                    )}
                    {row.silver > 0 && (
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-slate-700">
                        🥈 {row.silver}
                      </span>
                    )}
                    {row.bronze > 0 && (
                      <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-orange-900">
                        🥉 {row.bronze}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Per-Category Podium Cards */}
      {visiblePodiums.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          ยังไม่มีประเภทที่ตัดสินผลแล้วในตัวกรองที่เลือก
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {visiblePodiums.map((p) => {
            const isDecided = p.status === "decided";
            return (
              <section
                key={p.meta.id}
                className={`overflow-hidden rounded-3xl border bg-white shadow-sm transition ${
                  isDecided
                    ? "border-amber-200/90 ring-1 ring-amber-100"
                    : "border-slate-200"
                }`}
              >
                {/* Category Full-Name Heading */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-[#faf8ff] via-white to-[#fffbf0] px-4 py-3.5 sm:px-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-purple-100 px-2 py-0.5 text-[11px] font-extrabold text-purple-800">
                        {p.meta.shortName}
                      </span>
                      <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
                        {p.fullTitle}
                      </h3>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isDecided ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        ตัดสินผลแล้ว
                      </span>
                    ) : p.status === "in_progress" ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        กำลังแข่งขัน
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">
                        รอผลการแข่งขัน
                      </span>
                    )}
                    {onJumpToBracket && (
                      <button
                        type="button"
                        onClick={() => onJumpToBracket(p.meta.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 transition hover:border-purple-300 hover:text-purple-700"
                      >
                        <GitBranch className="h-3 w-3" />
                        สายแข่ง
                      </button>
                    )}
                  </div>
                </div>

                {/* QAworld-Style Rising Podium Stage: 2nd (Silver) | 1st (Gold) | 3rd & 4th Joint (Bronze) */}
                <div className="px-3 pt-5 pb-4 sm:px-5 sm:pt-6">
                  <div className="mx-auto flex w-full max-w-[600px] items-end justify-center gap-2.5 sm:gap-4">
                    {/* 2nd Place — Silver (Left) */}
                    <div
                      className={`flex min-w-0 flex-1 flex-col items-center justify-end ${
                        p.silver ? "opacity-100" : "opacity-65"
                      }`}
                    >
                      <PodiumWinnerHeader
                        slot={p.silver}
                        orgLogos={orgLogos}
                        orgNames={orgNames}
                        orgShorts={orgShorts}
                        isTeam={p.meta.isTeam}
                      />
                      <div
                        className="flex h-[108px] w-full shrink-0 flex-col items-center justify-between rounded-t-2xl px-1.5 py-2.5 text-white shadow-md transition-all duration-500 sm:h-[132px] sm:px-2.5 sm:py-3"
                        style={{
                          background: PODIUM_THEME.silver.pillarBg,
                          border: PODIUM_THEME.silver.ring,
                          borderBottom: "none",
                        }}
                      >
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums sm:text-xs"
                          style={{
                            backgroundColor: PODIUM_THEME.silver.badgeBg,
                            color: PODIUM_THEME.silver.badgeText,
                          }}
                        >
                          {PODIUM_THEME.silver.shortLabel}
                        </span>
                        <div className="text-center leading-tight">
                          <div className="text-[11px] font-extrabold sm:text-xs">
                            🥈 {PODIUM_THEME.silver.medalLabel}
                          </div>
                          <div className="mt-0.5 text-[10px] opacity-90">
                            {PODIUM_THEME.silver.thaiRank}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 1st Place — Gold (Center, Tallest) */}
                    <div
                      className={`flex min-w-0 flex-[1.15] flex-col items-center justify-end ${
                        p.gold ? "opacity-100" : "opacity-65"
                      }`}
                    >
                      <PodiumWinnerHeader
                        slot={p.gold}
                        orgLogos={orgLogos}
                        orgNames={orgNames}
                        orgShorts={orgShorts}
                        isFirst
                        isTeam={p.meta.isTeam}
                      />
                      <div
                        className="flex h-[142px] w-full shrink-0 flex-col items-center justify-between rounded-t-2xl px-2 py-3 text-white shadow-lg transition-all duration-500 sm:h-[172px] sm:px-3 sm:py-3.5"
                        style={{
                          background: PODIUM_THEME.gold.pillarBg,
                          border: PODIUM_THEME.gold.ring,
                          borderBottom: "none",
                        }}
                      >
                        <span
                          className="rounded-full px-3 py-0.5 text-xs font-extrabold tabular-nums sm:text-sm"
                          style={{
                            backgroundColor: PODIUM_THEME.gold.badgeBg,
                            color: PODIUM_THEME.gold.badgeText,
                          }}
                        >
                          {PODIUM_THEME.gold.shortLabel}
                        </span>
                        <div className="text-center leading-tight">
                          <div className="text-xs font-extrabold sm:text-sm">
                            🥇 {PODIUM_THEME.gold.medalLabel}
                          </div>
                          <div className="mt-0.5 text-[10px] font-semibold opacity-95 sm:text-[11px]">
                            {PODIUM_THEME.gold.thaiRank}
                          </div>
                          {p.finalScore && (
                            <div className="mt-1 inline-block rounded-full bg-black/15 px-2 py-0.5 text-[10px] font-bold tabular-nums">
                              รอบชิง {p.finalScore}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 3rd & 4th Joint — Bronze (Right, Shared Podium) */}
                    <div
                      className={`flex min-w-0 flex-[1.1] flex-col items-center justify-end ${
                        p.bronze.length > 0 ? "opacity-100" : "opacity-65"
                      }`}
                    >
                      <JointBronzeHeader
                        slots={p.bronze}
                        orgLogos={orgLogos}
                        orgNames={orgNames}
                        orgShorts={orgShorts}
                        isTeam={p.meta.isTeam}
                      />
                      <div
                        className="flex h-[88px] w-full shrink-0 flex-col items-center justify-between rounded-t-2xl px-1.5 py-2 text-white shadow-md transition-all duration-500 sm:h-[106px] sm:px-2.5 sm:py-2.5"
                        style={{
                          background: PODIUM_THEME.bronze.pillarBg,
                          border: PODIUM_THEME.bronze.ring,
                          borderBottom: "none",
                        }}
                      >
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tabular-nums sm:text-xs"
                          style={{
                            backgroundColor: PODIUM_THEME.bronze.badgeBg,
                            color: PODIUM_THEME.bronze.badgeText,
                          }}
                        >
                          {PODIUM_THEME.bronze.shortLabel}
                        </span>
                        <div className="text-center leading-tight">
                          <div className="text-[10px] font-extrabold sm:text-xs">
                            🥉 {PODIUM_THEME.bronze.medalLabel}
                          </div>
                          <div className="mt-0.5 text-[9px] opacity-90 sm:text-[10px]">
                            {PODIUM_THEME.bronze.thaiRank}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  {/* Subtle Podium Stage Floor Line */}
                  <div className="mx-auto h-1.5 w-full max-w-[612px] rounded-full bg-gradient-to-r from-slate-200 via-slate-300 to-slate-200" />
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
