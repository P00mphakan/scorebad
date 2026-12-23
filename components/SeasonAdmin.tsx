"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import BracketTree, { formatThaiDate } from "@/components/BracketTree";
import { hydrateMatches } from "@/lib/data";
import { isByeMatch, isFullyScheduled, type Draw, type DrawEntry } from "@/lib/draw";
import type { EntryWindow } from "@/lib/roster";
import { CATEGORIES, type CategoryId, type PlaySettings, type TournamentRecord } from "@/lib/types";

const WINDOW_LABEL: Record<EntryWindow, string> = {
  unset: "ยังไม่ได้กำหนดช่วงส่งรายชื่อ",
  before: "ยังไม่ถึงเวลาเปิดรับรายชื่อ",
  open: "กำลังเปิดรับรายชื่อ",
  closed: "ปิดรับรายชื่อแล้ว",
};

/** ISO time -> "YYYY-MM-DDTHH:MM" on a Bangkok clock, for datetime-local inputs. */
function toLocalInput(iso?: string): string {
  if (!iso) return "";
  return new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 16);
}

/** "21/12/2570" -> "2027-12-21" */
function toDateInput(thai: string): string {
  const [d, m, y] = thai.split("/");
  return `${Number(y) - 543}-${m}-${d}`;
}

const INPUT =
  "h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-purple-600";
const SECONDARY =
  "rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
const PRIMARY =
  "rounded-xl bg-purple-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-50";

