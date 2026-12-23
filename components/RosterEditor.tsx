"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Camera, Lock, Plus, Trash2 } from "lucide-react";
import RosterView, { AthletePhoto, countByCategory, thaiTime } from "@/components/RosterView";
import {
  categoryRule,
  isReopened,
  MAX_TEAMS,
  mayPlay,
  rosterProblems,
  TEAM_SIZE,
  type Athlete,
  type EntryWindow,
  type Roster,
  type RosterEntry,
} from "@/lib/roster";
import { CATEGORIES, ORG_OPTIONS, type CategoryId, type CategoryMeta } from "@/lib/types";

const FIELD =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-purple-600";
const ADD =
  "inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
const REMOVE = "shrink-0 rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700";

function newAthleteId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Shrinks a photo to a small JPEG, which also drops the location a phone may have stored in it. */
async function shrinkPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

/** The manager's entry form for a year being prepared: members first, then the categories they enter. */
export default function RosterEditor({
  tournament,
  org,
  orgName,
  representative,
  initialRoster,
  entryWindow,
  drawn,
}: {
  tournament: { id: string; season: string; entryOpenAt?: string; deadline?: string };
  org: string;
  orgName: string;
  representative: string;
  initialRoster: Roster | null;
  entryWindow: EntryWindow;
  drawn: boolean; // brackets are already made, so names are final
}) {
  const [roster, setRoster] = useState(initialRoster);
  const [athletes, setAthletes] = useState<Athlete[]>(initialRoster?.athletes ?? []);
  const [entries, setEntries] = useState<RosterEntry[]>(initialRoster?.entries ?? []);
  const [category, setCategory] = useState<CategoryId>("TEAM");
  const [dirty, setDirty] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const nextId = useRef(0);
  const { season } = tournament;
  const submitted = roster?.status === "submitted";
  const editable =
    !submitted && !drawn && (entryWindow === "open" || (entryWindow === "closed" && isReopened(roster)));

  const problems = rosterProblems({ athletes, entries }, org, season);
  const problemOf = (id: string) =>
    showProblems && problems.find((p) => p.id === id) ? (
      <p className="text-xs font-semibold text-rose-700">{problems.find((p) => p.id === id)!.text}</p>
    ) : null;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function statusText(): string {
    if (submitted) {
      return `ส่งรายชื่อแล้วเมื่อ ${thaiTime(roster.submittedAt!)} โดย ${roster.submittedByName} หากต้องแก้ไขกรุณาติดต่อ Admin`;
    }
    if (drawn) return "แบ่งสายแล้ว หน่วยงานนี้ไม่ได้ส่งรายชื่อ";
    if (entryWindow === "unset") return "ยังไม่ได้กำหนดช่วงส่งรายชื่อ";
    if (entryWindow === "before") return `เริ่มส่งรายชื่อได้ ${thaiTime(tournament.entryOpenAt!)}`;
    if (entryWindow === "closed") {
      return editable
        ? "Admin ปลดล็อกให้แก้ไขแล้ว กรุณากดส่งใหม่เมื่อแก้เสร็จ"
        : "ปิดรับรายชื่อแล้ว รายชื่อนี้ไม่ได้ส่ง หากต้องการส่งกรุณาติดต่อ Admin";
    }
    return `แก้ไขได้จนกว่าจะกดส่ง ปิดรับ ${thaiTime(tournament.deadline!)}`;
  }

  function touched() {
    setDirty(true);
    setMsg(null);
  }

  function setAthlete(id: string, patch: Partial<Athlete>) {
    setAthletes((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    touched();
  }

  function addAthlete() {
    setAthletes((prev) => [
      ...prev,
      { id: newAthleteId(), name: "", gender: "", birthYear: null, email: "", phone: "", org },
    ]);
    touched();
  }

  function removeAthlete(a: Athlete) {
    const used = entries.filter((e) => e.players.includes(a.id)).length;
    if (used && !window.confirm(`${a.name || "สมาชิกคนนี้"} อยู่ใน ${used} รายการแข่ง ลบออกทั้งหมด?`)) return;
    setAthletes((prev) => prev.filter((x) => x.id !== a.id));
    setEntries((prev) =>
      prev.map((e) => ({
        ...e,
        players:
          e.category === "TEAM"
            ? e.players.filter((p) => p !== a.id)
            : e.players.map((p) => (p === a.id ? "" : p)),
      }))
    );
    touched();
  }

  function setPlayers(id: string, players: string[]) {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, players } : e)));
    touched();
  }

  function addEntry() {
    setEntries((prev) => [
      ...prev,
      { id: `new-${nextId.current++}`, category, players: category === "TEAM" ? [] : ["", ""] },
    ]);
    touched();
  }

  async function post(url: string, method: string, body: unknown) {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { roster?: Roster; photo?: string; error?: string };
    return res.ok ? data : { error: data.error ?? "ทำรายการไม่สำเร็จ" };
  }

  async function addPhoto(id: string, file: File | undefined) {
    if (!file) return;
    setBusy(`photo-${id}`);
    setMsg(null);
    try {
      const data = await shrinkPhoto(file).catch(() => null);
      const result = data
        ? await post("/api/roster/photo", "POST", { tournamentId: tournament.id, athleteId: id, data })
        : { error: "เปิดไฟล์รูปนี้ไม่ได้ กรุณาใช้ไฟล์ JPG หรือ PNG" };
      if ("photo" in result && result.photo) setAthlete(id, { photo: result.photo });
      else setMsg({ ok: false, text: result.error ?? "เพิ่มรูปไม่สำเร็จ" });
    } catch {
      setMsg({ ok: false, text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ รูปยังไม่ถูกบันทึก" });
    } finally {
      setBusy(null);
    }
  }

  async function save(submit: boolean) {
    if (submit) {
      setShowProblems(true);
      if (problems.length > 0) {
        setMsg({ ok: false, text: `ยังส่งไม่ได้ มี ${problems.length} จุดที่ต้องแก้ ดูข้อความสีแดงด้านล่าง` });
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      if (
        !window.confirm(
          `ส่งรายชื่อ ${entries.length} รายการ?\n${countByCategory(entries)}\n\nเมื่อส่งแล้วจะแก้ไข เพิ่ม หรือลบไม่ได้ ทำได้เฉพาะรายงานตัว`
        )
      ) {
        return;
      }
    }
    setBusy(submit ? "submit" : "save");
    setMsg(null);
    try {
      const data = await post("/api/roster", "PUT", {
        tournamentId: tournament.id,
        athletes,
        entries,
        expectedVersion: roster?.version ?? 0,
        submit,
      });
      if ("roster" in data && data.roster) {
        setRoster(data.roster);
        setAthletes(data.roster.athletes);
        setEntries(data.roster.entries);
        setDirty(false);
        setMsg({ ok: true, text: submit ? "ส่งรายชื่อเรียบร้อยแล้ว" : "บันทึกร่างแล้ว ยังไม่ได้ส่ง" });
      } else {
        setMsg({ ok: false, text: data.error ?? "บันทึกรายชื่อไม่สำเร็จ" });
      }
    } catch {
      setMsg({ ok: false, text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ รายชื่อยังไม่ถูกบันทึก" });
    } finally {
      setBusy(null);
    }
  }

  const nameOf = (a: Athlete) => (a.name || "ยังไม่มีชื่อ") + (a.org === org ? "" : ` (${a.org})`);
  const genderOf = (g: "M" | "F", ids: string[]) =>
    athletes.filter((a) => a.gender === g && ids.includes(a.id)).length;

  const pairSelect = (e: RosterEntry, cat: CategoryMeta, index: 0 | 1) => {
    const other = e.players[1 - index];
    const otherGender = athletes.find((a) => a.id === other)?.gender;
    const mixed = cat.id.startsWith("XD");
    const options = athletes.filter(
      (a) =>
        a.id === e.players[index] ||
        (a.id !== other &&
          mayPlay(a, cat, org, season) &&
          !(mixed && a.gender && a.gender === otherGender) &&
          !entries.some((x) => x.id !== e.id && x.category === cat.id && x.players.includes(a.id)))
    );
    return (
      <select
        aria-label={`${cat.name} คนที่ ${index + 1}`}
        value={e.players[index]}
        onChange={(ev) => setPlayers(e.id, index === 0 ? [ev.target.value, other] : [other, ev.target.value])}
        className={FIELD}
      >
        <option value="">เลือกคนที่ {index + 1}</option>
        {options.map((a) => (
          <option key={a.id} value={a.id}>
            {nameOf(a)}
          </option>
        ))}
      </select>
    );
  };

  const squadPicker = (e: RosterEntry, cat: CategoryMeta) => (
    <div>
      <p className="text-xs text-slate-600">
        เลือกแล้ว {e.players.length} คน (ชาย {genderOf("M", e.players)} หญิง {genderOf("F", e.players)})
      </p>
      <div className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
        {athletes
          .filter((a) => mayPlay(a, cat, org, season))
          .map((a) => {
            const on = e.players.includes(a.id);
            const elsewhere = entries.some((x) => x.id !== e.id && x.category === "TEAM" && x.players.includes(a.id));
            return (
              <label
                key={a.id}
                className={`flex items-center gap-2 py-1 text-sm ${elsewhere ? "text-slate-500" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && (elsewhere || e.players.length >= TEAM_SIZE.max)}
                  onChange={() =>
                    setPlayers(e.id, on ? e.players.filter((p) => p !== a.id) : [...e.players, a.id])
                  }
                  className="h-4 w-4 accent-purple-700"
                />
                {nameOf(a)}
                {elsewhere && " (อยู่อีกทีม)"}
              </label>
            );
          })}
      </div>
    </div>
  );

  const chosenRule = CATEGORIES.find((c) => c.id === category)!;
  const teamsFull = category === "TEAM" && entries.filter((e) => e.category === "TEAM").length >= MAX_TEAMS;

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="border-b border-slate-200 bg-white px-4 py-3 md:px-8">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <Link
            href="/team"
            aria-label="กลับหน้าทีมของฉัน"
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-lg font-black">ส่งรายชื่อแข่งปี {season}</h1>
            <p className="text-xs text-slate-600">
              {orgName} ({org}) · ผู้แทนหน่วยงาน: {roster?.submittedByName ?? representative}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
        <p className="flex items-start gap-2 text-sm text-slate-700">
          {!editable && <Lock className="mt-0.5 h-4 w-4 shrink-0" />}
          {statusText()}
        </p>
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

        {!editable ? (
          roster && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5">
              <RosterView roster={roster} />
            </section>
          )
        ) : (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 p-4 md:px-5">
                <h2 className="text-base font-black">1. สมาชิก ({athletes.length} คน)</h2>
                <p className="mt-1 text-sm text-slate-600">
                  ไม่ต้องใส่คำนำหน้าชื่อ ควรใช้อีเมล CMU เพราะนักกีฬาจะใช้บัญชีนี้รายงานตัวเอง
                </p>
              </div>
              <ul className="divide-y divide-slate-100">
                {athletes.map((a, n) => {
                  const joined = entries.filter((e) => e.players.includes(a.id)).map((e) => e.category);
                  const who = a.name || `สมาชิกคนที่ ${n + 1}`;
                  return (
                    <li key={a.id} className="flex items-start gap-3 p-4 md:px-5">
                      <label className="relative cursor-pointer rounded-xl focus-within:ring-2 focus-within:ring-purple-600">
                        <AthletePhoto athlete={a} tournamentId={tournament.id} org={org} />
                        <span className="absolute -bottom-1 -right-1 rounded-full border border-slate-200 bg-white p-1 text-slate-700">
                          <Camera className="h-3.5 w-3.5" />
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          aria-label={`รูปถ่ายของ ${who} (ถ้ามี)`}
                          disabled={busy !== null}
                          onChange={(ev) => {
                            void addPhoto(a.id, ev.target.files?.[0]);
                            ev.target.value = "";
                          }}
                          className="sr-only"
                        />
                      </label>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="grid grid-cols-2 gap-2 md:grid-cols-12">
                          <input
                            aria-label={`ชื่อ-สกุล ${who}`}
                            placeholder="ชื่อ-สกุล"
                            maxLength={100}
                            value={a.name}
                            onChange={(ev) => setAthlete(a.id, { name: ev.target.value })}
                            className={`${FIELD} col-span-2 md:col-span-6`}
                          />
                          <select
                            aria-label={`เพศ ${who}`}
                            value={a.gender}
                            onChange={(ev) => setAthlete(a.id, { gender: ev.target.value as Athlete["gender"] })}
                            className={`${FIELD} md:col-span-2`}
                          >
                            <option value="">เพศ</option>
                            <option value="M">ชาย</option>
                            <option value="F">หญิง</option>
                          </select>
                          <input
                            aria-label={`ปีเกิด พ.ศ. ${who}`}
                            placeholder="ปีเกิด พ.ศ."
                            inputMode="numeric"
                            maxLength={4}
                            value={a.birthYear ?? ""}
                            onChange={(ev) =>
                              setAthlete(a.id, { birthYear: Number(ev.target.value.replace(/\D/g, "")) || null })
                            }
                            className={`${FIELD} md:col-span-2`}
                          />
                          <select
                            aria-label={`สังกัด ${who}`}
                            value={a.org}
                            onChange={(ev) => setAthlete(a.id, { org: ev.target.value })}
                            className={`${FIELD} col-span-2 md:col-span-2`}
                          >
                            {ORG_OPTIONS.map(([code, name]) => (
                              <option key={code} value={code} title={name}>
                                {code}
                              </option>
                            ))}
                          </select>
                          <input
                            type="email"
                            aria-label={`อีเมล ${who}`}
                            placeholder="อีเมล เช่น name@cmu.ac.th"
                            maxLength={100}
                            value={a.email}
                            onChange={(ev) => setAthlete(a.id, { email: ev.target.value.trim().toLowerCase() })}
                            className={`${FIELD} col-span-2 md:col-span-6`}
                          />
                          <input
                            type="tel"
                            aria-label={`เบอร์โทร ${who}`}
                            placeholder="เบอร์โทร"
                            maxLength={20}
                            value={a.phone}
                            onChange={(ev) => setAthlete(a.id, { phone: ev.target.value.replace(/\D/g, "") })}
                            className={`${FIELD} col-span-2 md:col-span-6`}
                          />
                        </div>
                        {a.org !== org && (
                          <p className="text-xs text-slate-600">คนต่างหน่วยงานลงได้เฉพาะประเภท Open</p>
                        )}
                        {joined.length > 0 && (
                          <p className="text-xs text-slate-600">ลงแข่ง: {joined.join(", ")}</p>
                        )}
                        {problemOf(a.id)}
                      </div>
                      <button
                        type="button"
                        aria-label={`ลบ ${who}`}
                        onClick={() => removeAthlete(a)}
                        className={REMOVE}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="p-4 md:px-5">
                <button type="button" onClick={addAthlete} className={ADD}>
                  <Plus className="h-4 w-4" />
                  เพิ่มสมาชิก
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white">
              <div className="space-y-3 border-b border-slate-200 p-4 md:px-5">
                <h2 className="text-base font-black">2. ประเภทการแข่งขัน ({entries.length} รายการ)</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="ประเภทที่จะเพิ่ม"
                    value={category}
                    onChange={(ev) => setCategory(ev.target.value as CategoryId)}
                    className={`${FIELD} sm:w-56`}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={athletes.length === 0 || teamsFull}
                    onClick={addEntry}
                    className={ADD}
                  >
                    <Plus className="h-4 w-4" />
                    {chosenRule.isTeam ? "เพิ่มทีม" : "เพิ่มคู่"}
                  </button>
                </div>
                <p className="text-sm text-slate-600">
                  {athletes.length === 0
                    ? "เพิ่มสมาชิกก่อน แล้วจึงเลือกประเภทได้"
                    : teamsFull
                      ? `ส่งได้ไม่เกิน ${MAX_TEAMS} ทีม`
                      : categoryRule(chosenRule, season)}
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {CATEGORIES.map((cat) => {
                  const list = entries.filter((e) => e.category === cat.id);
                  if (!list.length) return null;
                  return (
                    <div key={cat.id} className="space-y-3 p-4 md:px-5">
                      <div>
                        <h3 className="text-sm font-bold">{cat.name}</h3>
                        <p className="text-xs text-slate-600">{categoryRule(cat, season)}</p>
                      </div>
                      {list.map((e, n) => (
                        <div key={e.id} className="flex items-start gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            {cat.isTeam ? (
                              <>
                                <p className="text-sm font-semibold">ทีมที่ {n + 1}</p>
                                {squadPicker(e, cat)}
                              </>
                            ) : (
                              <div className="grid gap-2 sm:grid-cols-2">
                                {pairSelect(e, cat, 0)}
                                {pairSelect(e, cat, 1)}
                              </div>
                            )}
                            {problemOf(e.id)}
                          </div>
                          <button
                            type="button"
                            aria-label={`ลบ ${cat.name} ${cat.isTeam ? "ทีม" : "คู่"}ที่ ${n + 1}`}
                            onClick={() => {
                              setEntries((prev) => prev.filter((x) => x.id !== e.id));
                              touched();
                            }}
                            className={REMOVE}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-white px-4 py-3 md:mx-0 md:rounded-t-2xl md:border-x">
              <p className="mr-auto text-xs text-slate-600">
                {entries.length > 0 ? countByCategory(entries) : "ยังไม่มีรายการแข่ง"}
                {dirty && <span className="block text-amber-800">มีการแก้ไขที่ยังไม่ได้บันทึก</span>}
              </p>
              <button
                type="button"
                disabled={busy !== null || !dirty}
                onClick={() => save(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {busy === "save" ? "กำลังบันทึก..." : "บันทึกร่าง"}
              </button>
              <button
                type="button"
                disabled={busy !== null || entries.length === 0}
                onClick={() => save(true)}
                className="rounded-xl bg-purple-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-50"
              >
                {busy === "submit" ? "กำลังส่ง..." : "ส่งรายชื่อ"}
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
