import { getTeamRosterByTeamCode } from "@/lib/data/rosters";
import {
  CATEGORIES,
  type BracketSlot,
  type CategoryId,
  type CategoryMeta,
  type HydratedMatch,
} from "@/lib/types";

export const FULL_CATEGORY_TITLES: Record<CategoryId, string> = {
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

export type MedalRow = {
  rankLabel: string;
  tier: "gold" | "silver" | "bronze";
  slot: BracketSlot;
  awardTitle: string;
  scoreBadge: string;
  detailNote?: string;
};

export type CategoryPodiumData = {
  meta: CategoryMeta;
  fullTitle: string;
  gold: BracketSlot | null;
  silver: BracketSlot | null;
  bronze: BracketSlot[];
  finalScore: string | null;
  medalRows: MedalRow[];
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

export function computeCategoryPodium(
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

export function computeAllPodiums(matches: HydratedMatch[]): CategoryPodiumData[] {
  return CATEGORIES.map((meta) => computeCategoryPodium(meta, matches));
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

function computeMedalTally(podiums: CategoryPodiumData[]) {
  const map = new Map<
    string,
    { org: string; gold: number; silver: number; bronze: number; total: number }
  >();
  const add = (org: string, kind: "gold" | "silver" | "bronze") => {
    if (!org || org === "-") return;
    const key = org.toUpperCase();
    const cur = map.get(key) ?? { org, gold: 0, silver: 0, bronze: 0, total: 0 };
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
}

export function exportPodiumCsv(
  matches: HydratedMatch[],
  orgNames: Record<string, string>,
  orgShorts: Record<string, string>
) {
  const podiums = computeAllPodiums(matches);
  const medalTally = computeMedalTally(podiums);
  const shortOrg = (org: string) => orgShorts[org] ?? org;
  const fullOrg = (org: string) =>
    orgNames[org] ?? orgNames[org.toUpperCase()] ?? org;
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
      [
        "หน่วยงาน (ย่อ)",
        "หน่วยงาน (เต็ม)",
        "เหรียญทอง",
        "เหรียญเงิน",
        "เหรียญทองแดง",
        "รวมทั้งหมด",
      ]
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

export function exportPodiumPrintPdf(
  matches: HydratedMatch[],
  orgNames: Record<string, string>,
  orgShorts: Record<string, string>
) {
  const podiums = computeAllPodiums(matches);
  const medalTally = computeMedalTally(podiums);
  const decidedCount = podiums.filter((p) => p.status === "decided").length;
  const shortOrg = (org: string) => orgShorts[org] ?? org;
  const fullOrg = (org: string) =>
    orgNames[org] ?? orgNames[org.toUpperCase()] ?? org;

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

/**
 * Official Closing Report (รายงานปิดโครงการอย่างเป็นทางการ สำหรับผู้บริหาร มช.)
 */
export function exportOfficialClosingReport(
  matches: HydratedMatch[],
  orgNames: Record<string, string>,
  orgShorts: Record<string, string>,
  tournamentName = "การแข่งขันกีฬาแบดมินตันบุคลากร มหาวิทยาลัยเชียงใหม่ ประจำปี 2569"
) {
  const podiums = computeAllPodiums(matches);
  const medalTally = computeMedalTally(podiums);
  const playable = matches.filter((m) => m.status !== "bye");
  const finished = playable.filter((m) => m.status === "finished");
  const orgSet = new Set<string>();
  const athleteSet = new Set<string>();
  for (const m of matches) {
    if (m.roundIndex !== 0) continue;
    for (const s of [m.slotA, m.slotB]) {
      if (!s || s.isBye) continue;
      if (s.org && s.org !== "-") orgSet.add(s.org.toUpperCase());
      if (m.category === "OPEN" && s.name) {
        for (const pm of s.name.matchAll(/\(([A-Za-z0-9_]+)\)/g)) {
          if (pm[1]) orgSet.add(pm[1].toUpperCase());
        }
      }
      if (m.category !== "TEAM" && s.name) {
        for (const raw of s.name.split("-")) {
          const clean = raw.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim().toLowerCase();
          if (clean.length >= 2) athleteSet.add(clean);
        }
      }
    }
  }

  const shortOrg = (org: string) => orgShorts[org] ?? org;
  const fullOrg = (org: string) =>
    orgNames[org] ?? orgNames[org.toUpperCase()] ?? org;
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const win = window.open("", "_blank", "width=1100,height=800");
  if (!win) {
    alert("กรุณาอนุญาต Pop-up เพื่อเปิดรายงานปิดโครงการ");
    return;
  }

  const nowThai = new Intl.DateTimeFormat("th-TH", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date());

  const totalGold = medalTally.reduce((s, r) => s + r.gold, 0);
  const totalSilver = medalTally.reduce((s, r) => s + r.silver, 0);
  const totalBronze = medalTally.reduce((s, r) => s + r.bronze, 0);
  const totalAll = medalTally.reduce((s, r) => s + r.total, 0);

  const tallyHtml = medalTally
    .map(
      (t, i) => `
      <tr>
        <td style="text-align:center;font-weight:800;">${i + 1}</td>
        <td><strong>${esc(fullOrg(t.org))}</strong> <span style="color:#6d28d9;font-weight:700;">(${esc(shortOrg(t.org))})</span></td>
        <td style="text-align:center;font-weight:800;color:#b45309;">${t.gold}</td>
        <td style="text-align:center;font-weight:800;color:#475569;">${t.silver}</td>
        <td style="text-align:center;font-weight:800;color:#c2410c;">${t.bronze}</td>
        <td style="text-align:center;font-weight:900;">${t.total}</td>
      </tr>`
    )
    .join("");

  const categoriesHtml = podiums
    .map((p) => {
      const renderSlot = (slot: BracketSlot | null) => {
        if (!slot) return `<span style="color:#94a3b8;">-</span>`;
        const members = p.meta.isTeam ? getTeamRosterByTeamCode(slot.name) : [];
        const memberHtml =
          members.length > 0
            ? `<div style="margin-top:3px;font-size:10px;color:#475569;">สมาชิก: ${esc(members.join(", "))}</div>`
            : "";
        return `<div><strong>${esc(slot.name)}</strong> <span style="font-size:11px;color:#6d28d9;">(${esc(shortOrg(slot.org))})</span>${memberHtml}</div>`;
      };
      const bronzeHtml =
        p.bronze.length > 0
          ? p.bronze.map((b) => `<div style="margin-bottom:4px;">${renderSlot(b)}</div>`).join("")
          : `<span style="color:#94a3b8;">-</span>`;
      return `
      <tr>
        <td><strong>${esc(p.meta.shortName)}</strong><br/><span style="font-size:11px;color:#475569;">${esc(p.fullTitle)}</span></td>
        <td>${renderSlot(p.gold)}</td>
        <td>${renderSlot(p.silver)}</td>
        <td>${bronzeHtml}</td>
        <td style="text-align:center;font-weight:700;">${esc(p.finalScore ?? "-")}</td>
      </tr>`;
    })
    .join("");

  win.document.open();
  win.document.write(`<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>รายงานปิดโครงการ · ${esc(tournamentName)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Sarabun", "Noto Sans Thai", sans-serif; color: #0f172a; margin: 0; padding: 20px; }
    .hero { border-bottom: 3px solid #4c1d95; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; }
    .hero h1 { margin: 0; font-size: 20px; color: #1e1640; }
    .hero p { margin: 4px 0 0; font-size: 12px; color: #475569; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; background: #faf8ff; }
    .kpi .num { font-size: 22px; font-weight: 900; color: #4c1d95; }
    .kpi .lbl { font-size: 11px; color: #475569; margin-top: 2px; }
    h2 { font-size: 15px; margin: 18px 0 8px; color: #4c1d95; border-left: 4px solid #f59e0b; padding-left: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; vertical-align: top; text-align: left; }
    th { background: #f3e8ff; color: #3b0764; font-weight: 800; }
    tr:nth-child(even) td { background: #fafafa; }
    .no-print { margin-bottom: 14px; }
    .btn { background: #4c1d95; color: #fff; border: none; border-radius: 8px; padding: 9px 18px; font-weight: 700; cursor: pointer; font-size: 13px; }
    .sign { display: grid; grid-template-columns: repeat(2, 1fr); gap: 40px; margin-top: 28px; text-align: center; font-size: 12px; }
    @media print { .no-print { display: none; } body { padding: 0; } .page-break { page-break-before: always; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn" onclick="window.print()">🖨️ พิมพ์ / บันทึก PDF รายงานปิดโครงการ</button>
  </div>
  <div class="hero">
    <div>
      <h1>รายงานสรุปผลการแข่งขัน (Official Closing Report)</h1>
      <p>${esc(tournamentName)}</p>
    </div>
    <div style="text-align:right;font-size:11px;color:#475569;">
      <div>ออกรายงานเมื่อ: ${esc(nowThai)}</div>
      <div>ระบบจัดการแข่งขัน CMU Badminton</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="num">${orgSet.size}</div><div class="lbl">หน่วยงาน / คณะที่เข้าร่วม</div></div>
    <div class="kpi"><div class="num">${athleteSet.size}</div><div class="lbl">นักกีฬาที่เข้าร่วม (ไม่ซ้ำชื่อ)</div></div>
    <div class="kpi"><div class="num">${finished.length} / ${playable.length}</div><div class="lbl">แมตช์ที่แข่งขันเสร็จสิ้น</div></div>
    <div class="kpi"><div class="num">${CATEGORIES.length} ประเภท</div><div class="lbl">เหรียญรางวัลรวม ${totalAll} เหรียญ</div></div>
  </div>

  <h2>1. ตารางสรุปเหรียญรางวัลรวมตามหน่วยงาน</h2>
  <table>
    <thead>
      <tr>
        <th style="width:7%;text-align:center;">อันดับ</th>
        <th>หน่วยงาน / คณะ</th>
        <th style="width:11%;text-align:center;">🥇 ทอง</th>
        <th style="width:11%;text-align:center;">🥈 เงิน</th>
        <th style="width:11%;text-align:center;">🥉 ทองแดง</th>
        <th style="width:11%;text-align:center;">รวม</th>
      </tr>
    </thead>
    <tbody>${tallyHtml}</tbody>
    <tfoot>
      <tr style="background:#fffbeb;font-weight:900;">
        <td colspan="2" style="text-align:right;">รวมทั้งหมด</td>
        <td style="text-align:center;color:#b45309;">${totalGold}</td>
        <td style="text-align:center;color:#475569;">${totalSilver}</td>
        <td style="text-align:center;color:#c2410c;">${totalBronze}</td>
        <td style="text-align:center;color:#4c1d95;">${totalAll}</td>
      </tr>
    </tfoot>
  </table>

  <div class="page-break"></div>
  <h2>2. ทำเนียบผู้ได้รับเหรียญรางวัลแยกตามประเภท (อันดับ 1–4 ครบทั้ง ${CATEGORIES.length} ประเภท)</h2>
  <table>
    <thead>
      <tr>
        <th style="width:17%;">ประเภทการแข่งขัน</th>
        <th style="width:24%;">🥇 ชนะเลิศอันดับ 1 (เหรียญทอง)</th>
        <th style="width:24%;">🥈 ชนะเลิศอันดับ 2 (เหรียญเงิน)</th>
        <th style="width:26%;">🥉 อันดับ 3 และ 4 ร่วม (เหรียญทองแดง)</th>
        <th style="width:9%;text-align:center;">ผลรอบชิง</th>
      </tr>
    </thead>
    <tbody>${categoriesHtml}</tbody>
  </table>

  <div class="sign">
    <div>
      <p>ลงชื่อ ...........................................................</p>
      <p>( ........................................................... )</p>
      <p>ประธานคณะกรรมการจัดการแข่งขัน</p>
    </div>
    <div>
      <p>ลงชื่อ ...........................................................</p>
      <p>( ........................................................... )</p>
      <p>ผู้บันทึกและตรวจสอบผลการแข่งขัน</p>
    </div>
  </div>
</body>
</html>`);
  win.document.close();
}
