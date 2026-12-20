import { NextResponse } from "next/server";
import { hydrateMatches } from "@/lib/data";
import { readOverlaysAsync } from "@/lib/store";
import { CATEGORIES, type CategoryId } from "@/lib/types";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = (searchParams.get("category") ?? "TEAM") as CategoryId;
  const meta = CATEGORIES.find((c) => c.id === category);
  if (!meta) {
    return NextResponse.json({ error: "ไม่พบประเภทการแข่งขัน" }, { status: 404 });
  }
  const all = hydrateMatches(await readOverlaysAsync());
  const matches = all.filter((m) => m.category === category);
  return NextResponse.json({ category: meta, matches });
}
