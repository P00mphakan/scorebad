import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { mergeOrgMaps } from "@/lib/orgs";
import { loadMatches, loadPublicSeason } from "@/lib/season";
import { seasonStats, slotOrgs } from "@/lib/stats";
import { readOrgOverrides } from "@/lib/store";
import type { BracketSlot } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "สถิติการแข่งขัน | CMU Badminton" };

const TH = "px-3 py-2 text-left font-bold";
const NUM = "px-3 py-2 text-right tabular-nums";

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const view = await loadPublicSeason((await searchParams).year);
  if (!view) redirect("/stats");
  const { tournament } = view.season;
  const [matches, overrides] = await Promise.all([loadMatches(view.season), readOrgOverrides()]);
  const { categories, orgs } = seasonStats(matches);
  const { names, shortNames } = mergeOrgMaps(overrides);
  const total = categories.reduce((n, c) => n + c.matches, 0);
  const finished = categories.reduce((n, c) => n + c.finished, 0);
  const teams = categories.find((c) => c.category.isTeam)?.entries ?? 0;
  const pairs = categories.reduce((n, c) => n + (c.category.isTeam ? 0 : c.entries), 0);

  const place = (slot: BracketSlot) => (
    <>
      <span className="block">{slot.name}</span>
      <span className="block text-xs text-slate-600">
        {slotOrgs(slot).map((o) => names[o] ?? o).join(" และ ")}
      </span>
    </>
  );

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="border-b border-slate-200 bg-white px-4 py-3 md:px-8">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <Link
            href={`/?year=${tournament.season}`}
            aria-label="กลับหน้าหลัก"
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-lg font-black">สถิติการแข่งขันปี {tournament.season}</h1>
            <p className="text-xs text-slate-600">{tournament.name}</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
        {view.years.length > 1 && (
          <nav aria-label="ปีการแข่งขัน" className="flex flex-wrap gap-2 text-sm">
            {view.years.map((y) => (
              <Link
                key={y}
                href={`/stats?year=${y}`}
                aria-current={y === tournament.season ? "page" : undefined}
                className={`rounded-xl px-3 py-1.5 font-bold ${
                  y === tournament.season
                    ? "bg-purple-700 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {y}
              </Link>
            ))}
          </nav>
        )}

        <p className="text-sm text-slate-700">
          {orgs.length} หน่วยงาน · {teams} ทีม · {pairs} คู่ · แข่งจบ {finished} จาก {total} แมตช์
          {tournament.status === "active" && finished < total && (
            <span className="block text-slate-600">ยังแข่งไม่จบ ตัวเลขเปลี่ยนตามผลที่บันทึกล่าสุด</span>
          )}
        </p>

        <section className="rounded-2xl border border-slate-200 bg-white">
          <h2 className="px-4 py-4 text-base font-black md:px-5">ผลแต่ละประเภท</h2>
          <ul className="divide-y divide-slate-100 border-t border-slate-200">
            {categories.map((c) => (
              <li key={c.category.id} className="grid gap-3 p-4 md:grid-cols-4 md:px-5">
                <div>
                  <h3 className="text-sm font-bold">{c.category.name}</h3>
                  <p className="text-xs text-slate-600">
                    {c.entries} {c.category.isTeam ? "ทีม" : "คู่"} · แข่งจบ {c.finished} จาก {c.matches} แมตช์
                  </p>
                </div>
                {c.champion ? (
                  <dl className="grid gap-3 text-sm md:col-span-3 md:grid-cols-3">
                    <div>
                      <dt className="text-xs font-bold text-amber-800">ชนะเลิศ</dt>
                      <dd className="font-bold">{place(c.champion)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold text-slate-600">รองชนะเลิศ</dt>
                      <dd>{c.runnerUp && place(c.runnerUp)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold text-slate-600">อันดับ 3 ร่วม</dt>
                      <dd className="space-y-2">
                        {c.thirds.map((s) => (
                          <div key={s.name}>{place(s)}</div>
                        ))}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-sm text-slate-600 md:col-span-3">ยังไม่มีผลรอบชิงชนะเลิศ</p>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="px-4 py-4 md:px-5">
            <h2 className="text-base font-black">สรุปรายหน่วยงาน</h2>
            <p className="mt-1 text-sm text-slate-600">
              คู่ Open ที่มาจากสองหน่วยงาน นับให้ทั้งสองหน่วยงาน
            </p>
          </div>
          <div className="overflow-x-auto border-t border-slate-200">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-xs text-slate-600">
                <tr>
                  <th scope="col" className={`${TH} md:pl-5`}>หน่วยงาน</th>
                  {["ชนะเลิศ", "รองชนะเลิศ", "อันดับ 3", "ส่งแข่ง", "ลงแข่ง", "ชนะ"].map((h) => (
                    <th key={h} scope="col" className={`${TH} text-right`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orgs.map((o) => (
                  <tr key={o.org}>
                    <th scope="row" className="px-3 py-2 text-left font-semibold md:pl-5">
                      {names[o.org] ?? o.org}{" "}
                      <span className="font-normal text-slate-600">({shortNames[o.org] ?? o.org})</span>
                    </th>
                    <td className={`${NUM} font-bold`}>{o.gold}</td>
                    <td className={NUM}>{o.silver}</td>
                    <td className={NUM}>{o.bronze}</td>
                    <td className={NUM}>{o.entries}</td>
                    <td className={NUM}>{o.played}</td>
                    <td className={NUM}>{o.won}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
