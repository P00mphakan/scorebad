import type { BaseMatchDef, BracketSlot, MatchSchedule } from "../types";

const bye: BracketSlot = { name: "Bye", org: "-", isBye: true };
const slot = (name: string, org: string, seed?: number): BracketSlot => ({
  name,
  org,
  ...(seed ? { seed } : {}),
});

// Schedule lookup from PDF pages 10-13
const TEAM_SCHEDULES: Record<number, MatchSchedule> = {
  // Day1 — 14/12/2569
  3: { date: "14/12/2569", day: "Day1", orderPlay: 1, time: "18.00น", code: "Day1-1-18.00น" },
  4: { date: "14/12/2569", day: "Day1", orderPlay: 2, time: "18.00น", code: "Day1-2-18.00น" },
  36: { date: "14/12/2569", day: "Day1", orderPlay: 3, time: "18.00น", code: "Day1-3-18.00น" },
  15: { date: "14/12/2569", day: "Day1", orderPlay: 4, time: "18.00น", code: "Day1-4-18.00น" },
  37: { date: "14/12/2569", day: "Day1", orderPlay: 5, time: "19.00น", code: "Day1-5-19.00น" },
  22: { date: "14/12/2569", day: "Day1", orderPlay: 6, time: "19.00น", code: "Day1-6-19.00น" },
  30: { date: "14/12/2569", day: "Day1", orderPlay: 7, time: "19.00น", code: "Day1-7-19.00น" },
  45: { date: "14/12/2569", day: "Day1", orderPlay: 8, time: "19.00น", code: "Day1-8-19.00น" },
  18: { date: "14/12/2569", day: "Day1", orderPlay: 9, time: "20.00น", code: "Day1-9-20.00น" },
  6: { date: "14/12/2569", day: "Day1", orderPlay: 10, time: "20.00น", code: "Day1-10-20.00น" },
  44: { date: "14/12/2569", day: "Day1", orderPlay: 11, time: "20.00น", code: "Day1-11-20.00น" },
  // Day2 — 17/12/2569
  33: { date: "17/12/2569", day: "Day2", orderPlay: 1, time: "18.00น", code: "Day2-1-18.00น" },
  34: { date: "17/12/2569", day: "Day2", orderPlay: 2, time: "18.00น", code: "Day2-2-18.00น" },
  35: { date: "17/12/2569", day: "Day2", orderPlay: 3, time: "18.00น", code: "Day2-3-18.00น" },
  38: { date: "17/12/2569", day: "Day2", orderPlay: 4, time: "18.00น", code: "Day2-4-18.00น" },
  39: { date: "17/12/2569", day: "Day2", orderPlay: 5, time: "19.00น", code: "Day2-5-19.00น" },
  40: { date: "17/12/2569", day: "Day2", orderPlay: 6, time: "19.00น", code: "Day2-6-19.00น" },
  41: { date: "17/12/2569", day: "Day2", orderPlay: 7, time: "19.00น", code: "Day2-7-19.00น" },
  42: { date: "17/12/2569", day: "Day2", orderPlay: 8, time: "19.00น", code: "Day2-8-19.00น" },
  43: { date: "17/12/2569", day: "Day2", orderPlay: 9, time: "20.00น", code: "Day2-9-20.00น" },
  46: { date: "17/12/2569", day: "Day2", orderPlay: 10, time: "20.00น", code: "Day2-10-20.00น" },
  47: { date: "17/12/2569", day: "Day2", orderPlay: 11, time: "20.00น", code: "Day2-11-20.00น" },
  48: { date: "17/12/2569", day: "Day2", orderPlay: 12, time: "20.00น", code: "Day2-12-20.00น" },
  // Day3 — 18/12/2569
  49: { date: "18/12/2569", day: "Day3", orderPlay: 1, time: "18.00น", code: "Day3-1-18.00น" },
  50: { date: "18/12/2569", day: "Day3", orderPlay: 2, time: "18.00น", code: "Day3-2-18.00น" },
  51: { date: "18/12/2569", day: "Day3", orderPlay: 3, time: "18.00น", code: "Day3-3-18.00น" },
  52: { date: "18/12/2569", day: "Day3", orderPlay: 4, time: "18.00น", code: "Day3-4-18.00น" },
  53: { date: "18/12/2569", day: "Day3", orderPlay: 5, time: "19.00น", code: "Day3-5-19.00น" },
  54: { date: "18/12/2569", day: "Day3", orderPlay: 6, time: "19.00น", code: "Day3-6-19.00น" },
  55: { date: "18/12/2569", day: "Day3", orderPlay: 7, time: "19.00น", code: "Day3-7-19.00น" },
  56: { date: "18/12/2569", day: "Day3", orderPlay: 8, time: "19.00น", code: "Day3-8-19.00น" },
  57: { date: "18/12/2569", day: "Day3", orderPlay: 9, time: "19.30น", code: "Day3-9-19.30น" },
  58: { date: "18/12/2569", day: "Day3", orderPlay: 10, time: "19.30น", code: "Day3-10-19.30น" },
  59: { date: "18/12/2569", day: "Day3", orderPlay: 11, time: "20.30น", code: "Day3-11-20.30น" },
  60: { date: "18/12/2569", day: "Day3", orderPlay: 12, time: "20.30น", code: "Day3-12-20.30น" },
  // Day4 — 19/12/2569
  61: { date: "19/12/2569", day: "Day4", orderPlay: 1, time: "10.00น", code: "Day4-1-10.00น" },
  62: { date: "19/12/2569", day: "Day4", orderPlay: 2, time: "10.00น", code: "Day4-2-10.00น" },
  63: { date: "19/12/2569", day: "Day4", orderPlay: 3, time: "12.30น", code: "Day4-3-12.30น" },
};

