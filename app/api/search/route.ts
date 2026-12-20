import { NextResponse } from "next/server";
import { getOrgFullName, hydrateMatches } from "@/lib/data";
import { readOverlaysAsync } from "@/lib/store";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  if (!q) {
    return NextResponse.json({ query: "", matches: [] });
  }
  const all = hydrateMatches(await readOverlaysAsync());
  const matches = all.filter((m) => {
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
  });
  return NextResponse.json({ query: q, count: matches.length, matches });
}
