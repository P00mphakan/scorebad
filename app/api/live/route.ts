import { NextResponse } from "next/server";
import { hydrateMatches } from "@/lib/data";
import { readOverlaysAsync } from "@/lib/store";
import { TOURNAMENT_COURTS, type HydratedMatch } from "@/lib/types";

function sortKey(m: HydratedMatch): number {
  const date = m.schedule?.date;
  if (!date) return Number.MAX_SAFE_INTEGER;
  const [dd, mm, yyyy] = date.split("/").map(Number);
  const timeClean = (m.schedule?.time ?? "00.00").replace(/[^\d.]/g, "");
  const [hh, min] = timeClean.split(".").map((n) => Number(n || 0));
  return (
    (yyyy || 9999) * 100000000 +
    (mm || 0) * 1000000 +
    (dd || 0) * 10000 +
    (hh || 0) * 100 +
    (min || 0)
  );
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const courtParam = searchParams.get("court");
  const all = hydrateMatches(await readOverlaysAsync());
  const playable = all.filter((m) => m.status !== "bye");

  const courts = courtParam
    ? [Number(courtParam)].filter((n) => !Number.isNaN(n))
    : [...TOURNAMENT_COURTS];

  const byCourt = courts.map((court) => {
    const live = playable.filter((m) => m.court === court && m.status === "live");
    const finished = playable
      .filter((m) => m.court === court && m.status === "finished")
      .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
      .slice(0, 5);
    const next = playable
      .filter((m) => m.court === court && m.status === "pending")
      .sort((a, b) => {
        const ka = sortKey(a);
        const kb = sortKey(b);
        if (ka !== kb) return ka - kb;
        return (a.schedule?.orderPlay ?? 999) - (b.schedule?.orderPlay ?? 999);
      })
      .slice(0, 5);
    return { court, live, finished, next };
  });

  const allLive = playable.filter((m) => m.status === "live");
  const recentFinished = playable
    .filter((m) => m.status === "finished")
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
    .slice(0, 10);

  return NextResponse.json({
    updatedAt: new Date().toISOString(),
    courts: byCourt,
    allLive,
    recentFinished,
  });
}
