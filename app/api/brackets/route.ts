import { NextResponse } from "next/server";
import { loadMatches, loadSeason } from "@/lib/season";
import { CATEGORIES, type CategoryId } from "@/lib/types";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = (searchParams.get("category") ?? "TEAM") as CategoryId;
  const meta = CATEGORIES.find((c) => c.id === category);
  if (!meta) {
    return NextResponse.json({ error: "ไม่พบประเภทการแข่งขัน" }, { status: 404 });
  }
  const all = await loadMatches(await loadSeason());
  const matches = all.filter((m) => m.category === category);
  return NextResponse.json({ category: meta, matches });
}
