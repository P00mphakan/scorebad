import { CATEGORIES } from "@/lib/types";
import type { Athlete, Roster } from "@/lib/roster";

export function thaiTime(iso: string): string {
  return new Date(iso).toLocaleString("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  });
}

/** "ประเภททีม 2 · ชายคู่ ทั่วไป 3", in the usual category order. */
export function countByCategory(entries: Roster["entries"]): string {
  return CATEGORIES.flatMap((c) => {
    const n = entries.filter((e) => e.category === c.id).length;
    return n ? [`${c.name} ${n}`] : [];
  }).join(" · ");
}

export function AthletePhoto({
  athlete,
  tournamentId,
  org,
}: {
  athlete: Pick<Athlete, "id" | "photo" | "name">;
  tournamentId: string;
  org: string;
}) {
  if (!athlete.photo) {
    return (
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-500">
        ไม่มีรูป
      </span>
    );
  }
  const query = new URLSearchParams({ tournament: tournamentId, org, id: athlete.id, v: athlete.photo });
  return (
    <img
      src={`/api/roster/photo?${query}`}
      alt={`รูปของ ${athlete.name}`}
      loading="lazy"
      className="h-14 w-14 shrink-0 rounded-xl object-cover"
    />
  );
}

/** A roster that is only read: members with their details, then the categories they entered. */
export default function RosterView({ roster }: { roster: Roster }) {
  const byId = new Map(roster.athletes.map((a) => [a.id, a]));
  const nameOf = (id: string) => {
    const a = byId.get(id);
    return a ? `${a.name || "ยังไม่มีชื่อ"}${a.org === roster.org ? "" : ` (${a.org})`}` : "-";
  };
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <h3 className="text-sm font-bold">สมาชิก {roster.athletes.length} คน</h3>
        <ul className="mt-2 divide-y divide-slate-100">
          {roster.athletes.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2">
              <AthletePhoto athlete={a} tournamentId={roster.tournamentId} org={roster.org} />
              <div className="min-w-0 text-xs text-slate-600">
                <p className="text-sm font-bold text-slate-900">{nameOf(a.id)}</p>
                <p>
                  {[
                    { M: "ชาย", F: "หญิง", "": "" }[a.gender],
                    a.birthYear && `เกิด พ.ศ. ${a.birthYear}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="break-words">{[a.email, a.phone].filter(Boolean).join(" · ")}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="text-sm font-bold">รายการแข่ง {roster.entries.length} รายการ</h3>
        {CATEGORIES.map((c) => {
          const list = roster.entries.filter((e) => e.category === c.id);
          if (!list.length) return null;
          return (
            <div key={c.id} className="mt-2">
              <p className="text-xs text-slate-600">{c.name}</p>
              <ol className="list-decimal pl-5 text-sm">
                {list.map((e) => (
                  <li key={e.id}>{e.players.map(nameOf).join(c.isTeam ? ", " : " คู่กับ ")}</li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </div>
  );
}