export default function SeasonAdmin({
  tournament,
  play,
  entryWindow,
  entries,
  entriesClosed,
  closing,
  orgs,
  draw,
  logos,
}: {
  tournament: TournamentRecord;
  play: PlaySettings;
  entryWindow: EntryWindow;
  entries: DrawEntry[];
  closing: { year: string; unfinished: number } | null; // the year in use, which opening this one closes
  entriesClosed: boolean; // for every organization, including later deadlines
  orgs: {
    code: string;
    name: string;
    status: "draft" | "submitted" | null; // null = nothing entered yet
    managers: string[];
  }[];
  draw: Draw | null;
  logos: Record<string, string>;
}) {
  const router = useRouter();
  const [name, setName] = useState(tournament.name);
  const [openAt, setOpenAt] = useState(toLocalInput(tournament.entryOpenAt));
  const [closeAt, setCloseAt] = useState(toLocalInput(tournament.entryCloseAt));
  const [closeByOrg, setCloseByOrg] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(tournament.entryCloseByOrg ?? {}).map(([org, iso]) => [org, toLocalInput(iso)])
    )
  );
  const [blocks, setBlocks] = useState(() => ({
    team: { ...play.team, dates: play.team.dates.map(toDateInput) },
    pair: { ...play.pair, dates: play.pair.dates.map(toDateInput) },
  }));
  const [seeds, setSeeds] = useState<Record<string, number>>(() => {
    const bySlot = new Map<string, number>();
    for (const m of draw?.matches ?? []) {
      for (const s of [m.slotA, m.slotB]) if (s?.seed) bySlot.set(`${m.category}:${s.name}`, s.seed);
    }
    return Object.fromEntries(
      entries.flatMap((e) => {
        const seed = bySlot.get(`${e.category}:${e.slot.name}`);
        return seed ? [[e.id, seed]] : [];
      })
    );
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submittedCount = orgs.filter((o) => o.status === "submitted").length;
  const draftOrgs = orgs.filter((o) => o.status === "draft").map((o) => o.name);
  const drawn = Boolean(draw?.matches.length);
  const matches = useMemo(() => hydrateMatches({}, draw?.matches ?? []), [draw]);
  const drawnCategories = CATEGORIES.filter((c) => matches.some((m) => m.category === c.id));
  const [category, setCategory] = useState<CategoryId | null>(null);
  const shown = drawnCategories.find((c) => c.id === category) ?? drawnCategories[0];
  const schedule = matches
    .filter((m) => m.schedule && !isByeMatch(m) && m.category === shown?.id)
    .sort(
      (a, b) =>
        toDateInput(a.schedule!.date).localeCompare(toDateInput(b.schedule!.date)) ||
        a.schedule!.orderPlay - b.schedule!.orderPlay
    );

  async function send(url: string, method: string, body: unknown): Promise<string | null> {
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) return null;
      return ((await res.json()) as { error?: string }).error ?? "ทำรายการไม่สำเร็จ";
    } catch {
      return "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้";
    }
  }

  async function run(action: () => Promise<string | null>, done: string) {
    setBusy(true);
    setMsg(null);
    const error = await action();
    setMsg(error ? { ok: false, text: error } : { ok: true, text: done });
    setBusy(false);
    if (!error) router.refresh();
  }

  const callDraw = (action: "draw" | "schedule" | "clear") =>
    send("/api/draw", "POST", {
      tournamentId: tournament.id,
      action,
      seeds:
        action === "draw"
          ? Object.fromEntries(entries.flatMap((e) => (seeds[e.id] ? [[e.id, seeds[e.id]]] : [])))
          : undefined,
      expectedVersion: draw?.version ?? 0,
    });

  function save(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      const error = await send("/api/tournaments", "PATCH", {
        id: tournament.id,
        action: "settings",
        name,
        entryOpenAt: openAt,
        entryCloseAt: closeAt,
        entryCloseByOrg: closeByOrg,
        teamDates: blocks.team.dates.filter(Boolean),
        pairDates: blocks.pair.dates.filter(Boolean),
        play: blocks,
      });
      // Existing brackets keep their pairs but follow the new dates and times
      return error ?? (drawn ? callDraw("schedule") : null);
    }, "บันทึกการตั้งค่าแล้ว");
  }

  function makeDraw() {
    const lines = [`แบ่งสายจาก ${entries.length} รายการที่ส่งแล้ว?`];
    if (drawn) lines.push("สายเดิมจะถูกสุ่มใหม่ทั้งหมด");
    if (draftOrgs.length) lines.push(`ไม่รวมคณะที่ยังไม่ได้ส่ง: ${draftOrgs.join(", ")}`);
    if (!window.confirm(lines.join("\n"))) return;
    void run(() => callDraw("draw"), "แบ่งสายและจัดเวลาแข่งแล้ว ตรวจสอบด้านล่างก่อนเปิดใช้งาน");
  }

  function clearDraw() {
    if (!window.confirm("ล้างสายแข่งทั้งหมด? หลังล้างแล้วจะแก้ไขรายชื่อได้อีกครั้ง")) return;
    void run(() => callDraw("clear"), "ล้างสายแข่งแล้ว");
  }

  async function activate() {
    const warning = closing?.unfinished
      ? `\n\nปี ${closing.year} ยังมี ${closing.unfinished} แมตช์ที่ไม่มีผล ปิดแล้วจะบันทึกผลเพิ่มไม่ได้`
      : "";
    if (
      !window.confirm(
        `เปลี่ยนทั้งเว็บไปใช้ปี ${tournament.season}?\nหน้าหลัก คะแนน และรายงานตัวจะเปลี่ยนทันที ปีที่ใช้อยู่จะเก็บเป็นสถิติ และแบ่งสายใหม่ไม่ได้อีก${warning}`
      )
    ) {
      return;
    }
    setBusy(true);
    const error = await send("/api/tournaments", "PATCH", { id: tournament.id, action: "activate" });
    if (error) {
      setMsg({ ok: false, text: error });
      setBusy(false);
    } else {
      router.push("/");
    }
  }

  const blockForm = (kind: "team" | "pair", label: string) => {
    const block = blocks[kind];
    const set = (patch: Partial<typeof block>) =>
      setBlocks((prev) => ({ ...prev, [kind]: { ...prev[kind], ...patch } }));
    return (
      <fieldset className="space-y-3">
        <legend className="text-sm font-bold">{label}</legend>
        <div className="flex flex-wrap items-center gap-2">
          {block.dates.map((d, i) => (
            <span key={i} className="flex items-center gap-1">
              <input
                type="date"
                required
                aria-label={`${label} วันที่ ${i + 1}`}
                value={d}
                onChange={(e) => set({ dates: block.dates.map((x, j) => (j === i ? e.target.value : x)) })}
                className={INPUT}
              />
              <button
                type="button"
                aria-label={`ลบ${label} วันที่ ${i + 1}`}
                onClick={() => set({ dates: block.dates.filter((_, j) => j !== i) })}
                className="rounded-lg px-2 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
              >
                ลบ
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={() => set({ dates: [...block.dates, ""] })}
            className="rounded-lg px-2 py-2 text-sm font-bold text-purple-700 hover:bg-purple-50"
          >
            เพิ่มวัน
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="grid gap-1 text-xs text-slate-600">
            คู่แรกเริ่ม
            <input type="time" required value={block.start} onChange={(e) => set({ start: e.target.value })} className={INPUT} />
          </label>
          <label className="grid gap-1 text-xs text-slate-600">
            คู่สุดท้ายเริ่ม
            <input type="time" required value={block.end} onChange={(e) => set({ end: e.target.value })} className={INPUT} />
          </label>
          <label className="grid gap-1 text-xs text-slate-600">
            นาทีต่อแมตช์
            <input type="number" required min={10} max={240} value={block.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })} className={INPUT} />
          </label>
          <label className="grid gap-1 text-xs text-slate-600">
            จำนวนสนาม
            <input type="number" required min={1} max={30} value={block.courts} onChange={(e) => set({ courts: Number(e.target.value) })} className={INPUT} />
          </label>
        </div>
      </fieldset>
    );
  };

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="border-b border-slate-200 bg-white px-4 py-3 md:px-8">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <Link
            href="/admin/year"
            aria-label="กลับหน้าปีการแข่งขัน"
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-lg font-black">ปีการแข่งขัน {tournament.season}</h1>
            <p className="text-xs text-slate-600">{WINDOW_LABEL[entryWindow]}</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
        {msg && (
          <p
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
              msg.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {msg.text}
          </p>
        )}

        <form onSubmit={save} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-4 md:p-6">
          <h2 className="text-base font-black">ช่วงส่งรายชื่อและวันแข่ง</h2>
          <label className="grid gap-1 text-xs text-slate-600">
            ชื่อรายการ
            <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs text-slate-600">
              เปิดรับรายชื่อ
              <input type="datetime-local" required value={openAt} onChange={(e) => setOpenAt(e.target.value)} className={INPUT} />
            </label>
            <label className="grid gap-1 text-xs text-slate-600">
              ปิดรับรายชื่อ
              <input type="datetime-local" required value={closeAt} onChange={(e) => setCloseAt(e.target.value)} className={INPUT} />
            </label>
          </div>
          <p className="text-sm text-slate-600">
            ปฏิทินแสดงเป็นปี ค.ศ. ({tournament.season} = {Number(tournament.season) - 543})
          </p>
          <details>
            <summary className="cursor-pointer text-sm font-bold text-purple-700">
              สถานะและเวลาปิดรับรายคณะ (ส่งแล้ว {submittedCount} จาก {orgs.length})
            </summary>
            <p className="mt-2 text-sm text-slate-600">
              เว้นเวลาว่างไว้เพื่อใช้เวลาปิดรับปกติ ใส่เฉพาะคณะที่ขยายเวลาให้ แล้วกดบันทึกการตั้งค่า
            </p>
            <ul className="mt-2 divide-y divide-slate-100">
              {orgs.map((o) => (
                <li key={o.code} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-sm">
                  <div className="min-w-0 flex-1 basis-60">
                    <p>
                      {o.name} <span className="text-slate-600">({o.code})</span>
                    </p>
                    <p className={`text-xs ${o.managers.length ? "text-slate-600" : "text-amber-800"}`}>
                      {o.managers.length ? `ผู้จัดการทีม: ${o.managers.join(", ")}` : "ยังไม่มีผู้จัดการทีม"}
                    </p>
                  </div>
                  <span
                    className={`w-24 text-xs font-bold ${
                      o.status === "submitted" ? "text-emerald-700" : "text-slate-600"
                    }`}
                  >
                    {o.status === "submitted" ? "ส่งแล้ว" : o.status === "draft" ? "กำลังกรอก" : "ยังไม่เริ่ม"}
                  </span>
                  <input
                    type="datetime-local"
                    aria-label={`เวลาปิดรับเฉพาะ ${o.name}`}
                    value={closeByOrg[o.code] ?? ""}
                    onChange={(e) => setCloseByOrg((prev) => ({ ...prev, [o.code]: e.target.value }))}
                    className={INPUT}
                  />
                </li>
              ))}
            </ul>
            <Link href="/admin/users" className="mt-2 inline-block text-sm font-bold text-purple-700 hover:underline">
              กำหนดผู้จัดการทีม
            </Link>
          </details>
          {blockForm("team", "วันแข่งประเภททีม")}
          {blockForm("pair", "วันแข่งประเภทคู่")}
          <button type="submit" disabled={busy} className={PRIMARY}>
            บันทึกการตั้งค่า
          </button>
        </form>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 md:p-6">
          <div>
            <h2 className="text-base font-black">แบ่งสาย</h2>
            <p className="mt-1 text-sm text-slate-600">
              ส่งแล้ว {submittedCount} หน่วยงาน {entries.length} รายการ
              {draftOrgs.length > 0 && ` · ยังไม่ได้ส่ง: ${draftOrgs.join(", ")}`}{" "}
              <Link href="/admin/rosters" className="font-bold text-purple-700 hover:underline">
                ดูรายชื่อ
              </Link>
            </p>
          </div>

          {entries.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-bold text-purple-700">
                กำหนดมือวาง ({Object.keys(seeds).length})
              </summary>
              <p className="mt-2 text-sm text-slate-600">
                ใส่อันดับ 1–16 เฉพาะรายการที่เป็นมือวาง มือวางจะได้บายก่อนและไม่เจอกันรอบแรก
              </p>
              <div className="mt-3 grid gap-5 md:grid-cols-2">
                {CATEGORIES.map((c) => {
                  const list = entries.filter((e) => e.category === c.id);
                  if (!list.length) return null;
                  return (
                    <div key={c.id}>
                      <h3 className="text-sm font-bold">
                        {c.name} ({list.length})
                      </h3>
                      <ul className="mt-1 divide-y divide-slate-100">
                        {list.map((e) => (
                          <li key={e.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                            <span>
                              {e.slot.name} <span className="text-slate-600">({e.slot.org})</span>
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={16}
                              aria-label={`มือวาง ${c.name} ${e.slot.name}`}
                              value={seeds[e.id] ?? ""}
                              onChange={(ev) => {
                                const { [e.id]: _old, ...rest } = seeds;
                                const rank = Number(ev.target.value);
                                setSeeds(rank ? { ...rest, [e.id]: rank } : rest);
                              }}
                              className="h-9 w-16 rounded-lg border border-slate-200 px-2 text-center text-sm"
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </details>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy || !entriesClosed || entries.length === 0}
              onClick={makeDraw}
              className={drawn ? SECONDARY : PRIMARY}
            >
              {drawn ? "สุ่มแบ่งสายใหม่" : "แบ่งสายและจัดเวลา"}
            </button>
            {drawn && (
              <button type="button" disabled={busy} onClick={clearDraw} className={SECONDARY}>
                ล้างสาย
              </button>
            )}
            {!entriesClosed && (
              <span className="text-sm text-slate-600">แบ่งสายได้หลังปิดรับรายชื่อครบทุกคณะ</span>
            )}
          </div>

          {[...(draw?.warnings ?? []), ...(draw?.scheduleWarnings ?? [])].map((w) => (
            <p key={w} className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {w}
            </p>
          ))}
        </section>

        {shown && (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-black">ตรวจสายและเวลาแข่ง</h2>
              <button
                type="button"
                disabled={busy || !isFullyScheduled(draw?.matches ?? [])}
                onClick={activate}
                className={PRIMARY}
              >
                เปิดใช้งานปี {tournament.season}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {drawnCategories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={c.id === shown.id}
                  onClick={() => setCategory(c.id)}
                  className={`rounded-xl px-3 py-2 text-sm font-bold ${
                    c.id === shown.id
                      ? "bg-purple-700 text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <BracketTree
              matches={matches.filter((m) => m.category === shown.id)}
              isTeam={shown.isTeam}
              logos={logos}
              onSelectMatch={() => {}}
            />
            <details>
              <summary className="cursor-pointer text-sm font-bold text-purple-700">
                เวลาแข่ง {shown.name} ({schedule.length} แมตช์)
              </summary>
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {schedule.map((m) => (
                  <li key={m.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>
                      {m.round} #{m.matchNumber}
                      {m.teamA && m.teamB && ` · ${m.teamA.name} พบ ${m.teamB.name}`}
                    </span>
                    <span className="text-slate-600">
                      {formatThaiDate(m.schedule!.date)} {m.schedule!.time}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </section>
        )}
      </div>
    </main>
  );
}
