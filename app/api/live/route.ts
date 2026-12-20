import { NextResponse } from "next/server";
import { hydrateMatches } from "@/lib/data";
import { readOverlaysAsync } from "@/lib/store";
import { TOURNAMENT_COURTS } from "@/lib/types";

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
