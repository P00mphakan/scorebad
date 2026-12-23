"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clock3, Radio, Tv2, Wifi, WifiOff } from "lucide-react";
import { OrgLogo, formatThaiDate } from "@/components/BracketTree";
import { ORG_LOGOS } from "@/lib/logos";
import type { CourtConfig, HydratedMatch } from "@/lib/types";

type CourtLiveData = {
  court: number;
  name: string;
  active: boolean;
  live: HydratedMatch[];
  finished: HydratedMatch[];
  next: HydratedMatch[];
};

export default function DisplayScreen({
  courtFilter,
}: {
  courtFilter?: number | null;
}) {
  const [courts, setCourts] = useState<CourtLiveData[]>([]);
  const [availableCourts, setAvailableCourts] = useState<CourtConfig[]>([]);
  const [connected, setConnected] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [year, setYear] = useState("");
  const [clock, setClock] = useState<string>("");

  function applyInstantMatchPatch(updatedMatch?: HydratedMatch) {
    if (!updatedMatch) return;
    setCourts((prev) =>
      prev.map((c) => {
        const isThisCourt = updatedMatch.court === c.court;
        const without = (arr: HydratedMatch[]) =>
          arr.filter((m) => m.id !== updatedMatch.id);
        let live = without(c.live);
        let finished = without(c.finished);
        let next = without(c.next);
        if (isThisCourt) {
          if (updatedMatch.status === "live") live = [updatedMatch, ...live];
          else if (updatedMatch.status === "finished") finished = [updatedMatch, ...finished].slice(0, 5);
          else if (updatedMatch.status === "pending") next = [updatedMatch, ...next].slice(0, 5);
        }
        return { ...c, live, finished, next };
      })
    );
    setLastUpdated(new Date().toLocaleTimeString("th-TH"));
  }

  async function fetchLive() {
    try {
      const qs = courtFilter ? `?court=${courtFilter}` : "";
      const res = await fetch(`/api/live${qs}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        courts: CourtLiveData[];
        availableCourts?: CourtConfig[];
        updatedAt: string;
        year?: string;
      };
      setCourts(data.courts);
      if (data.availableCourts) setAvailableCourts(data.availableCourts);
      setYear(data.year ?? "");
      setLastUpdated(new Date(data.updatedAt).toLocaleTimeString("th-TH"));
      setConnected(true);
    } catch {
      setConnected(false);
    }
  }

  useEffect(() => {
    fetchLive();
    const qs = courtFilter ? `?court=${courtFilter}` : "";
    const es = new EventSource(`/api/realtime${qs}`);
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data) as {
          type?: string;
          payload?: { match?: HydratedMatch };
        };
        if (msg.payload?.match) {
          applyInstantMatchPatch(msg.payload.match);
        }
        if (
          msg.type === "match_updated" ||
          msg.type === "score_event" ||
          msg.type === "match_finished" ||
          msg.type === "courts_updated"
        ) {
          fetchLive();
        }
      } catch {
        // ignore ping parse issues
      }
    };
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("cmu-badminton-live");
      bc.onmessage = (ev) => {
        const data = ev.data as { court?: number | null; match?: HydratedMatch } | undefined;
        if (data?.match) {
          applyInstantMatchPatch(data.match);
        }
        if (!courtFilter || !data?.court || data.court === courtFilter) {
          fetchLive();
        }
      };
    } catch {
      // ignore if unsupported
    }
    const timer = setInterval(() => {
      setClock(new Date().toLocaleTimeString("th-TH"));
    }, 1000);
    // Ultra-fast 1s serverless backup poll so TV Display never lags on Vercel
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") fetchLive();
    }, 1000);
    setClock(new Date().toLocaleTimeString("th-TH"));
    return () => {
      es.close();
      bc?.close();
      clearInterval(timer);
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courtFilter]);

  const singleMode = Boolean(courtFilter);
  const currentCourtLabel =
    courts[0]?.name ?? (courtFilter ? `สนาม ${courtFilter}` : "รวมทุกสนาม");

  return (
    <main className="min-h-screen bg-[#0f0b24] text-white">
      {/* Top TV Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#1a133d]/90 px-5 py-4 backdrop-blur md:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white p-1">
            <img
              src="/cmu-logo.png"
              alt="CMU Badminton"
              className="h-full w-full rounded-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <Tv2 className="h-4 w-4 text-emerald-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                TV DISPLAY MODE · {currentCourtLabel}
              </span>
            </div>
            <h1 className="text-xl font-black md:text-2xl">CMU Badminton {year}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            <Link
              href="/display"
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                !courtFilter
                  ? "bg-purple-600 text-white"
                  : "bg-white/10 text-purple-100 hover:bg-white/20"
              }`}
            >
              ทุกสนาม
            </Link>
            {availableCourts.map((c) => (
              <Link
                key={c.number}
                href={`/display/${c.number}`}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  courtFilter === c.number
                    ? "bg-emerald-600 text-white"
                    : "bg-white/10 text-purple-100 hover:bg-white/20"
                }`}
              >
                {c.name}
              </Link>
            ))}
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
              connected
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-rose-500/20 text-rose-300"
            }`}
          >
            {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {connected ? `LIVE · ${clock}` : "ขาดการเชื่อมต่อ"}
          </span>

          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            หน้าหลัก
          </Link>
        </div>
      </header>

      <div className={`mx-auto max-w-[1680px] p-5 md:p-8 ${singleMode ? "space-y-6" : ""}`}>
        <div
          className={`grid gap-5 ${
            singleMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2"
          }`}
        >
          {courts.map((c) => (
            <section
              key={c.court}
              className="flex flex-col rounded-3xl border border-white/15 bg-white/5 p-5 shadow-2xl md:p-6"
            >
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl bg-purple-600 text-lg font-black">
                    {c.court}
                  </div>
                  <div>
                    <h2 className="text-xl font-black">{c.name}</h2>
                    <p className="text-xs text-purple-200">
                      URL แยก: /display/{c.court}
                    </p>
                  </div>
                </div>
                {!singleMode && (
                  <Link
                    href={`/display/${c.court}`}
                    className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
                  >
                    เปิดเต็มจอ
                  </Link>
                )}
              </div>

              {/* LIVE MATCH */}
              <div className="mb-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <Radio className="h-4 w-4" />
                  กำลังแข่งขัน
                </p>
                {c.live.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 bg-white/5 p-6 text-center text-sm text-purple-200/70">
                    ยังไม่มีแมตช์ที่กำลังแข่งขันใน{c.name}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {c.live.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-2xl border border-emerald-400/40 bg-emerald-950/40 p-5"
                      >
                        <div className="mb-3 flex items-center justify-between text-xs font-bold text-emerald-200">
                          <span>
                            {m.id} · {m.round}
                          </span>
                          <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] text-white">
                            LIVE
                          </span>
                        </div>
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
                          <div className="flex flex-col items-center gap-2 text-center">
                            <OrgLogo
                              org={m.teamA?.org ?? "-"}
                              logos={ORG_LOGOS}
                              size="md"
                            />
                            <p className={`font-black ${singleMode ? "text-xl" : "text-sm"}`}>
                              {m.teamA?.name ?? "รอผู้ชนะ"}
                            </p>
                          </div>
                          <div className="flex flex-col items-center gap-2">
                            <div
                              className={`rounded-2xl bg-black/40 px-5 py-3 text-center font-black tabular-nums ${
                                singleMode ? "text-6xl" : "text-4xl"
                              }`}
                            >
                              {m.scoreA ?? 0} : {m.scoreB ?? 0}
                            </div>
                            {m.games && m.games.some((g) => g.scoreA !== null || g.scoreB !== null) && (
                              <div className="flex flex-wrap justify-center gap-1.5">
                                {m.games
                                  .filter((g) => g.scoreA !== null || g.scoreB !== null)
                                  .map((g) => (
                                    <span
                                      key={g.game}
                                      className="rounded-lg bg-white/15 px-2.5 py-0.5 text-xs font-bold text-emerald-100 tabular-nums"
                                    >
                                      G{g.game}: {g.scoreA ?? 0}-{g.scoreB ?? 0}
                                    </span>
                                  ))}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col items-center gap-2 text-center">
                            <OrgLogo
                              org={m.teamB?.org ?? "-"}
                              logos={ORG_LOGOS}
                              size="md"
                            />
                            <p className={`font-black ${singleMode ? "text-xl" : "text-sm"}`}>
                              {m.teamB?.name ?? "รอผู้ชนะ"}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* FINISHED + NEXT */}
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-blue-300">
                    <Check className="h-3.5 w-3.5" />
                    จบแล้วล่าสุด ({c.finished.length})
                  </p>
                  <div className="space-y-2">
                    {c.finished.length === 0 ? (
                      <p className="rounded-xl bg-white/5 p-3 text-xs text-purple-200/60">
                        ยังไม่มีผลที่จบแล้ว
                      </p>
                    ) : (
                      c.finished.map((m) => (
                        <div key={m.id} className="rounded-xl bg-white/10 p-3 text-xs">
                          <p className="text-[10px] text-purple-200">
                            {m.id} · {m.round}
                          </p>
                          <p className="mt-1 font-bold">
                            {m.teamA?.name}{" "}
                            <span className="mx-1 text-emerald-300 tabular-nums">
                              {m.scoreA}-{m.scoreB}
                            </span>{" "}
                            {m.teamB?.name}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Clock3 className="h-3.5 w-3.5" />
                    คู่แข่งขันถัดไป ({c.next.length})
                  </p>
                  <div className="space-y-2">
                    {c.next.length === 0 ? (
                      <p className="rounded-xl bg-white/5 p-3 text-xs text-purple-200/60">
                        ยังไม่มีแมตช์ที่กำหนดลงสนามนี้
                      </p>
                    ) : (
                      c.next.map((m) => (
                        <div key={m.id} className="rounded-xl bg-white/10 p-3 text-xs">
                          <p className="text-[10px] text-amber-200">
                            {m.id} ·{" "}
                            {m.schedule
                              ? `${formatThaiDate(m.schedule.date)} ${m.schedule.time}`
                              : m.round}
                          </p>
                          <p className="mt-1 font-bold">
                            {m.teamA?.name ?? "รอผู้ชนะ"} vs {m.teamB?.name ?? "รอผู้ชนะ"}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </section>
          ))}
        </div>

        <p className="mt-6 text-center text-[11px] text-purple-200/60">
          อัปเดตล่าสุด: {lastUpdated || "-"} · ระบบ Real-time ความเร็วสูง (SSE + BroadcastChannel + 1s Sync)
        </p>
      </div>
    </main>
  );
}
