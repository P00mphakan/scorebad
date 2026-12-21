import { NextResponse } from "next/server";
import { getOrgFullName, hydrateMatches } from "@/lib/data";
import { checkRateLimit } from "@/lib/security";
import { readOverlaysAsync } from "@/lib/store";

export async function GET(req: Request) {
  const limited = checkRateLimit(req, "public_search", 30, 60 * 1000);
  if (limited) return limited;

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  if (q.length < 2) {
    return NextResponse.json({ query: q, count: 0, matches: [] });
  }
  const all = hydrateMatches(await readOverlaysAsync());
  const matches = all
    .filter((m) => {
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
        m.schedule?.date ?? "",
        m.schedule?.code ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 25) // Anti-scraping cap
    .map(({ updatedBy: _u, ...safe }) => safe);

  return NextResponse.json({ query: q, count: matches.length, matches });
}