// First round R64 entries verbatim from PDF page 1
const TEAM_R64: [number, BracketSlot, BracketSlot][] = [
  // Left half
  [1, slot("PHARX_1", "PHARX", 1), bye],
  [2, slot("CAMT_2", "CAMT"), bye],
  [3, slot("DENT_2", "DENT"), slot("SOC_1", "SOC")],
  [4, slot("ITSC", "ITSC"), slot("HUMAN_2", "HUMAN")],
  [5, slot("OOU_2", "OOU"), bye],
  [6, slot("FOFA", "FOFA"), slot("MIdS", "MIdS")],
  [7, slot("VetMed", "VetMed"), bye],
  [8, slot("RIHES_2", "RIHES"), bye],
  [9, slot("CMUBS", "CMUBS"), bye],
  [10, slot("LI", "LI"), bye],
  [11, slot("STeP_1", "STeP"), bye],
  [12, slot("SCI_1", "SCI"), bye],
  [13, slot("AGRI_2", "AGRI"), bye],
  [14, slot("ENG_1", "ENG"), bye],
  [15, slot("EDU_2", "EDU"), slot("DENT_1", "DENT")],
  [16, slot("AMS_1", "AMS", 3), bye],
  // Right half
  [17, slot("OOU_1", "OOU", 4), bye],
  [18, slot("LE", "LE"), slot("RIHES_1", "RIHES")],
  [19, slot("AGRI_1", "AGRI"), bye],
  [20, slot("SCI_2", "SCI"), bye],
  [21, slot("ICDI", "ICDI"), bye],
  [22, slot("AGRO", "AGRO"), slot("SOC_2", "SOC")],
  [23, slot("STeP_2", "STeP"), bye],
  [24, slot("AMS_2", "AMS"), bye],
  [25, slot("FON", "FON"), bye],
  [26, slot("PHARX_2", "PHARX"), bye],
  [27, slot("CAMT_1", "CAMT"), bye],
  [28, slot("ECON", "ECON"), bye],
  [29, slot("EDU_1", "EDU"), bye],
  [30, slot("HUMAN_1", "HUMAN"), slot("ENG_2", "ENG")],
  [31, slot("ARCH", "ARCH"), bye],
  [32, slot("MED", "MED", 2), bye],
];

function buildBracketMatches(): BaseMatchDef[] {
  const matches: BaseMatchDef[] = [];
  const rounds: { count: number; start: number; label: string; roundIndex: number; nextStart?: number }[] = [
    { count: 32, start: 1, label: "รอบ 64 ทีม", roundIndex: 0, nextStart: 33 },
    { count: 16, start: 33, label: "รอบ 32 ทีม", roundIndex: 1, nextStart: 49 },
    { count: 8, start: 49, label: "รอบ 16 ทีม", roundIndex: 2, nextStart: 57 },
    { count: 4, start: 57, label: "รอบ 8 ทีม", roundIndex: 3, nextStart: 61 },
    { count: 2, start: 61, label: "รอบรองชนะเลิศ", roundIndex: 4, nextStart: 63 },
    { count: 1, start: 63, label: "รอบชิงชนะเลิศ", roundIndex: 5 },
  ];

  const r64Map = new Map(TEAM_R64.map(([n, a, b]) => [n, { a, b }]));

  for (const r of rounds) {
    for (let i = 0; i < r.count; i++) {
      const num = r.start + i;
      const entry = r.roundIndex === 0 ? r64Map.get(num) : undefined;
      const nextNum = r.nextStart ? r.nextStart + Math.floor(i / 2) : undefined;
      matches.push({
        id: `TEAM#${num}`,
        category: "TEAM",
        matchNumber: num,
        round: r.label,
        roundIndex: r.roundIndex,
        ...(entry ? { slotA: entry.a, slotB: entry.b } : {}),
        ...(nextNum ? { nextMatchId: `TEAM#${nextNum}`, nextSlot: i % 2 === 0 ? "A" : "B" } : {}),
        ...(TEAM_SCHEDULES[num] ? { schedule: TEAM_SCHEDULES[num] } : {}),
      });
    }
  }
  return matches;
}

export const TEAM_MATCHES: BaseMatchDef[] = buildBracketMatches();
