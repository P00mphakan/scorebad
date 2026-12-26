"use client";

import { useMemo, useState } from "react";
import {
  Award,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Crown,
  Download,
  FileSpreadsheet,
  Gamepad2,
  GitBranch,
  History,
  LayoutGrid,
  Printer,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { OrgLogo } from "@/components/BracketTree";
import RibbonConfetti from "@/components/RibbonConfetti";
import { getTeamRosterByTeamCode } from "@/lib/data/rosters";
import { exportOfficialClosingReport } from "@/lib/podium-export";
import {
  CATEGORIES,
  type BracketSlot,
  type CategoryId,
  type CategoryMeta,
  type HydratedMatch,
  type TournamentRecord,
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

type PodiumSelection = "MEDAL_TALLY" | "ALL_SUMMARY" | "HALL_OF_FAME" | CategoryId;

/** Custom Arcade-style Shuttlecock SVG (ลูกขนเป็ด) */
function ShuttlecockSvg({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M16 12L25 38H39L48 12L41 16L36 10L32 16L28 10L23 16L16 12Z"
        fill="#FFFFFF"
        stroke="#4C1D95"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M25 15L28.5 36M32 16V36M39 15L35.5 36"
        stroke="#C4B5FD"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect
        x="23.5"
        y="35"
        width="17"
        height="5.5"
        rx="2.5"
        fill="#F59E0B"
        stroke="#4C1D95"
        strokeWidth="2.2"
      />
      <path
        d="M24 41H40C40 48.5 36.8 53 32 53C27.2 53 24 48.5 24 41Z"
        fill="#FDE68A"
        stroke="#4C1D95"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <circle cx="29" cy="45.5" r="2" fill="#FFFFFF" opacity="0.85" />
    </svg>
  );
}

/** Custom Arcade-style Crossed Badminton Rackets SVG (ไม้แร็กเก็ตไขว้) */
function CrossedRacketsSvg({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 80 80"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <g transform="rotate(-38 40 40)">
        <ellipse
          cx="40"
          cy="24"
          rx="13"
          ry="17"
          fill="#EDE9FE"
          stroke="#6D28D9"
          strokeWidth="3.2"
        />
        <path
          d="M33 11V37M40 8V40M47 11V37M29 18H51M28 24H52M29 30H51"
          stroke="#A78BFA"
          strokeWidth="1.2"
        />
        <path d="M40 41V59" stroke="#6D28D9" strokeWidth="3.2" strokeLinecap="round" />
        <rect
          x="37"
          y="58"
          width="6"
          height="14"
          rx="2.5"
          fill="#F59E0B"
          stroke="#4C1D95"
          strokeWidth="2.2"
        />
      </g>
      <g transform="rotate(38 40 40)">
        <ellipse
          cx="40"
          cy="24"
          rx="13"
          ry="17"
          fill="#ECFDF5"
          stroke="#059669"
          strokeWidth="3.2"
        />
        <path
          d="M33 11V37M40 8V40M47 11V37M29 18H51M28 24H52M29 30H51"
          stroke="#6EE7B7"
          strokeWidth="1.2"
        />
        <path d="M40 41V59" stroke="#059669" strokeWidth="3.2" strokeLinecap="round" />
        <rect
          x="37"
          y="58"
          width="6"
          height="14"
          rx="2.5"
          fill="#FB7185"
          stroke="#4C1D95"
          strokeWidth="2.2"
        />
      </g>
      <circle cx="40" cy="40" r="4" fill="#FBBF24" stroke="#4C1D95" strokeWidth="2" />
    </svg>
  );
}

/** 3D-style Arcade Medal SVG sitting on top of the cylindrical pedestal */
function ArcadeMedalSvg({
  variant,
  className = "h-12 w-12",
}: {
  variant: "gold" | "silver" | "bronze";
  className?: string;
}) {
  const palette =
    variant === "gold"
      ? {
          outer: "#F59E0B",
          inner: "#FDE047",
          rim: "#FEF08A",
          star: "#B45309",
          ribbon: "#D97706",
          ribbonDark: "#92400E",
        }
      : variant === "silver"
      ? {
          outer: "#94A3B8",
          inner: "#E2E8F0",
          rim: "#F8FAFC",
          star: "#475569",
          ribbon: "#64748B",
          ribbonDark: "#334155",
        }
      : {
          outer: "#EA580C",
          inner: "#FDBA74",
          rim: "#FFEDD5",
          star: "#9A3412",
          ribbon: "#C2410C",
          ribbonDark: "#7C2D12",
        };

  return (
    <svg viewBox="0 0 64 68" fill="none" className={className} aria-hidden="true">
      <path
        d="M20 42L14 62L25 56L30 63L32 45Z"
        fill={palette.ribbon}
        stroke={palette.ribbonDark}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M44 42L50 62L39 56L34 63L32 45Z"
        fill={palette.ribbon}
        stroke={palette.ribbonDark}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle
        cx="32"
        cy="28"
        r="21"
        fill={palette.outer}
        stroke={palette.ribbonDark}
        strokeWidth="2.5"
      />
      <circle
        cx="32"
        cy="28"
        r="16.5"
        fill={palette.inner}
        stroke={palette.rim}
        strokeWidth="2"
      />
      <path
        d="M32 16.5L35.4 23.4L43 24.5L37.5 29.8L38.8 37.4L32 33.8L25.2 37.4L26.5 29.8L21 24.5L28.6 23.4L32 16.5Z"
        fill={palette.outer}
        stroke={palette.star}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M20 20C22.5 16.5 26 14.5 30 14"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.75"
      />
    </svg>
  );
}

type MedalRow = {
  rankLabel: string;
  tier: "gold" | "silver" | "bronze";
  slot: BracketSlot;
  awardTitle: string;
  scoreBadge: string;
  detailNote?: string;
};

type CategoryPodiumData = {
  meta: CategoryMeta;
  fullTitle: string;
  gold: BracketSlot | null;
  silver: BracketSlot | null;
  bronze: BracketSlot[];
  finalScore: string | null;
  medalRows: MedalRow[]; // ONLY 1st-4th medal winners
  status: "decided" | "in_progress" | "pending";
};

function formatMatchScoreForWinner(m: HydratedMatch, winnerSide: "A" | "B"): string {
  if (m.scoreA === null || m.scoreB === null) return "ชนะ";
  return winnerSide === "A"
    ? `${m.scoreA}–${m.scoreB}`
    : `${m.scoreB}–${m.scoreA}`;
}

function formatRubberSummary(m: HydratedMatch): string | undefined {
  if (!m.rubbers || m.rubbers.length === 0) return undefined;
  const parts = m.rubbers
    .filter((r) => r.scoreA !== null && r.scoreB !== null)
    .map((r) => `${r.type} ${r.scoreA}-${r.scoreB}`);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

function formatGamesSummary(m: HydratedMatch): string | undefined {
  if (!m.games || m.games.length === 0) return undefined;
  const parts = m.games
    .filter((g) => g.scoreA !== null && g.scoreB !== null)
    .map((g) => `${g.scoreA}-${g.scoreB}`);
  return parts.length > 0 ? `เกม ${parts.join(", ")}` : undefined;
}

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
      medalRows: [],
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
  const medalRows: MedalRow[] = [];

  if (finalMatch && finalMatch.status === "finished" && finalMatch.winner) {
    gold = finalMatch.winner === "A" ? finalMatch.teamA : finalMatch.teamB;
    silver = finalMatch.winner === "A" ? finalMatch.teamB : finalMatch.teamA;
    finalScore = formatMatchScoreForWinner(finalMatch, finalMatch.winner);
    const detail = meta.isTeam
      ? formatRubberSummary(finalMatch)
      : formatGamesSummary(finalMatch);

    if (gold && !gold.isBye) {
      medalRows.push({
        rankLabel: "1",
        tier: "gold",
        slot: gold,
        awardTitle: "ชนะเลิศอันดับ 1 · เหรียญทอง",
        scoreBadge: `FINAL ${finalScore}`,
        detailNote: detail,
      });
    }
    if (silver && !silver.isBye) {
      medalRows.push({
        rankLabel: "2",
        tier: "silver",
        slot: silver,
        awardTitle: "ชนะเลิศอันดับ 2 · เหรียญเงิน",
        scoreBadge: `FINAL ${finalScore}`,
        detailNote: detail,
      });
    }
  }

  const bronze: BracketSlot[] = [];
  for (const sm of semiMatches) {
    if (sm.status === "finished" && sm.winner) {
      const loser = sm.winner === "A" ? sm.teamB : sm.teamA;
      if (loser && !loser.isBye) {
        bronze.push(loser);
        const sfScore = formatMatchScoreForWinner(sm, sm.winner);
        const detail = meta.isTeam
          ? formatRubberSummary(sm)
          : formatGamesSummary(sm);
        medalRows.push({
          rankLabel: "3",
          tier: "bronze",
          slot: loser,
          awardTitle: "อันดับ 3 และ 4 ร่วม · เหรียญทองแดงร่วมกัน",
          scoreBadge: `SEMI ${sfScore}`,
          detailNote: detail,
        });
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
    medalRows,
    status,
  };
}

/** Extract actual competing athlete names: TEAM uses official TEAM_ROSTERS by teamCode; individual/doubles/open uses match slot names */
function getCompetingAthletes(slot: BracketSlot, isTeam: boolean): string[] {
  if (isTeam) {
    return getTeamRosterByTeamCode(slot.name);
  }
  return slot.name
    .split("-")
    .map((s) => s.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 2);
}

/** Compact Arcade Podium Stand for the All-Categories Summary (Org Logo + Org Short Name ONLY, 1st–4th) */
function CompactSummaryPodiumCard({
  data,
  orgLogos,
  orgNames,
  orgShorts,
  onSelect,
}: {
  data: CategoryPodiumData;
  orgLogos: Record<string, string>;
  orgNames: Record<string, string>;
  orgShorts: Record<string, string>;
  onSelect: () => void;
}) {
  const shortOrg = (org: string) => orgShorts[org] ?? org;
  const fullOrg = (org: string) =>
    orgNames[org] ?? orgNames[org.toUpperCase()] ?? org;

  const isDecided = data.status === "decided";

  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`group relative cursor-pointer overflow-hidden rounded-[22px] border-2 bg-gradient-to-b from-[#fffbeb] via-[#fef6d6] to-[#fdeca8]/70 px-3 pt-3.5 pb-0 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
        isDecided
          ? "border-amber-300 ring-1 ring-amber-200/70"
          : "border-[#f3e4b2]"
      }`}
    >
      {/* Subtle Arcade Dot Pattern */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage: "radial-gradient(#d97706 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
        aria-hidden="true"
      />

      {/* Category Full Name Heading */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-black text-amber-300">
              {data.meta.shortName}
            </span>
            <h3 className="truncate text-sm font-black text-slate-900 group-hover:text-purple-800">
              {data.fullTitle}
            </h3>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
            isDecided
              ? "bg-emerald-100 text-emerald-800"
              : data.status === "in_progress"
              ? "bg-amber-100 text-amber-800"
              : "bg-white/80 text-slate-500"
          }`}
        >
          {isDecided
            ? "ตัดสินผลแล้ว"
            : data.status === "in_progress"
            ? "กำลังแข่ง"
            : "รอผล"}
        </span>
      </div>

      {/* Compact 3-Pillar Stand: Org Logo + Org Short Code ONLY (1st–4th) */}
      <div className="relative z-10 mx-auto mt-4 flex items-end justify-center gap-2 overflow-hidden pt-2 sm:gap-3">
        {/* 2nd Place (Silver) */}
        <div
          className={`flex min-w-0 flex-1 flex-col items-center ${
            data.silver ? "opacity-100" : "opacity-60"
          }`}
        >
          <div className="arcade-logo-bounce arcade-delay-2 mb-1.5 flex flex-col items-center text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-slate-300 bg-white p-0.5 shadow-sm">
              {data.silver ? (
                <OrgLogo org={data.silver.org} logos={orgLogos} size="sm" />
              ) : (
                <span className="text-xs font-black text-slate-300">?</span>
              )}
            </div>
            <span
              className="mt-1 max-w-full truncate rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-black text-slate-100"
              title={data.silver ? fullOrg(data.silver.org) : "รอผล"}
            >
              {data.silver ? shortOrg(data.silver.org) : "รอผล"}
            </span>
          </div>
          <div className="arcade-pillar-rise arcade-pillar-2 relative flex w-full flex-col items-center">
            <div className="arcade-medal-pop arcade-delay-2 -mb-3.5 z-10 drop-shadow-sm">
              <ArcadeMedalSvg variant="silver" className="h-8 w-8" />
            </div>
            <div
              className="flex h-[68px] w-full flex-col items-center justify-end rounded-t-[18px] border-x-2 border-t-2 border-white/85 pb-1.5 shadow"
              style={{
                background:
                  "linear-gradient(90deg, #facc15 0%, #fef08a 30%, #fde047 65%, #eab308 100%)",
              }}
            >
              <span className="rounded-full bg-white/85 px-1.5 py-0.5 text-[9px] font-black text-slate-700">
                2ND
              </span>
            </div>
          </div>
        </div>

        {/* 1st Place (Gold, Tallest) */}
        <div
          className={`flex min-w-0 flex-[1.15] flex-col items-center ${
            data.gold ? "opacity-100" : "opacity-60"
          }`}
        >
          <div className="arcade-logo-bounce arcade-delay-1 mb-1.5 flex flex-col items-center text-center">
            <Crown
              className="mb-0.5 h-4 w-4"
              style={{ color: "#D97706", fill: "#FDE047" }}
              aria-hidden="true"
            />
            <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-amber-400 bg-white p-0.5 shadow-md ring-2 ring-amber-200/70">
              {data.gold ? (
                <OrgLogo org={data.gold.org} logos={orgLogos} size="sm" />
              ) : (
                <span className="text-sm font-black text-amber-300">?</span>
              )}
            </div>
            <span
              className="mt-1 max-w-full truncate rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-black text-amber-300"
              title={data.gold ? fullOrg(data.gold.org) : "รอผล"}
            >
              {data.gold ? shortOrg(data.gold.org) : "รอผล"}
            </span>
          </div>
          <div className="arcade-pillar-rise arcade-pillar-1 relative flex w-full flex-col items-center">
            <div className="arcade-medal-pop arcade-delay-1 -mb-3.5 z-10 drop-shadow-sm">
              <ArcadeMedalSvg variant="gold" className="h-9 w-9" />
            </div>
            <div
              className="flex h-[88px] w-full flex-col items-center justify-end rounded-t-[20px] border-x-2 border-t-2 border-white/90 pb-2 shadow-md"
              style={{
                background:
                  "linear-gradient(90deg, #f59e0b 0%, #fef08a 28%, #facc15 62%, #d97706 100%)",
              }}
            >
              <span className="rounded-full bg-amber-950/90 px-2 py-0.5 text-[9px] font-black text-amber-200">
                1ST
              </span>
            </div>
          </div>
        </div>

        {/* 3rd & 4th Joint (Bronze, Shared Stand) */}
        <div
          className={`flex min-w-0 flex-[1.1] flex-col items-center ${
            data.bronze.length > 0 ? "opacity-100" : "opacity-60"
          }`}
        >
          <div className="arcade-logo-bounce arcade-delay-3 mb-1.5 flex flex-col items-center text-center">
            <div className="flex items-center justify-center -space-x-2">
              {data.bronze.length > 0 ? (
                data.bronze.map((slot, idx) => (
                  <div
                    key={`${slot.org}-${idx}`}
                    className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-orange-300 bg-white p-0.5 shadow-sm"
                    title={fullOrg(slot.org)}
                  >
                    <OrgLogo org={slot.org} logos={orgLogos} size="xs" />
                  </div>
                ))
              ) : (
                <>
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-orange-300 bg-white/80 text-[10px] font-black text-orange-400">
                    3
                  </div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-orange-300 bg-white/80 text-[10px] font-black text-orange-400">
                    4
                  </div>
                </>
              )}
            </div>
            <div className="mt-1 flex max-w-full flex-wrap items-center justify-center gap-1">
              {data.bronze.length > 0 ? (
                data.bronze.map((slot, idx) => (
                  <span
                    key={`${slot.org}-tag-${idx}`}
                    className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[9px] font-black text-orange-200"
                    title={fullOrg(slot.org)}
                  >
                    {shortOrg(slot.org)}
                  </span>
                ))
              ) : (
                <span className="rounded-full bg-slate-900/80 px-2 py-0.5 text-[9px] font-black text-orange-200">
                  รอผล
                </span>
              )}
            </div>
          </div>
          <div className="arcade-pillar-rise arcade-pillar-3 relative flex w-full flex-col items-center">
            <div className="arcade-medal-pop arcade-delay-3 -mb-3.5 z-10 drop-shadow-sm">
              <ArcadeMedalSvg variant="bronze" className="h-8 w-8" />
            </div>
            <div
              className="flex h-[56px] w-full flex-col items-center justify-end rounded-t-[18px] border-x-2 border-t-2 border-white/85 pb-1.5 shadow"
              style={{
                background:
                  "linear-gradient(90deg, #facc15 0%, #fef08a 30%, #fde047 65%, #eab308 100%)",
              }}
            >
              <span className="rounded-full bg-orange-100/95 px-1.5 py-0.5 text-[8px] font-black text-orange-900">
                3RD·4TH
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function extractSlotOrgs(slot: BracketSlot, category: CategoryId): string[] {
  if (category === "OPEN" && slot.name) {
    const found: string[] = [];
    const seen = new Set<string>();
    for (const m of slot.name.matchAll(/\(([A-Za-z0-9_]+)\)/g)) {
      const code = m[1]?.trim();
      if (code && !seen.has(code.toUpperCase())) {
        seen.add(code.toUpperCase());
        found.push(code);
      }
    }
    if (found.length > 0) return found;
  }
  return slot.org && slot.org !== "-" ? [slot.org] : [];
}

export default function ArcadePodiumView({
  matches,
  orgLogos,
  orgNames,
  orgShorts,
  isAdmin = false,
  tournaments = [],
  onJumpToBracket,
  onCelebrate,
}: {
  matches: HydratedMatch[];
  orgLogos: Record<string, string>;
  orgNames: Record<string, string>;
  orgShorts: Record<string, string>;
  isAdmin?: boolean;
  tournaments?: TournamentRecord[];
  onJumpToBracket?: (catId: CategoryId) => void;
  onCelebrate?: () => void;
}) {
  const podiums = useMemo(
    () => CATEGORIES.map((meta) => computeCategoryPodium(meta, matches)),
    [matches]
  );

  // Default to Medal Tally table as the main page of Podium
  const [selection, setSelection] = useState<PodiumSelection>("MEDAL_TALLY");
  const [expandedOrgKey, setExpandedOrgKey] = useState<string | null>(null);
  // Fires automatically when entering/reloading Podium, and on every category switch
  const [ribbonBurstKey, setRibbonBurstKey] = useState(1);

  function selectPodium(next: PodiumSelection) {
    setSelection(next);
    setRibbonBurstKey((k) => k + 1);
    onCelebrate?.();
  }

  const active = useMemo(
    () =>
      selection === "ALL_SUMMARY" ||
      selection === "MEDAL_TALLY" ||
      selection === "HALL_OF_FAME"
        ? null
        : podiums.find((p) => p.meta.id === selection) ?? podiums[0],
    [podiums, selection]
  );

  const decidedCount = useMemo(
    () => podiums.filter((p) => p.status === "decided").length,
    [podiums]
  );

  const shortOrg = (org: string) => orgShorts[org] ?? org;
  const fullOrg = (org: string) =>
    orgNames[org] ?? orgNames[org.toUpperCase()] ?? org;

  // Detailed medal breakdown per org (for click-to-expand in Medal Tally table)
  const medalsByOrg = useMemo(() => {
    const map = new Map<
      string,
      {
        categoryId: CategoryId;
        categoryShort: string;
        categoryFull: string;
        tier: "gold" | "silver" | "bronze";
        entryName: string;
      }[]
    >();
    const pushItem = (
      org: string,
      p: CategoryPodiumData,
      tier: "gold" | "silver" | "bronze",
      entryName: string
    ) => {
      const k = org.toUpperCase();
      const arr = map.get(k) ?? [];
      arr.push({
        categoryId: p.meta.id,
        categoryShort: p.meta.shortName,
        categoryFull: p.fullTitle,
        tier,
        entryName,
      });
      map.set(k, arr);
    };
    for (const p of podiums) {
      if (p.gold) {
        for (const org of extractSlotOrgs(p.gold, p.meta.id)) {
          pushItem(org, p, "gold", p.gold.name);
        }
      }
      if (p.silver) {
        for (const org of extractSlotOrgs(p.silver, p.meta.id)) {
          pushItem(org, p, "silver", p.silver.name);
        }
      }
      for (const b of p.bronze) {
        for (const org of extractSlotOrgs(b, p.meta.id)) {
          pushItem(org, p, "bronze", b.name);
        }
      }
    }
    return map;
  }, [podiums]);

  // Medal tally per organization for official summary export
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
      if (p.gold) {
        for (const org of extractSlotOrgs(p.gold, p.meta.id)) add(org, "gold");
      }
      if (p.silver) {
        for (const org of extractSlotOrgs(p.silver, p.meta.id)) add(org, "silver");
      }
      for (const b of p.bronze) {
        for (const org of extractSlotOrgs(b, p.meta.id)) add(org, "bronze");
      }
    }
    return [...map.values()].sort(
      (a, b) =>
        b.gold - a.gold ||
        b.silver - a.silver ||
        b.bronze - a.bronze ||
        a.org.localeCompare(b.org)
    );
  }, [podiums]);

  function handleExportCsv() {
    const esc = (v: string | number | undefined | null) => {
      const s = String(v ?? "");
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const lines: string[] = [];
    lines.push(
      [
        "รหัสประเภท",
        "ประเภทการแข่งขัน",
        "สถานะ",
        "อันดับ",
        "เหรียญรางวัล",
        "ทีม / รายชื่อนักกีฬา",
        "หน่วยงาน (ย่อ)",
        "หน่วยงาน (เต็ม)",
        "ผลคะแนน",
        "รายละเอียดคะแนน",
      ]
        .map(esc)
        .join(",")
    );

    for (const p of podiums) {
      const statusText =
        p.status === "decided"
          ? "ตัดสินผลแล้ว"
          : p.status === "in_progress"
          ? "กำลังแข่งขัน"
          : "รอผลการแข่งขัน";

      if (p.medalRows.length === 0) {
        lines.push(
          [
            p.meta.shortName,
            p.fullTitle,
            statusText,
            "-",
            "รอผลการแข่งขัน",
            "-",
            "-",
            "-",
            "-",
            "-",
          ]
            .map(esc)
            .join(",")
        );
        continue;
      }

      for (const row of p.medalRows) {
        const rankText =
          row.tier === "gold"
            ? "อันดับ 1"
            : row.tier === "silver"
            ? "อันดับ 2"
            : "อันดับ 3-4 ร่วม";
        const medalText =
          row.tier === "gold"
            ? "เหรียญทอง"
            : row.tier === "silver"
            ? "เหรียญเงิน"
            : "เหรียญทองแดงร่วม";

        lines.push(
          [
            p.meta.shortName,
            p.fullTitle,
            statusText,
            rankText,
            medalText,
            row.slot.name,
            shortOrg(row.slot.org),
            fullOrg(row.slot.org),
            row.scoreBadge,
            row.detailNote ?? "",
          ]
            .map(esc)
            .join(",")
        );
      }
    }

    if (medalTally.length > 0) {
      lines.push("");
      lines.push(
        ["สรุปเหรียญรางวัลรวมตามหน่วยงาน", "", "", "", "", ""].map(esc).join(",")
      );
      lines.push(
        ["หน่วยงาน (ย่อ)", "หน่วยงาน (เต็ม)", "เหรียญทอง", "เหรียญเงิน", "เหรียญทองแดง", "รวมทั้งหมด"]
          .map(esc)
          .join(",")
      );
      for (const t of medalTally) {
        lines.push(
          [shortOrg(t.org), fullOrg(t.org), t.gold, t.silver, t.bronze, t.total]
            .map(esc)
            .join(",")
        );
      }
    }

    const csvContent = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `CMU-Badminton-Podium-Summary-${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleExportPrintPdf() {
    const win = window.open("", "_blank", "width=1024,height=768");
    if (!win) {
      alert("กรุณาอนุญาต Pop-up เพื่อเปิดหน้าพิมพ์/บันทึก PDF");
      return;
    }

    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const nowThai = new Intl.DateTimeFormat("th-TH", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Asia/Bangkok",
    }).format(new Date());

    const tallyRowsHtml =
      medalTally.length > 0
        ? medalTally
            .map(
              (t, i) => `
          <tr>
            <td style="text-align:center;font-weight:700;">${i + 1}</td>
            <td><strong>${escapeHtml(shortOrg(t.org))}</strong> · ${escapeHtml(fullOrg(t.org))}</td>
            <td style="text-align:center;font-weight:700;color:#b45309;">${t.gold}</td>
            <td style="text-align:center;font-weight:700;color:#475569;">${t.silver}</td>
            <td style="text-align:center;font-weight:700;color:#c2410c;">${t.bronze}</td>
            <td style="text-align:center;font-weight:800;">${t.total}</td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="6" style="text-align:center;color:#64748b;">ยังไม่มีข้อมูลเหรียญรางวัล</td></tr>`;

    const categoryRowsHtml = podiums
      .map((p) => {
        const formatSlot = (slot: BracketSlot | null) =>
          slot
            ? `<strong>${escapeHtml(slot.name)}</strong><br/><span style="font-size:11px;color:#64748b;">${escapeHtml(shortOrg(slot.org))} · ${escapeHtml(fullOrg(slot.org))}</span>`
            : `<span style="color:#94a3b8;">รอผลการแข่งขัน</span>`;

        const bronzeHtml =
          p.bronze.length > 0
            ? p.bronze
                .map(
                  (b) =>
                    `<div style="margin-bottom:4px;"><strong>${escapeHtml(b.name)}</strong> <span style="font-size:11px;color:#64748b;">(${escapeHtml(shortOrg(b.org))})</span></div>`
                )
                .join("")
            : `<span style="color:#94a3b8;">รอผลการแข่งขัน</span>`;

        return `
          <tr>
            <td>
              <div style="font-weight:800;color:#4c1d95;">${escapeHtml(p.meta.shortName)}</div>
              <div style="font-size:12px;">${escapeHtml(p.fullTitle)}</div>
            </td>
            <td>${formatSlot(p.gold)}</td>
            <td>${formatSlot(p.silver)}</td>
            <td>${bronzeHtml}</td>
            <td style="text-align:center;font-weight:700;">${escapeHtml(p.finalScore ?? "-")}</td>
          </tr>`;
      })
      .join("");

    win.document.open();
    win.document.write(`<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>สรุปผลรางวัลทุกประเภท · CMU Badminton 2569</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Sarabun", "Noto Sans Thai", sans-serif; color: #0f172a; margin: 0; padding: 18px; }
    .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #4c1d95; padding-bottom: 10px; margin-bottom: 16px; }
    .header h1 { margin: 0; font-size: 20px; color: #1e1640; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #475569; }
    h2 { font-size: 15px; margin: 16px 0 8px; color: #4c1d95; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; vertical-align: top; text-align: left; }
    th { background: #f3e8ff; color: #3b0764; font-weight: 800; }
    tr:nth-child(even) td { background: #fafafa; }
    .no-print { margin-bottom: 14px; display: flex; gap: 8px; }
    .btn { background: #4c1d95; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-weight: 700; cursor: pointer; font-size: 13px; }
    @media print { .no-print { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn" onclick="window.print()">🖨️ พิมพ์ / บันทึกเป็น PDF</button>
  </div>
  <div class="header">
    <div>
      <h1>สรุปผลรางวัลการแข่งขันแบดมินตันบุคลากร มหาวิทยาลัยเชียงใหม่ ประจำปี 2569</h1>
      <p>CMU Badminton · สรุปอันดับ 1–4 ครบทุกประเภท (อันดับ 3 และ 4 รับเหรียญทองแดงร่วมกัน)</p>
    </div>
    <div style="text-align:right;font-size:11px;color:#475569;">
      <div>ตัดสินผลแล้ว ${decidedCount} / ${CATEGORIES.length} ประเภท</div>
      <div>ออกรายงานเมื่อ: ${escapeHtml(nowThai)}</div>
    </div>
  </div>

  <h2>1. สรุปผลรางวัลแยกตามประเภทการแข่งขัน (อันดับ 1–4)</h2>
  <table>
    <thead>
      <tr>
        <th style="width:20%;">ประเภทการแข่งขัน</th>
        <th style="width:23%;">🥇 ชนะเลิศอันดับ 1 (เหรียญทอง)</th>
        <th style="width:23%;">🥈 ชนะเลิศอันดับ 2 (เหรียญเงิน)</th>
        <th style="width:24%;">🥉 อันดับ 3 และ 4 ร่วม (เหรียญทองแดง)</th>
        <th style="width:10%;text-align:center;">ผลรอบชิง</th>
      </tr>
    </thead>
    <tbody>${categoryRowsHtml}</tbody>
  </table>

  <h2>2. ตารางสรุปเหรียญรางวัลรวมตามหน่วยงาน</h2>
  <table>
    <thead>
      <tr>
        <th style="width:7%;text-align:center;">อันดับ</th>
        <th>หน่วยงาน / คณะ</th>
        <th style="width:12%;text-align:center;">🥇 ทอง</th>
        <th style="width:12%;text-align:center;">🥈 เงิน</th>
        <th style="width:12%;text-align:center;">🥉 ทองแดง</th>
        <th style="width:12%;text-align:center;">รวม</th>
      </tr>
    </thead>
    <tbody>${tallyRowsHtml}</tbody>
  </table>
</body>
</html>`);
    win.document.close();
  }

  return (
    <div className="space-y-3 lg:space-y-0">
      <style>{`
        @keyframes arcadePillarRise {
          0% {
            transform: translateY(115%) scaleY(0.25);
            opacity: 0;
          }
          72% {
            transform: translateY(-4px) scaleY(1.03);
            opacity: 1;
          }
          100% {
            transform: translateY(0) scaleY(1);
            opacity: 1;
          }
        }
        @keyframes arcadeLogoBounce {
          0% {
            transform: translateY(32px) scale(0.32);
            opacity: 0;
          }
          52% {
            transform: translateY(-11px) scale(1.16);
            opacity: 1;
          }
          72% {
            transform: translateY(4px) scale(0.92);
            opacity: 1;
          }
          86% {
            transform: translateY(-3px) scale(1.04);
            opacity: 1;
          }
          100% {
            transform: translateY(0) scale(1);
            opacity: 1;
          }
        }
        @keyframes arcadeMedalPop {
          0% {
            transform: scale(0.4) rotate(-14deg);
            opacity: 0;
          }
          65% {
            transform: scale(1.14) rotate(5deg);
            opacity: 1;
          }
          100% {
            transform: scale(1) rotate(0deg);
            opacity: 1;
          }
        }
        .arcade-pillar-rise {
          transform-origin: bottom center;
          animation: arcadePillarRise 620ms cubic-bezier(0.22, 1, 0.36, 1) both;
          will-change: transform, opacity;
        }
        .arcade-pillar-3 { animation-delay: 60ms; }
        .arcade-pillar-2 { animation-delay: 180ms; }
        .arcade-pillar-1 { animation-delay: 320ms; }

        .arcade-logo-bounce {
          animation: arcadeLogoBounce 760ms cubic-bezier(0.22, 1, 0.36, 1) both;
          will-change: transform, opacity;
        }
        .arcade-medal-pop {
          animation: arcadeMedalPop 540ms cubic-bezier(0.22, 1, 0.36, 1) both;
          will-change: transform, opacity;
        }
        .arcade-delay-3 { animation-delay: 240ms; }
        .arcade-delay-2 { animation-delay: 360ms; }
        .arcade-delay-1 { animation-delay: 500ms; }

        @media (prefers-reduced-motion: reduce) {
          .arcade-pillar-rise,
          .arcade-logo-bounce,
          .arcade-medal-pop {
            animation: none !important;
          }
        }
      `}</style>
      <RibbonConfetti triggerKey={ribbonBurstKey} />
      {/* MOBILE / TABLET STICKY TOP CATEGORY BAR (replaces desktop right sidebar card) */}
      <div className="sticky top-16 z-30 -mx-2.5 border-y border-[#ecdca8] bg-[#fffdf4]/95 px-2.5 py-2 shadow-sm backdrop-blur lg:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => selectPodium("MEDAL_TALLY")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-black whitespace-nowrap transition ${
              selection === "MEDAL_TALLY"
                ? "bg-amber-500 text-slate-950 shadow-sm"
                : "border border-amber-300 bg-amber-50 text-amber-900"
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            สรุปเหรียญรวม
          </button>

          <button
            type="button"
            onClick={() => selectPodium("ALL_SUMMARY")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-black whitespace-nowrap transition ${
              selection === "ALL_SUMMARY"
                ? "bg-purple-700 text-white shadow-sm"
                : "border border-purple-200 bg-purple-50 text-purple-800"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            สรุปรวมทุกประเภท
          </button>

          <button
            type="button"
            onClick={() => selectPodium("HALL_OF_FAME")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-black whitespace-nowrap transition ${
              selection === "HALL_OF_FAME"
                ? "bg-slate-900 text-amber-300 shadow-sm"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Hall of Fame
          </button>

          {podiums.map((p) => {
            const isSelected = selection === p.meta.id;
            const isDecided = p.status === "decided";
            return (
              <button
                key={p.meta.id}
                type="button"
                onClick={() => selectPodium(p.meta.id)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-black whitespace-nowrap transition ${
                  isSelected
                    ? "bg-slate-900 text-amber-300 shadow-sm"
                    : isDecided
                    ? "border border-amber-300 bg-amber-100/90 text-amber-950"
                    : "border border-[#eadbb0] bg-white text-slate-700"
                }`}
              >
                {isDecided && <span className="text-[11px]">🥇</span>}
                {p.meta.shortName}
              </button>
            );
          })}
        </div>

        {/* Export moved to Admin Panel sidebar on mobile; desktop keeps right-hand card */}
      </div>

      <div className="rounded-[24px] border-2 border-[#f3e4b2] bg-gradient-to-br from-[#fffdf4] via-[#fdf7df] to-[#faefc8] p-2.5 shadow-sm sm:rounded-[28px] sm:p-5">
      {/* Main 2-Column CardChase-inspired Arcade Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_310px] xl:grid-cols-[minmax(0,1fr)_336px]">
        {/* LEFT COLUMN */}
        <div className="flex min-w-0 flex-col gap-4">
          {selection === "MEDAL_TALLY" ? (
            /* MEDAL TALLY BY ORGANIZATION TAB */
            <section className="space-y-4">
              {/* Arcade Gold Banner Header */}
              <div className="relative overflow-hidden rounded-[24px] border-2 border-[#f4e2a4] bg-gradient-to-r from-[#fffbeb] via-[#fef6d6] to-[#fdeca8]/75 px-4 py-4 sm:px-6">
                <div
                  className="pointer-events-none absolute inset-0 opacity-25"
                  style={{
                    backgroundImage:
                      "radial-gradient(#d97706 1px, transparent 1px)",
                    backgroundSize: "18px 18px",
                  }}
                  aria-hidden="true"
                />
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-amber-300 shadow">
                      <Award className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-900 sm:text-xl">
                        ตารางสรุปเหรียญรางวัล
                      </h2>
                      <p className="text-xs font-semibold text-slate-600">
                        เรียงลำดับตาม เหรียญทอง → เหรียญเงิน → เหรียญทองแดง · ตัดสินผลแล้ว {decidedCount} / {CATEGORIES.length} ประเภท
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShuttlecockSvg className="hidden h-9 w-9 sm:block" />
                    <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-black text-amber-300 shadow-sm">
                      {medalTally.length} หน่วยงานที่ได้เหรียญ
                    </span>
                  </div>
                </div>
              </div>

              {/* Medal Table Card */}
              <div className="overflow-hidden rounded-[24px] border border-[#efe2b8] bg-white/95 shadow-sm">
                {medalTally.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                    <ShuttlecockSvg className="h-10 w-10 opacity-70" />
                    <p className="text-sm font-bold text-slate-600">
                      ยังไม่มีข้อมูลเหรียญรางวัลในขณะนี้
                    </p>
                  </div>
                ) : (
                  <div className="w-full overflow-hidden">
                    <table className="w-full table-fixed border-collapse text-left sm:table-auto">
                      <thead>
                        <tr className="border-b-2 border-[#f3e4b2] bg-gradient-to-r from-[#fffbeb] via-[#fef9e3] to-[#fffbeb] text-[10px] font-black text-slate-700 sm:text-xs">
                          <th className="w-10 py-2.5 px-1 text-center sm:w-16 sm:pl-4">
                            #
                          </th>
                          <th className="py-2.5 px-1.5 sm:px-3">
                            หน่วยงาน / คณะ
                          </th>
                          <th className="w-9 py-2.5 px-0.5 text-center sm:w-20 sm:px-1.5">
                            <span className="inline-flex items-center gap-0.5 text-amber-800">
                              🥇 <span className="hidden sm:inline">ทอง</span>
                            </span>
                          </th>
                          <th className="w-9 py-2.5 px-0.5 text-center sm:w-20 sm:px-1.5">
                            <span className="inline-flex items-center gap-0.5 text-slate-700">
                              🥈 <span className="hidden sm:inline">เงิน</span>
                            </span>
                          </th>
                          <th className="w-9 py-2.5 px-0.5 text-center sm:w-24 sm:px-1.5">
                            <span className="inline-flex items-center gap-0.5 text-orange-800">
                              🥉 <span className="hidden sm:inline">ทองแดง</span>
                            </span>
                          </th>
                          <th className="w-11 py-2.5 pr-2 pl-0.5 text-center sm:w-24 sm:pr-4 sm:pl-1.5">
                            รวม
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {medalTally.map((row, idx) => {
                          const rank = idx + 1;
                          const orgKey = row.org.toUpperCase();
                          const isExpanded = expandedOrgKey === orgKey;
                          const details = medalsByOrg.get(orgKey) ?? [];
                          const rankStyle =
                            rank === 1
                              ? "border-amber-400 bg-amber-100 text-amber-900 shadow-2xs"
                              : rank === 2
                              ? "border-slate-300 bg-slate-100 text-slate-700"
                              : rank === 3
                              ? "border-orange-300 bg-orange-100 text-orange-900"
                              : "border-slate-200 bg-slate-50 text-slate-500";
                          const rowHighlight =
                            rank === 1
                              ? "bg-gradient-to-r from-[#fffbeb]/90 via-white to-white"
                              : rank === 2
                              ? "bg-slate-50/40"
                              : rank === 3
                              ? "bg-orange-50/30"
                              : "bg-white hover:bg-[#fffdf5]";

                          return (
                            <>
                              <tr
                                key={row.org}
                                onClick={() =>
                                  setExpandedOrgKey(isExpanded ? null : orgKey)
                                }
                                className={`cursor-pointer transition ${rowHighlight}`}
                                title="คลิกเพื่อดูรายละเอียดเหรียญที่ได้รับ"
                              >
                                <td className="py-2.5 px-1 text-center sm:py-3 sm:pl-4">
                                  <span
                                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-black tabular-nums sm:h-8 sm:w-8 sm:text-xs ${rankStyle}`}
                                  >
                                    {rank}
                                  </span>
                                </td>
                                <td className="py-2.5 px-1.5 sm:py-3 sm:px-3">
                                  <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
                                    <div className="shrink-0">
                                      <OrgLogo
                                        org={row.org}
                                        logos={orgLogos}
                                        size="xs"
                                      />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-1">
                                        <span className="break-words text-[11px] font-black leading-snug text-slate-900 sm:text-sm">
                                          {fullOrg(row.org)}
                                        </span>
                                        <span className="rounded-md bg-purple-50 px-1 py-0.5 text-[9px] font-extrabold text-purple-700 ring-1 ring-purple-100 sm:px-1.5 sm:text-[10px]">
                                          {shortOrg(row.org)}
                                        </span>
                                        {isExpanded ? (
                                          <ChevronUp className="h-3 w-3 shrink-0 text-purple-600 sm:h-3.5 sm:w-3.5" />
                                        ) : (
                                          <ChevronDown className="h-3 w-3 shrink-0 text-slate-400 sm:h-3.5 sm:w-3.5" />
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-0.5 text-center tabular-nums sm:py-3 sm:px-1.5">
                                  {row.gold > 0 ? (
                                    <span className="inline-flex min-w-[22px] items-center justify-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-black text-amber-900 ring-1 ring-amber-300/80 sm:min-w-[28px] sm:px-2 sm:text-sm">
                                      {row.gold}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-slate-300 sm:text-xs">
                                      0
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-0.5 text-center tabular-nums sm:py-3 sm:px-1.5">
                                  {row.silver > 0 ? (
                                    <span className="inline-flex min-w-[22px] items-center justify-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-black text-slate-800 ring-1 ring-slate-300/80 sm:min-w-[28px] sm:px-2 sm:text-sm">
                                      {row.silver}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-slate-300 sm:text-xs">
                                      0
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-0.5 text-center tabular-nums sm:py-3 sm:px-1.5">
                                  {row.bronze > 0 ? (
                                    <span className="inline-flex min-w-[22px] items-center justify-center rounded-full bg-orange-100 px-1.5 py-0.5 text-[11px] font-black text-orange-900 ring-1 ring-orange-300/80 sm:min-w-[28px] sm:px-2 sm:text-sm">
                                      {row.bronze}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-slate-300 sm:text-xs">
                                      0
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 pr-2 pl-0.5 text-center tabular-nums sm:py-3 sm:pr-4 sm:pl-1.5">
                                  <span className="inline-flex min-w-[26px] items-center justify-center rounded-full bg-slate-900 px-1.5 py-0.5 text-[11px] font-black text-amber-300 shadow-2xs sm:min-w-[32px] sm:px-2.5 sm:text-sm">
                                    {row.total}
                                  </span>
                                </td>
                              </tr>
                              {isExpanded && details.length > 0 && (
                                <tr
                                  key={`${row.org}-details`}
                                  className="bg-[#fffdf5]"
                                >
                                  <td colSpan={6} className="px-3 py-3 sm:px-6">
                                    <div className="rounded-2xl border border-amber-200/80 bg-white p-3 shadow-2xs">
                                      <p className="mb-2 text-[11px] font-black text-purple-900">
                                        รายละเอียดเหรียญรางวัลของ {fullOrg(row.org)} ({shortOrg(row.org)})
                                      </p>
                                      <div className="space-y-1.5">
                                        {details.map((d, di) => (
                                          <div
                                            key={`${d.categoryId}-${d.tier}-${di}`}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                                          >
                                            <div className="flex flex-wrap items-center gap-2">
                                              <span className="text-sm">
                                                {d.tier === "gold"
                                                  ? "🥇"
                                                  : d.tier === "silver"
                                                  ? "🥈"
                                                  : "🥉"}
                                              </span>
                                              <span className="rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                                                {d.categoryShort}
                                              </span>
                                              <span className="font-bold text-slate-700">
                                                {d.categoryFull}
                                              </span>
                                              <span className="font-black text-slate-900">
                                                · {d.entryName}
                                              </span>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                selectPodium(d.categoryId);
                                              }}
                                              className="rounded-lg border border-purple-200 bg-purple-50 px-2 py-1 text-[10px] font-extrabold text-purple-800 hover:bg-purple-100"
                                            >
                                              ดูโพเดียม →
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-[#f3e4b2] bg-[#fffbeb]/80 text-[11px] font-black text-slate-800 sm:text-sm">
                          <td colSpan={2} className="py-2.5 pr-1.5 pl-2 text-right sm:py-3 sm:pr-2 sm:pl-4">
                            รวมทั้งหมด
                          </td>
                          <td className="py-2.5 px-0.5 text-center text-amber-800 tabular-nums sm:py-3 sm:px-1.5">
                            {medalTally.reduce((s, r) => s + r.gold, 0)}
                          </td>
                          <td className="py-2.5 px-0.5 text-center text-slate-700 tabular-nums sm:py-3 sm:px-1.5">
                            {medalTally.reduce((s, r) => s + r.silver, 0)}
                          </td>
                          <td className="py-2.5 px-0.5 text-center text-orange-800 tabular-nums sm:py-3 sm:px-1.5">
                            {medalTally.reduce((s, r) => s + r.bronze, 0)}
                          </td>
                          <td className="py-2.5 pr-2 pl-0.5 text-center text-purple-900 tabular-nums sm:py-3 sm:pr-4 sm:pl-1.5">
                            {medalTally.reduce((s, r) => s + r.total, 0)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            </section>
          ) : selection === "HALL_OF_FAME" ? (
            /* HALL OF FAME (คลังประวัติย้อนหลังรายปี) */
            <section className="space-y-4">
              <div className="relative overflow-hidden rounded-[24px] border-2 border-[#f4e2a4] bg-gradient-to-r from-[#fffbeb] via-[#fef6d6] to-[#fdeca8]/75 px-4 py-4 sm:px-6">
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-amber-300 shadow">
                      <History className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-900 sm:text-xl">
                        Hall of Fame · คลังประวัติทำเนียบแชมป์รายปี
                      </h2>
                      <p className="text-xs font-semibold text-slate-600">
                        บันทึกประวัติผู้ชนะเลิศและตารางเหรียญย้อนหลังในแต่ละปีการศึกษา
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-black text-amber-300">
                    {Math.max(1, tournaments.length)} ฤดูกาล
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                {(tournaments.length > 0
                  ? tournaments
                  : [
                      {
                        id: "cmu-2569",
                        name: "การแข่งขันกีฬาแบดมินตันบุคลากร มหาวิทยาลัยเชียงใหม่ ประจำปี 2569",
                        season: "2569",
                        status: "active" as const,
                        teamDates: [],
                        pairDates: [],
                        createdAt: new Date().toISOString(),
                      },
                    ]
                ).map((t) => {
                  const isCurrent = t.status === "active";
                  const champs =
                    isCurrent
                      ? podiums
                          .filter((p) => p.gold)
                          .map((p) => ({
                            category: p.meta.shortName,
                            winner: p.gold!.name,
                            org: p.gold!.org,
                          }))
                      : t.summary?.champions ?? [];

                  return (
                    <div
                      key={t.id}
                      className="min-w-0 overflow-hidden rounded-[24px] border border-[#efe2b8] bg-white p-3.5 shadow-sm sm:p-5"
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-black text-amber-300">
                              ปี {t.season}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                isCurrent
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {isCurrent ? "รายการปัจจุบัน" : "ประวัติย้อนหลัง (Archived)"}
                            </span>
                          </div>
                          <h3 className="mt-1 text-sm font-black text-slate-900 sm:text-base">
                            {t.name}
                          </h3>
                        </div>
                        {isCurrent && (
                          <button
                            type="button"
                            onClick={() => selectPodium("MEDAL_TALLY")}
                            className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
                          >
                            ดูตารางเหรียญรวม →
                          </button>
                        )}
                      </div>

                      {champs.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          ยังไม่มีข้อมูลทำเนียบแชมป์สำหรับรายการนี้
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {champs.map((ch) => (
                            <div
                              key={`${t.id}-${ch.category}`}
                              className="flex min-w-0 max-w-full items-center gap-2.5 overflow-hidden rounded-2xl border border-amber-200/70 bg-[#fffdf5] p-2.5"
                            >
                              <OrgLogo org={ch.org} logos={orgLogos} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                                    {ch.category}
                                  </span>
                                  <span className="text-[10px] font-extrabold text-amber-700">
                                    🥇 ชนะเลิศ
                                  </span>
                                </div>
                                <div className="mt-0.5 truncate text-xs font-black text-slate-900">
                                  {ch.winner}
                                </div>
                                <div className="truncate text-[10px] font-semibold text-slate-500">
                                  {fullOrg(ch.org)} ({shortOrg(ch.org)})
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : selection === "ALL_SUMMARY" ? (
            /* ALL-CATEGORIES SUMMARY VIEW (1st-4th Org Logo + Org Short Name ONLY) */
            <section className="space-y-4">
              <div className="relative overflow-hidden rounded-[24px] border-2 border-[#f4e2a4] bg-gradient-to-r from-[#fffbeb] via-[#fef6d6] to-[#fdeca8]/75 px-4 py-4 sm:px-6">
                <div
                  className="pointer-events-none absolute inset-0 opacity-25"
                  style={{
                    backgroundImage:
                      "radial-gradient(#d97706 1px, transparent 1px)",
                    backgroundSize: "18px 18px",
                  }}
                  aria-hidden="true"
                />
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-amber-300 shadow">
                      <LayoutGrid className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-900 sm:text-xl">
                        สรุปรวมสแตนโพเดียมทุกประเภทการแข่งขัน
                      </h2>
                      <p className="text-xs font-semibold text-slate-600">
                        แสดงอันดับ 1–4 (โลโก้และชื่อหน่วยงาน) ครบทั้ง {CATEGORIES.length} ประเภท · คลิกที่สแตนเพื่อดูรายละเอียดแต่ละประเภท
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShuttlecockSvg className="hidden h-9 w-9 sm:block" />
                    <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-black text-amber-300 shadow-sm">
                      ตัดสินผลแล้ว {decidedCount} / {CATEGORIES.length}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {podiums.map((p) => (
                  <CompactSummaryPodiumCard
                    key={p.meta.id}
                    data={p}
                    orgLogos={orgLogos}
                    orgNames={orgNames}
                    orgShorts={orgShorts}
                    onSelect={() => selectPodium(p.meta.id)}
                  />
                ))}
              </div>
            </section>
          ) : active ? (
            /* SINGLE-CATEGORY ARCADE PODIUM + MEDALISTS ROSTER */
            <>
              {/* TOP PODIUM ARENA */}
              <section className="relative overflow-hidden rounded-[24px] border-2 border-[#f4e2a4] bg-gradient-to-b from-[#fffbeb] via-[#fef6d6] to-[#fdeca8]/75 px-3 pt-4 pb-0 shadow-inner sm:px-6 sm:pt-5">
                {/* Subtle Arcade Dot Grid Texture */}
                <div
                  className="pointer-events-none absolute inset-0 opacity-35"
                  style={{
                    backgroundImage:
                      "radial-gradient(#d97706 1px, transparent 1px)",
                    backgroundSize: "18px 18px",
                  }}
                  aria-hidden="true"
                />

                {/* Floating Badminton & Arcade Gimmicks */}
                <div
                  className="pointer-events-none absolute top-14 left-3 hidden opacity-85 sm:block"
                  style={{ transform: "rotate(-18deg)" }}
                  aria-hidden="true"
                >
                  <ShuttlecockSvg className="h-11 w-11 drop-shadow-sm" />
                </div>
                <div
                  className="pointer-events-none absolute top-14 right-4 hidden opacity-85 sm:block"
                  style={{ transform: "rotate(14deg)" }}
                  aria-hidden="true"
                >
                  <CrossedRacketsSvg className="h-12 w-12 drop-shadow-sm" />
                </div>
                <div
                  className="pointer-events-none absolute bottom-10 left-8 hidden opacity-45 md:block"
                  style={{ transform: "rotate(25deg)" }}
                  aria-hidden="true"
                >
                  <Sparkles className="h-6 w-6 text-amber-500" />
                </div>
                <div
                  className="pointer-events-none absolute bottom-14 right-10 hidden opacity-45 md:block"
                  style={{ transform: "rotate(-22deg)" }}
                  aria-hidden="true"
                >
                  <ShuttlecockSvg className="h-8 w-8" />
                </div>

                {/* Arena Top Bar: Full Category Title + Champion Pill */}
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-black tracking-wide text-amber-300 shadow-sm">
                      <Gamepad2 className="h-3.5 w-3.5 text-amber-400" />
                      {active.meta.shortName}
                    </span>
                    <h2 className="text-base font-black text-slate-900 sm:text-xl">
                      {active.fullTitle}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    {active.gold ? (
                      <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-white/95 py-1 pr-3 pl-1.5 shadow-sm">
                        <OrgLogo
                          org={active.gold.org}
                          logos={orgLogos}
                          size="sm"
                        />
                        <div className="leading-tight">
                          <div className="max-w-[160px] truncate text-[11px] font-black text-slate-900">
                            {active.gold.name}
                          </div>
                          <div className="text-[10px] font-extrabold text-amber-700">
                            CHAMPION · {active.finalScore ?? "1ST"}
                          </div>
                        </div>
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 text-xs">
                          🥇
                        </span>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-white/90 px-3 py-1 text-xs font-extrabold text-amber-800 shadow-2xs">
                        {active.status === "in_progress"
                          ? "⚡ กำลังแข่งขัน"
                          : "⏳ รอผลการแข่งขัน"}
                      </span>
                    )}
                    {onJumpToBracket && (
                      <button
                        type="button"
                        onClick={() => onJumpToBracket(active.meta.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow-2xs transition hover:border-purple-300 hover:text-purple-700"
                      >
                        <GitBranch className="h-3 w-3" />
                        <span className="hidden sm:inline">สายแข่ง</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 3-PILLAR CYLINDRICAL ARCADE PODIUM STAGE (2nd | 1st | 3rd & 4th Joint) */}
                <div
                  key={`stage-${active.meta.id}-${ribbonBurstKey}`}
                  className="relative z-10 mx-auto mt-6 flex w-full max-w-[660px] items-end justify-center gap-2.5 overflow-hidden pt-2 sm:mt-8 sm:gap-5"
                >
                  {/* LEFT: 2nd Place (Silver) */}
                  <div
                    className={`flex min-w-0 flex-1 flex-col items-center ${
                      active.silver ? "opacity-100" : "opacity-65"
                    }`}
                  >
                    <div className="arcade-logo-bounce arcade-delay-2 mb-3 flex w-full flex-col items-center text-center">
                      <div className="relative mb-1.5">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-slate-300 bg-white p-1 shadow-md sm:h-16 sm:w-16">
                          {active.silver ? (
                            <OrgLogo
                              org={active.silver.org}
                              logos={orgLogos}
                              size="md"
                            />
                          ) : (
                            <span className="text-lg font-black text-slate-300">
                              ?
                            </span>
                          )}
                        </div>
                        <span className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-xs shadow">
                          🥈
                        </span>
                      </div>
                      <div
                        className="w-full truncate px-1 text-xs font-black text-slate-900 sm:text-sm"
                        title={
                          active.silver
                            ? `${active.silver.name} (${fullOrg(active.silver.org)})`
                            : "รอผลการแข่งขัน"
                        }
                      >
                        {active.silver ? active.silver.name : "รอผลการแข่งขัน"}
                      </div>
                      <span className="mt-1 inline-block whitespace-nowrap rounded-full bg-slate-900 px-2 py-0.5 text-[9.5px] font-black tracking-wide text-slate-100 shadow sm:px-2.5 sm:text-[11px]">
                        {active.silver
                          ? `2ND · ${shortOrg(active.silver.org)}`
                          : "2ND · SILVER"}
                      </span>
                    </div>

                    <div className="arcade-pillar-rise arcade-pillar-2 relative flex w-full flex-col items-center">
                      <div className="arcade-medal-pop arcade-delay-2 -mb-5 z-10 drop-shadow-md">
                        <ArcadeMedalSvg
                          variant="silver"
                          className="h-11 w-11 sm:h-13 sm:w-13"
                        />
                      </div>
                      <div
                        className="relative flex h-[110px] w-full flex-col items-center justify-end rounded-t-[26px] border-x-2 border-t-4 border-white/85 pb-3 shadow-lg sm:h-[132px]"
                        style={{
                          background:
                            "linear-gradient(90deg, #facc15 0%, #fef08a 30%, #fde047 65%, #eab308 100%)",
                        }}
                      >
                        <div className="pointer-events-none absolute top-1.5 h-3.5 w-[86%] rounded-full border border-white/75 bg-white/35" />
                        <span className="whitespace-nowrap rounded-full bg-white/85 px-2 py-0.5 text-[9.5px] font-black text-slate-700 shadow-2xs sm:px-2.5 sm:text-[11px]">
                          เหรียญเงิน
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* CENTER: 1st Place (Gold, Tallest) */}
                  <div
                    className={`flex min-w-0 flex-[1.16] flex-col items-center ${
                      active.gold ? "opacity-100" : "opacity-65"
                    }`}
                  >
                    <div className="arcade-logo-bounce arcade-delay-1 mb-3 flex w-full flex-col items-center text-center">
                      <Crown
                        className="mb-0.5 h-6 w-6 drop-shadow sm:h-7 sm:w-7"
                        style={{ color: "#D97706", fill: "#FDE047" }}
                        aria-hidden="true"
                      />
                      <div className="relative mb-1.5">
                        <div className="flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-amber-400 bg-white p-1 shadow-lg ring-4 ring-amber-200/70 sm:h-20 sm:w-20">
                          {active.gold ? (
                            <OrgLogo
                              org={active.gold.org}
                              logos={orgLogos}
                              size="md"
                            />
                          ) : (
                            <span className="text-xl font-black text-amber-300">
                              ?
                            </span>
                          )}
                        </div>
                        <span className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-amber-400 text-sm shadow">
                          🥇
                        </span>
                      </div>
                      <div
                        className="w-full truncate px-1 text-sm font-black text-slate-900 sm:text-base"
                        title={
                          active.gold
                            ? `${active.gold.name} (${fullOrg(active.gold.org)})`
                            : "รอผลการแข่งขัน"
                        }
                      >
                        {active.gold ? active.gold.name : "รอผลการแข่งขัน"}
                      </div>
                      <span className="mt-1 inline-block whitespace-nowrap rounded-full bg-slate-900 px-2 py-0.5 text-[9.5px] font-black tracking-wide text-amber-300 shadow sm:px-3 sm:text-[11px]">
                        {active.gold
                          ? `1ST · ${shortOrg(active.gold.org)}${
                              active.finalScore ? ` (${active.finalScore})` : ""
                            }`
                          : "1ST · GOLD"}
                      </span>
                    </div>

                    <div className="arcade-pillar-rise arcade-pillar-1 relative flex w-full flex-col items-center">
                      <div className="arcade-medal-pop arcade-delay-1 -mb-5 z-10 drop-shadow-md">
                        <ArcadeMedalSvg
                          variant="gold"
                          className="h-12 w-12 sm:h-14 sm:w-14"
                        />
                      </div>
                      <div
                        className="relative flex h-[142px] w-full flex-col items-center justify-end rounded-t-[28px] border-x-2 border-t-4 border-white/90 pb-3.5 shadow-xl sm:h-[168px]"
                        style={{
                          background:
                            "linear-gradient(90deg, #f59e0b 0%, #fef08a 28%, #facc15 62%, #d97706 100%)",
                        }}
                      >
                        <div className="pointer-events-none absolute top-1.5 h-4 w-[86%] rounded-full border border-white/80 bg-white/40" />
                        <span className="whitespace-nowrap rounded-full bg-amber-950/90 px-2.5 py-0.5 text-[9.5px] font-black text-amber-200 shadow sm:px-3 sm:text-xs">
                          <span className="sm:hidden">เหรียญทอง</span>
                          <span className="hidden sm:inline">ชนะเลิศ · เหรียญทอง</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: 3rd & 4th Joint (Bronze — Shared Podium!) */}
                  <div
                    className={`flex min-w-0 flex-[1.1] flex-col items-center ${
                      active.bronze.length > 0 ? "opacity-100" : "opacity-65"
                    }`}
                  >
                    <div className="arcade-logo-bounce arcade-delay-3 mb-3 flex w-full flex-col items-center text-center">
                      <div className="mb-1.5 flex items-center justify-center -space-x-2.5">
                        {active.bronze.length > 0 ? (
                          active.bronze.map((slot, idx) => (
                            <div
                              key={`${slot.name}-${idx}`}
                              className="relative flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-orange-300 bg-white p-0.5 shadow-md sm:h-14 sm:w-14"
                              title={`${slot.name} (${fullOrg(slot.org)})`}
                            >
                              <OrgLogo
                                org={slot.org}
                                logos={orgLogos}
                                size="sm"
                              />
                            </div>
                          ))
                        ) : (
                          <>
                            <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-orange-300 bg-white/80 text-xs font-black text-orange-400">
                              3
                            </div>
                            <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-orange-300 bg-white/80 text-xs font-black text-orange-400">
                              4
                            </div>
                          </>
                        )}
                      </div>

                      {active.bronze.length > 0 ? (
                        <div className="w-full space-y-0.5 px-1">
                          {active.bronze.map((slot, idx) => (
                            <div
                              key={`${slot.name}-lbl-${idx}`}
                              className="truncate text-[11px] font-black leading-tight text-slate-900 sm:text-xs"
                              title={`${slot.name} (${fullOrg(slot.org)})`}
                            >
                              {slot.name}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-xs font-black text-slate-400">
                          รอผลรอบรองฯ (2 รางวัล)
                        </div>
                      )}

                      <span className="mt-1 inline-block whitespace-nowrap rounded-full bg-slate-900 px-2 py-0.5 text-[9px] font-black tracking-wide text-orange-200 shadow sm:px-2.5 sm:text-[11px]">
                        <span className="sm:hidden">3RD–4TH</span>
                        <span className="hidden sm:inline">3RD &amp; 4TH · BRONZE</span>
                      </span>
                    </div>

                    <div className="arcade-pillar-rise arcade-pillar-3 relative flex w-full flex-col items-center">
                      <div className="arcade-medal-pop arcade-delay-3 -mb-5 z-10 drop-shadow-md">
                        <ArcadeMedalSvg
                          variant="bronze"
                          className="h-11 w-11 sm:h-13 sm:w-13"
                        />
                      </div>
                      <div
                        className="relative flex h-[92px] w-full flex-col items-center justify-end rounded-t-[26px] border-x-2 border-t-4 border-white/85 pb-2.5 shadow-lg sm:h-[108px]"
                        style={{
                          background:
                            "linear-gradient(90deg, #facc15 0%, #fef08a 30%, #fde047 65%, #eab308 100%)",
                        }}
                      >
                        <div className="pointer-events-none absolute top-1.5 h-3.5 w-[86%] rounded-full border border-white/75 bg-white/35" />
                        <span className="whitespace-nowrap rounded-full bg-orange-100/95 px-1.5 py-0.5 text-[9px] font-black text-orange-900 shadow-2xs sm:px-2 sm:text-[10px]">
                          เหรียญทองแดงร่วม
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* BOTTOM MEDALISTS LIST (ONLY 1st–4th Medal Winners!) */}
              <section className="rounded-[24px] border border-[#efe2b8] bg-white/95 p-3 shadow-sm sm:p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-purple-700" />
                    <h3 className="text-sm font-black text-slate-900 sm:text-base">
                      {active.meta.isTeam
                        ? `ทีมที่ได้รับเหรียญรางวัล · ${active.meta.shortName}`
                        : `รายชื่อนักกีฬาที่ได้รับเหรียญรางวัล · ${active.meta.shortName}`}
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500">
                    เฉพาะอันดับ 1–4 ที่ได้รับเหรียญรางวัล
                  </span>
                </div>

                {active.medalRows.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-amber-200 bg-[#fffdf5] py-8 text-center">
                    <ShuttlecockSvg className="h-10 w-10 opacity-70" />
                    <p className="text-sm font-bold text-slate-600">
                      ยังไม่มีผู้ได้รับเหรียญรางวัลสำหรับ {active.fullTitle}
                    </p>
                    <p className="text-xs text-slate-400">
                      เมื่อจบรอบรองชนะเลิศและรอบชิงชนะเลิศ รายชื่อผู้ได้รับเหรียญจะแสดงที่นี่อัตโนมัติ
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {active.medalRows.map((row, idx) => {
                      const rowKey = `${active.meta.id}-${row.rankLabel}-${row.slot.name}-${idx}`;
                      // Individual/doubles/open: exact competing athlete names from this match slot
                      // TEAM: no per-player roster yet (do not pull athletes from other categories!)
                      const athletes = getCompetingAthletes(
                        row.slot,
                        active.meta.isTeam
                      );

                      const rankBadgeStyle =
                        row.tier === "gold"
                          ? "border-amber-400 bg-amber-100 text-amber-900"
                          : row.tier === "silver"
                          ? "border-slate-300 bg-slate-100 text-slate-700"
                          : "border-orange-300 bg-orange-100 text-orange-900";

                      const rowBg =
                        row.tier === "gold"
                          ? "border-amber-200/90 bg-gradient-to-r from-[#fffbeb] via-white to-white"
                          : row.tier === "silver"
                          ? "border-slate-200 bg-white"
                          : "border-orange-200/80 bg-gradient-to-r from-[#fff7ed]/60 via-white to-white";

                      return (
                        <div
                          key={rowKey}
                          className={`rounded-2xl border p-3 transition hover:shadow-sm ${rowBg}`}
                        >
                          <div className="flex flex-wrap items-center gap-3">
                            {/* Rank Circle */}
                            <div
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-black tabular-nums ${rankBadgeStyle}`}
                            >
                              {row.rankLabel}
                            </div>

                            {/* Org Avatar + Team/Pair Name */}
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <OrgLogo
                                org={row.slot.org}
                                logos={orgLogos}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-sm font-black text-slate-900">
                                    {row.slot.name}
                                  </span>
                                  <span className="rounded-md bg-purple-50 px-1.5 py-0.5 text-[10px] font-extrabold text-purple-700">
                                    {shortOrg(row.slot.org)}
                                  </span>
                                </div>
                                <div className="truncate text-[11px] font-medium text-slate-500">
                                  {fullOrg(row.slot.org)}
                                </div>
                              </div>
                            </div>

                            {/* Center Award Tier Badge */}
                            <div className="hidden items-center gap-1.5 text-xs font-extrabold text-slate-700 md:flex">
                              <span>
                                {row.tier === "gold"
                                  ? "🥇"
                                  : row.tier === "silver"
                                  ? "🥈"
                                  : "🥉"}
                              </span>
                              <span>{row.awardTitle}</span>
                            </div>

                            {/* Right Score Pill */}
                            <div className="ml-auto text-right">
                              <span className="inline-block rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-black tracking-wide text-amber-300 tabular-nums">
                                {row.scoreBadge}
                              </span>
                              {row.detailNote && (
                                <div className="mt-0.5 text-[10px] font-semibold text-slate-500">
                                  {row.detailNote}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Mobile Award Tier Line */}
                          <div className="mt-1.5 flex items-center gap-1.5 pl-11 text-[11px] font-extrabold text-slate-600 md:hidden">
                            <span>
                              {row.tier === "gold"
                                ? "🥇"
                                : row.tier === "silver"
                                ? "🥈"
                                : "🥉"}
                            </span>
                            <span>{row.awardTitle}</span>
                          </div>

                          {/* Actual Competing Athletes (TEAM roster by teamCode, or Individual / Doubles / Open pair names) */}
                          {athletes.length > 0 && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-11">
                              <span className="text-[10px] font-extrabold text-slate-400">
                                {active.meta.isTeam
                                  ? `รายชื่อนักกีฬาในทีม (${athletes.length} คน):`
                                  : "นักกีฬาที่ลงแข่ง:"}
                              </span>
                              {athletes.map((name) => (
                                <span
                                  key={name}
                                  className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-800"
                                >
                                  {name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>

        {/* RIGHT COLUMN: Category Selector Card + All-Categories Summary Option (Desktop only; mobile uses sticky top bar) */}
        <aside className="hidden flex-col justify-between rounded-[24px] border-2 border-[#f2e5bd] bg-white p-4 shadow-sm lg:flex">
          <div>
            {/* Top Emblem Header */}
            <div className="flex flex-col items-center border-b border-slate-100 pb-4 text-center">
              <div className="relative flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-purple-50 shadow-sm">
                <CrossedRacketsSvg className="h-12 w-12" />
                <span className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-amber-300 shadow">
                  <Trophy className="h-3.5 w-3.5" />
                </span>
              </div>
              <h3 className="mt-2.5 text-base font-black text-slate-900">
                เลือกประเภทประกาศรางวัล
              </h3>
              <p className="mt-0.5 text-xs font-semibold text-slate-500">
                CMU Badminton Arcade · ตัดสินแล้ว {decidedCount}/{CATEGORIES.length} ประเภท
              </p>
            </div>

            {/* Category Selector Stepper Cards */}
            <div className="relative mt-3.5 space-y-2">
              <div
                className="pointer-events-none absolute top-5 bottom-5 left-[22px] border-l-2 border-dashed border-amber-200"
                aria-hidden="true"
              />

              {/* Dedicated Menu: Medal Tally by Organization */}
              <button
                type="button"
                onClick={() => selectPodium("MEDAL_TALLY")}
                className={`relative flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                  selection === "MEDAL_TALLY"
                    ? "border-amber-500 bg-gradient-to-r from-amber-50 via-[#fffbeb] to-orange-50/70 shadow-sm ring-2 ring-amber-300/80"
                    : "border-amber-200/80 bg-amber-50/40 hover:border-amber-400 hover:bg-amber-50/80"
                }`}
              >
                <div
                  className={`z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-2xs ${
                    selection === "MEDAL_TALLY"
                      ? "border-slate-900 bg-slate-900 text-amber-300"
                      : "border-amber-300 bg-white text-amber-700"
                  }`}
                >
                  <Award className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-black text-amber-950">
                    ตารางสรุปเหรียญรางวัล
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-amber-700">
                    {medalTally.length > 0
                      ? `นำอันดับ 1: ${shortOrg(medalTally[0].org)} (${medalTally[0].gold} ทอง · รวม ${medalTally[0].total})`
                      : "ตารางรวมเหรียญทอง / เงิน / ทองแดง"}
                  </div>
                </div>
                {selection === "MEDAL_TALLY" && (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500 ring-4 ring-amber-200" />
                )}
              </button>

              {/* Dedicated Menu: All-Categories Podium Summary */}
              <button
                type="button"
                onClick={() => selectPodium("ALL_SUMMARY")}
                className={`relative flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                  selection === "ALL_SUMMARY"
                    ? "border-purple-500 bg-gradient-to-r from-purple-50 via-[#fffbeb] to-amber-50/70 shadow-sm ring-2 ring-purple-200"
                    : "border-purple-200/80 bg-purple-50/40 hover:border-purple-400 hover:bg-purple-50/80"
                }`}
              >
                <div
                  className={`z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-2xs ${
                    selection === "ALL_SUMMARY"
                      ? "border-purple-700 bg-purple-700 text-amber-300"
                      : "border-purple-300 bg-white text-purple-700"
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-black text-purple-950">
                    สรุปรวมโพเดียมทุกประเภท
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-purple-700">
                    สแตนอันดับ 1–4 ครบทั้ง {CATEGORIES.length} ประเภท
                  </div>
                </div>
                {selection === "ALL_SUMMARY" && (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-purple-600 ring-4 ring-purple-200" />
                )}
              </button>

              {/* Dedicated Menu: Hall of Fame */}
              <button
                type="button"
                onClick={() => selectPodium("HALL_OF_FAME")}
                className={`relative flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                  selection === "HALL_OF_FAME"
                    ? "border-slate-900 bg-slate-50 shadow-sm ring-2 ring-slate-200"
                    : "border-slate-200/80 bg-white hover:border-slate-400"
                }`}
              >
                <div
                  className={`z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-2xs ${
                    selection === "HALL_OF_FAME"
                      ? "border-slate-900 bg-slate-900 text-amber-300"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <History className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-black text-slate-900">
                    Hall of Fame (ประวัติรายปี)
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-slate-500">
                    ทำเนียบแชมป์ย้อนหลัง ({Math.max(1, tournaments.length)} ปี)
                  </div>
                </div>
                {selection === "HALL_OF_FAME" && (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-900 ring-4 ring-slate-200" />
                )}
              </button>

              {podiums.map((p) => {
                const isSelected = selection === p.meta.id;
                const isDecided = p.status === "decided";

                return (
                  <button
                    key={p.meta.id}
                    type="button"
                    onClick={() => selectPodium(p.meta.id)}
                    className={`relative flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                      isSelected
                        ? "border-amber-400 bg-gradient-to-r from-[#fffbeb] to-[#fef3c7]/60 shadow-sm ring-2 ring-amber-200/80"
                        : "border-slate-100 bg-slate-50/60 hover:border-amber-200 hover:bg-[#fffdf5]"
                    }`}
                  >
                    <div
                      className={`z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-[10px] font-black shadow-2xs ${
                        isSelected
                          ? "border-slate-900 bg-slate-900 text-amber-300"
                          : isDecided
                          ? "border-amber-300 bg-amber-100 text-amber-900"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      {p.meta.shortName}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-extrabold text-slate-900">
                        {p.fullTitle}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                        {isDecided && p.gold ? (
                          <span className="inline-flex items-center gap-1 truncate font-extrabold text-amber-700">
                            🥇 {shortOrg(p.gold.org)}
                            {p.meta.isTeam ? "" : ` · ${p.gold.name}`}
                          </span>
                        ) : p.status === "in_progress" ? (
                          <span className="font-semibold text-emerald-700">
                            ⚡ กำลังแข่งขัน
                          </span>
                        ) : (
                          <span className="font-medium text-slate-400">
                            รอผลการแข่งขัน
                          </span>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500 ring-4 ring-amber-200" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Admin-Only Export Awards Summary Box */}
          {isAdmin && (
            <div className="mt-4 rounded-2xl border border-purple-200 bg-purple-50/70 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black text-purple-950">
                <ShieldCheck className="h-3.5 w-3.5 text-purple-700" />
                Export สรุปผลรางวัลทุกประเภท (Admin)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-2.5 py-2 text-[11px] font-extrabold text-white shadow-2xs transition hover:bg-emerald-700"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                  Excel (.csv)
                </button>
                <button
                  type="button"
                  onClick={handleExportPrintPdf}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-700 px-2.5 py-2 text-[11px] font-extrabold text-white shadow-2xs transition hover:bg-purple-800"
                >
                  <Printer className="h-3.5 w-3.5 shrink-0" />
                  พิมพ์ / PDF
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  exportOfficialClosingReport(
                    matches,
                    orgNames,
                    orgShorts,
                    tournaments.find((t) => t.status === "active")?.name
                  )
                }
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-2.5 py-2 text-[11px] font-black text-slate-950 shadow-2xs transition hover:bg-amber-400"
              >
                <ClipboardList className="h-3.5 w-3.5 shrink-0" />
                รายงานปิดโครงการ (Closing Report)
              </button>
              <p className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-purple-700/80">
                <Download className="h-3 w-3 shrink-0" />
                รวมอันดับ 1–4 ครบทั้ง {CATEGORIES.length} ประเภท + ตารางเหรียญรวม
              </p>
            </div>
          )}

          {/* Bottom Arcade Badminton Gimmick Footer */}
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-amber-200/80 bg-gradient-to-r from-[#fffbeb] via-[#fef9c3]/70 to-[#f3e8ff]/60 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <ShuttlecockSvg className="h-8 w-8 shrink-0" />
              <div className="leading-tight">
                <div className="text-[11px] font-black text-slate-900">
                  ARCADE PODIUM
                </div>
                <div className="text-[10px] font-semibold text-slate-500">
                  CMU Badminton 2569
                </div>
              </div>
            </div>
            <CrossedRacketsSvg className="h-9 w-9 shrink-0" />
          </div>
        </aside>
      </div>
      </div>
    </div>
  );
}
