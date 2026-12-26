"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FileUp,
  History,
  LayoutGrid,
  Plus,
  Power,
  ShieldCheck,
  Trash2,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import type {
  CheckinDisplayMode,
  CourtConfig,
  ImportPreviewJob,
  ScoreEventLog,
  SessionUser,
  TournamentRecord,
} from "@/lib/types";

type ManageTab = "courts" | "tournaments" | "import" | "audit";

export default function ManageAdmin({
  user,
  initialCourts,
  initialTournaments,
  initialEvents,
  initialJobs,
  backendLabel,
}: {
  user: SessionUser;
  initialCourts: CourtConfig[];
  initialTournaments: TournamentRecord[];
  initialEvents: ScoreEventLog[];
  initialJobs: ImportPreviewJob[];
  backendLabel: "upstash" | "local";
}) {
  const [tab, setTab] = useState<ManageTab>("tournaments");
  const [courts, setCourts] = useState<CourtConfig[]>(initialCourts);
  const [tournaments, setTournaments] = useState<TournamentRecord[]>(initialTournaments);
  const [events] = useState<ScoreEventLog[]>(initialEvents);
  const [jobs, setJobs] = useState<ImportPreviewJob[]>(initialJobs);
  const [msg, setMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  // Add court form
  const [newCourtNum, setNewCourtNum] = useState("");
  const [newCourtName, setNewCourtName] = useState("");
  const [busy, setBusy] = useState(false);

  // Add tournament form
  const [tName, setTName] = useState("");
  const [tSeason, setTSeason] = useState("");
  const [tSetActive, setTSetActive] = useState(false);
  const [tTemplateFromId, setTTemplateFromId] = useState<string | null>(null);

  // Import staging form
  const [importText, setImportText] = useState("");

  function broadcastCourts() {
    try {
      const bc = new BroadcastChannel("cmu-badminton-live");
      bc.postMessage({ court: null, timestamp: Date.now() });
      bc.close();
    } catch {
      // ignore
    }
  }

  async function addCourt(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/courts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          number: Number(newCourtNum),
          name: newCourtName.trim() || `สนาม ${newCourtNum}`,
        }),
      });
      const data = (await res.json()) as { courts?: CourtConfig[]; error?: string };
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "เพิ่มสนามไม่สำเร็จ" });
        return;
      }
      if (data.courts) setCourts(data.courts);
      setNewCourtNum("");
      setNewCourtName("");
      broadcastCourts();
      setMsg({ type: "ok", text: "เพิ่มสนามและสร้าง URL Display อัตโนมัติแล้ว" });
    } finally {
      setBusy(false);
    }
  }

  async function toggleCourt(c: CourtConfig) {
    setMsg(null);
    const res = await fetch("/api/admin/courts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: c.number, active: !c.active }),
    });
    const data = (await res.json()) as { courts?: CourtConfig[]; error?: string };
    if (!res.ok) {
      setMsg({ type: "error", text: data.error ?? "เปลี่ยนสถานะสนามไม่สำเร็จ" });
      return;
    }
    if (data.courts) setCourts(data.courts);
    broadcastCourts();
    setMsg({
      type: "ok",
      text: `${c.name}: ${!c.active ? "เปิดใช้งานแล้ว" : "ปิดใช้งานชั่วคราวแล้ว"}`,
    });
  }

  async function renameCourt(num: number, name: string) {
    if (!name.trim()) return;
    const res = await fetch("/api/admin/courts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: num, name: name.trim() }),
    });
    const data = (await res.json()) as { courts?: CourtConfig[]; error?: string };
    if (res.ok && data.courts) {
      setCourts(data.courts);
      broadcastCourts();
    }
  }

  async function deleteCourt(num: number) {
    setMsg(null);
    const res = await fetch(`/api/admin/courts?number=${num}`, { method: "DELETE" });
    const data = (await res.json()) as { courts?: CourtConfig[]; error?: string };
    if (!res.ok) {
      setMsg({ type: "error", text: data.error ?? "ลบสนามไม่สำเร็จ" });
      return;
    }
    if (data.courts) setCourts(data.courts);
    broadcastCourts();
    setMsg({ type: "ok", text: `ลบสนาม ${num} ออกจากระบบแล้ว` });
  }

  async function createTournament(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tName,
          season: tSeason,
          setActive: tSetActive,
          templateFromId: tTemplateFromId ?? undefined,
        }),
      });
      const data = (await res.json()) as { tournaments?: TournamentRecord[]; error?: string };
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "สร้างรายการไม่สำเร็จ" });
        return;
      }
      if (data.tournaments) setTournaments(data.tournaments);
      setTName("");
      setTSeason("");
      setTSetActive(false);
      setTTemplateFromId(null);
      setMsg({ type: "ok", text: "สร้างรายการแข่งขันใหม่เรียบร้อยแล้ว" });
    } finally {
      setBusy(false);
    }
  }

  async function updateTournament(id: string, action: "activate" | "archive") {
    setMsg(null);
    const res = await fetch("/api/tournaments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    const data = (await res.json()) as { tournaments?: TournamentRecord[]; error?: string };
    if (!res.ok) {
      setMsg({ type: "error", text: data.error ?? "อัปเดตรายการไม่สำเร็จ" });
      return;
    }
    if (data.tournaments) setTournaments(data.tournaments);
    setMsg({
      type: "ok",
      text:
        action === "archive"
          ? "จัดเก็บรายการเข้าประวัติ (Archive) พร้อมบันทึกสรุปผลแล้ว"
          : "เปลี่ยนเป็นรายการที่กำลังใช้งาน (Active) แล้ว",
    });
  }

  async function updateCheckinMode(id: string, checkinDisplayMode: CheckinDisplayMode) {
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/tournaments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "set_checkin_mode", checkinDisplayMode }),
      });
      const data = (await res.json()) as { tournaments?: TournamentRecord[]; error?: string };
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "บันทึกการตั้งค่า Check-in ไม่สำเร็จ" });
        return;
      }
      if (data.tournaments) setTournaments(data.tournaments);
      setMsg({
        type: "ok",
        text:
          checkinDisplayMode === "day_play"
            ? "ตั้งค่า Check-in เป็น 'แสดงเฉพาะวันที่แข่ง (Follow Day Play)' เรียบร้อยแล้ว"
            : "ตั้งค่า Check-in เป็น 'แสดงทั้งหมด (All)' เรียบร้อยแล้ว",
      });
    } finally {
      setBusy(false);
    }
  }

  async function toggleFreeze(id: string, frozen: boolean) {
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/tournaments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "set_freeze", frozen }),
      });
      const data = (await res.json()) as { tournaments?: TournamentRecord[]; error?: string };
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "อัปเดตสถานะล็อกผลไม่สำเร็จ" });
        return;
      }
      if (data.tournaments) setTournaments(data.tournaments);
      setMsg({
        type: "ok",
        text: frozen
          ? "ล็อกผลทัวร์นาเมนต์ (Read-Only Freeze) แล้ว — ห้ามแก้คะแนนและหยุด Polling บน Vercel อัตโนมัติ"
          : "ปลดล็อกผลทัวร์นาเมนต์แล้ว — กลับมาแก้ไขคะแนนได้ตามปกติ",
      });
    } finally {
      setBusy(false);
    }
  }

  async function toggleCheckinClosed(id: string, checkinClosedForTournament: boolean) {
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/tournaments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          action: "set_checkin_closed",
          checkinClosedForTournament,
        }),
      });
      const data = (await res.json()) as { tournaments?: TournamentRecord[]; error?: string };
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "อัปเดตสถานะปิด Check-in ไม่สำเร็จ" });
        return;
      }
      if (data.tournaments) setTournaments(data.tournaments);
      setMsg({
        type: "ok",
        text: checkinClosedForTournament
          ? "ปิดรับ Check-in สำหรับทัวร์นาเมนต์นี้แล้ว (ลดภาระ Vercel จนกว่าจะสร้างทัวร์นาเมนต์ใหม่)"
          : "เปิดระบบ Check-in กลับมาใช้งานตามปกติแล้ว",
      });
    } finally {
      setBusy(false);
    }
  }

  function downloadCsvTemplate() {
    const sample =
      "\uFEFFประเภท,ทีมA,ทีมB,วันที่,เวลา\r\n" +
      "TEAM,DENT_1,MED,14/12/2570,18.00น\r\n" +
      "MD,กรกช มาลี-นพคุณ วรสา (OOU),ชลกานต์ วโรภาษ-จิราเจต จันทร์คำ (MED),21/12/2570,18.20น\r\n";
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cmu-badminton-import-template.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleCsvFileUpload(file?: File) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === "string" ? reader.result : "";
      const cleaned = raw
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("ประเภท,") && !l.toLowerCase().startsWith("category,"))
        .join("\n");
      setImportText(cleaned);
      setMsg({
        type: "ok",
        text: `โหลดไฟล์ ${file.name} (${cleaned.split("\n").filter(Boolean).length} แถว) เข้าช่อง Staging แล้ว — กดปุ่มวิเคราะห์ไฟล์เพื่อตรวจสอบก่อนบันทึก`,
      });
    };
    reader.readAsText(file, "utf-8");
  }

  async function previewImport(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const lines = importText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = lines.map((line) => {
      const parts = line.split(/[,\t]+/).map((s) => s.trim());
      return {
        category: parts[0] ?? "",
        teamA: parts[1] ?? "",
        teamB: parts[2] ?? "",
        date: parts[3],
        time: parts[4],
      };
    });
    const res = await fetch("/api/import/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: "manual-import.csv", fileType: "csv", rows }),
    });
    const data = (await res.json()) as { job?: ImportPreviewJob; error?: string };
    if (!res.ok) {
      setMsg({ type: "error", text: data.error ?? "วิเคราะห์ไฟล์ไม่สำเร็จ" });
      return;
    }
    if (data.job) setJobs((old) => [data.job!, ...old]);
    setImportText("");
    setMsg({ type: "ok", text: "สร้าง Preview สำเร็จ (ยังไม่ทับข้อมูลจริงจนกว่าจะกดยืนยัน)" });
  }

  async function confirmImport(jobId: string, cancel = false) {
    const res = await fetch("/api/import/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobId, cancel }),
    });
    const data = (await res.json()) as { job?: ImportPreviewJob; error?: string };
    if (!res.ok) {
      setMsg({ type: "error", text: data.error ?? "ดำเนินการไม่สำเร็จ" });
      return;
    }
    if (data.job) {
      setJobs((old) => old.map((j) => (j.id === jobId ? data.job! : j)));
    }
    setMsg({
      type: "ok",
      text: cancel ? "ยกเลิกรายการ Preview แล้ว" : "ยืนยันการนำเข้าเรียบร้อยแล้ว",
    });
  }

  const activeTournament =
    tournaments.find((t) => t.status === "active") ?? tournaments[0] ?? null;

  return (
    <main className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 px-4 py-3 shadow-2xs backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              หน้าหลัก
            </Link>
            <div className="h-7 w-px bg-slate-200" />
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-purple-100 px-1.5 py-0.5 text-[10px] font-black tracking-wide text-purple-800">
                  ADMIN CONSOLE
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200/70">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {backendLabel === "upstash" ? "Upstash Redis" : "Local Store"}
                </span>
              </div>
              <h1 className="mt-0.5 text-base font-black tracking-tight text-slate-900 sm:text-lg">
                จัดการระบบ CMU Badminton
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Link
              href="/admin/dayplay"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold text-slate-700 transition hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
            >
              คิวแข่งประจำวัน
            </Link>
            <Link
              href="/admin/checkin"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold text-slate-700 transition hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
            >
              รายงานตัวนักกีฬา
            </Link>
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold text-slate-700 transition hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
            >
              <Users className="h-3.5 w-3.5 text-purple-700" />
              ผู้ใช้ &amp; สิทธิ์
            </Link>
            <span className="hidden items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 font-bold text-amber-300 sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" />
              {user.displayName}
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] space-y-5 p-4 md:p-8">
        {/* Production System Status Overview Strip */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-slate-500">ทัวร์นาเมนต์ปัจจุบัน</p>
            <p className="mt-1 truncate text-sm font-black text-slate-900">
              {activeTournament ? `ปี ${activeTournament.season}` : "—"}
            </p>
            <span
              className={`mt-2 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                activeTournament?.frozen
                  ? "bg-amber-100 text-amber-900"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {activeTournament?.frozen ? "🔒 ล็อกผล (Read-Only)" : "● เปิดใช้งานปกติ"}
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-slate-500">ระบบรายงานตัว (Check-in)</p>
            <p className="mt-1 text-sm font-black text-slate-900">
              {activeTournament?.checkinClosedForTournament || activeTournament?.frozen
                ? "ปิดรับทั้งทัวร์นาเมนต์"
                : activeTournament?.checkinDisplayMode === "all"
                ? "เปิดแบบแสดงทั้งหมด"
                : "เปิดแบบ Follow Day Play"}
            </p>
            <span
              className={`mt-2 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                activeTournament?.checkinClosedForTournament || activeTournament?.frozen
                  ? "bg-rose-100 text-rose-800"
                  : "bg-purple-100 text-purple-800"
              }`}
            >
              {activeTournament?.checkinClosedForTournament || activeTournament?.frozen
                ? "0 Load บน Vercel"
                : "พร้อมรับรายงานตัว"}
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-slate-500">สนามแข่งขันที่เปิดใช้งาน</p>
            <p className="mt-1 text-xl font-black tabular-nums text-slate-900">
              {courts.filter((c) => c.active).length}
              <span className="text-xs font-bold text-slate-400"> / {courts.length} สนาม</span>
            </p>
            <p className="mt-1 text-[10px] font-semibold text-slate-500">
              รองรับ TV Display แยกสนามอัตโนมัติ
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-slate-500">บันทึกความปลอดภัย (Audit Log)</p>
            <p className="mt-1 text-xl font-black tabular-nums text-slate-900">
              {events.length}
              <span className="ml-1 text-xs font-bold text-slate-400">รายการ</span>
            </p>
            <p className="mt-1 text-[10px] font-semibold text-slate-500">
              {tournaments.length} ทัวร์นาเมนต์ในระบบ
            </p>
          </div>
        </section>

        {/* Segmented Production Tab Bar */}
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-2xs">
          {(
            [
              ["tournaments", Trophy, `ทัวร์นาเมนต์ & ล็อกผล (${tournaments.length})`],
              ["courts", LayoutGrid, `สนามแข่งขัน (${courts.filter((c) => c.active).length}/${courts.length})`],
              ["import", FileUp, "นำเข้าสายแข่ง (CSV / Excel)"],
              ["audit", History, `ประวัติคะแนน (${events.length})`],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setMsg(null);
              }}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold whitespace-nowrap transition sm:flex-none ${
                tab === id
                  ? "bg-slate-900 text-amber-300 shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
        </div>

        {msg && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
              msg.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {msg.text}
          </div>
        )}

        {/* TAB 1: DYNAMIC COURTS */}
        {tab === "courts" && (
          <div className="space-y-5">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 text-base font-black">
                <Plus className="h-5 w-5 text-purple-700" />
                เพิ่มสนามแข่งขันใหม่ (สร้าง URL /display/[เลขสนาม] อัตโนมัติ)
              </h2>
              <form onSubmit={addCourt} className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  type="number"
                  min={1}
                  max={99}
                  value={newCourtNum}
                  onChange={(e) => setNewCourtNum(e.target.value)}
                  placeholder="เลขสนาม เช่น 7"
                  className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-purple-600 focus:bg-white"
                />
                <input
                  value={newCourtName}
                  onChange={(e) => setNewCourtName(e.target.value)}
                  placeholder="ชื่อสนาม (เช่น สนาม 7 · VIP)"
                  className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-purple-600 focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 rounded-xl bg-emerald-700 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  + เพิ่มสนาม
                </button>
              </form>
            </section>

            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {courts.map((c) => (
                <div
                  key={c.number}
                  className={`rounded-2xl border p-4 shadow-sm transition ${
                    c.active
                      ? "border-slate-200 bg-white"
                      : "border-slate-200 bg-slate-100/80 opacity-75"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`grid h-10 w-10 place-items-center rounded-xl text-base font-black text-white ${
                          c.active ? "bg-purple-700" : "bg-slate-400"
                        }`}
                      >
                        {c.number}
                      </span>
                      <div>
                        <input
                          defaultValue={c.name}
                          onBlur={(e) => {
                            if (e.target.value.trim() && e.target.value !== c.name) {
                              renameCourt(c.number, e.target.value);
                            }
                          }}
                          className="w-36 rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-sm font-black text-slate-900 hover:border-slate-200 focus:border-purple-500 focus:bg-white focus:outline-none"
                        />
                        <p className="px-1 font-mono text-[10px] text-slate-500">
                          /display/{c.number}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        c.active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {c.active ? "เปิดใช้งาน" : "ปิดใช้งาน"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Link
                      href={`/display/${c.number}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-lg bg-purple-50 px-2.5 py-1.5 text-[11px] font-bold text-purple-800 hover:bg-purple-100"
                    >
                      เปิดจอ TV <ExternalLink className="h-3 w-3" />
                    </Link>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleCourt(c)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                          c.active
                            ? "border border-amber-200 bg-amber-50 text-amber-800"
                            : "bg-emerald-700 text-white"
                        }`}
                      >
                        <Power className="h-3 w-3" />
                        {c.active ? "ปิดสนาม" : "เปิดสนาม"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCourt(c.number)}
                        className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                        title={`ลบสนาม ${c.number}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </section>
          </div>
        )}

        {/* TAB 2: TOURNAMENTS & ARCHIVE */}
        {tab === "tournaments" && (
          <div className="space-y-5">
            {/* Check-in Display Mode Setting for Active Tournament */}
            {(() => {
              const activeT = tournaments.find((t) => t.status === "active") ?? tournaments[0];
              if (!activeT) return null;
              const currentMode: CheckinDisplayMode = activeT.checkinDisplayMode ?? "day_play";
              return (
                <section className="rounded-3xl border border-purple-200 bg-white p-6 shadow-sm">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                        <UserCheck className="h-5 w-5 text-purple-700" />
                        ตั้งค่าการแสดงผลระบบรายงานตัวนักกีฬา (Check-in)
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        กำหนดรายชื่อที่จะแสดงในหน้า Check-in ทั้งฝั่ง Admin (/admin/checkin) และหน้านักกีฬา (/checkin) สำหรับรายการ <strong>{activeT.name}</strong>
                      </p>
                    </div>
                    <span className="rounded-full bg-purple-50 px-3 py-1 text-[11px] font-bold text-purple-800 ring-1 ring-purple-200">
                      {currentMode === "day_play" ? "โหมดปัจจุบัน: เฉพาะวันที่แข่ง (Day Play)" : "โหมดปัจจุบัน: แสดงทั้งหมด"}
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateCheckinMode(activeT.id, "day_play")}
                      className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition disabled:opacity-60 ${
                        currentMode === "day_play"
                          ? "border-purple-600 bg-purple-50/70 ring-2 ring-purple-200"
                          : "border-slate-200 bg-slate-50/60 hover:border-purple-300 hover:bg-white"
                      }`}
                    >
                      <div
                        className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                          currentMode === "day_play"
                            ? "bg-purple-700 text-white"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        <CalendarDays className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-slate-900">
                            แสดงเฉพาะวันที่แข่ง (Follow Day Play)
                          </span>
                          {currentMode === "day_play" && (
                            <span className="rounded-full bg-purple-700 px-2 py-0.5 text-[10px] font-bold text-white">
                              ใช้งานอยู่
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          แสดงเฉพาะนักกีฬา/ทีมที่มีคิวแข่งขันตามตาราง Day Play ของวันนั้น (ค่าเริ่มต้น)
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateCheckinMode(activeT.id, "all")}
                      className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition disabled:opacity-60 ${
                        currentMode === "all"
                          ? "border-purple-600 bg-purple-50/70 ring-2 ring-purple-200"
                          : "border-slate-200 bg-slate-50/60 hover:border-purple-300 hover:bg-white"
                      }`}
                    >
                      <div
                        className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                          currentMode === "all"
                            ? "bg-purple-700 text-white"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        <Users className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-slate-900">
                            แสดงทั้งหมด (All)
                          </span>
                          {currentMode === "all" && (
                            <span className="rounded-full bg-purple-700 px-2 py-0.5 text-[10px] font-bold text-white">
                              ใช้งานอยู่
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          แสดงรายชื่อนักกีฬาและทีมทั้งหมดทุกรายการในทัวร์นาเมนต์โดยไม่กรองตามวัน
                        </p>
                      </div>
                    </button>
                  </div>

                  {/* Post-Tournament Controls: Read-Only Freeze, Close Check-in, 1-Click Backup JSON */}
                  <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 md:grid-cols-3">
                    <div
                      className={`flex flex-col justify-between rounded-2xl border p-4 ${
                        activeT.frozen
                          ? "border-amber-400 bg-amber-50/70"
                          : "border-slate-200 bg-slate-50/60"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-black text-slate-900">
                          🔒 ล็อกผลทัวร์นาเมนต์ (Read-Only Freeze)
                        </p>
                        <p className="mt-1 text-[11px] text-slate-600">
                          ป้องกันการแก้คะแนนย้อนหลัง + หยุด Polling อัตโนมัติ ลดการทำงาน Vercel เกือบ 100%
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleFreeze(activeT.id, !activeT.frozen)}
                        className={`mt-3 w-full rounded-xl px-3 py-2 text-xs font-black transition ${
                          activeT.frozen
                            ? "bg-amber-600 text-white hover:bg-amber-700"
                            : "bg-slate-900 text-amber-300 hover:bg-slate-800"
                        }`}
                      >
                        {activeT.frozen ? "ปลดล็อกผลทัวร์นาเมนต์" : "เปิดล็อกผล (Read-Only Freeze)"}
                      </button>
                    </div>

                    <div
                      className={`flex flex-col justify-between rounded-2xl border p-4 ${
                        activeT.checkinClosedForTournament || activeT.frozen
                          ? "border-rose-300 bg-rose-50/70"
                          : "border-slate-200 bg-slate-50/60"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-black text-slate-900">
                          🚫 ปิดรับ Check-in (จบการแข่งขัน)
                        </p>
                        <p className="mt-1 text-[11px] text-slate-600">
                          ปิดหน้า /checkin และหยุดเช็คข้อมูลจนกว่าจะสร้างทัวร์นาเมนต์ใหม่
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          toggleCheckinClosed(
                            activeT.id,
                            !activeT.checkinClosedForTournament
                          )
                        }
                        className={`mt-3 w-full rounded-xl px-3 py-2 text-xs font-black transition ${
                          activeT.checkinClosedForTournament
                            ? "bg-emerald-700 text-white hover:bg-emerald-800"
                            : "bg-rose-600 text-white hover:bg-rose-700"
                        }`}
                      >
                        {activeT.checkinClosedForTournament
                          ? "เปิดระบบ Check-in อีกครั้ง"
                          : "ปิดรับ Check-in ทัวร์นาเมนต์นี้"}
                      </button>
                    </div>

                    <div className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                      <div>
                        <p className="text-xs font-black text-slate-900">
                          💾 สำรองข้อมูลทั้งหมด (Backup JSON)
                        </p>
                        <p className="mt-1 text-[11px] text-slate-600">
                          ดาวน์โหลดคะแนน, เช็กอิน, โลโก้ และประวัติทัวร์นาเมนต์เป็นไฟล์เดียวก่อนขึ้นปีใหม่
                        </p>
                      </div>
                      <a
                        href="/api/admin/backup"
                        download
                        className="mt-3 inline-flex w-full items-center justify-center rounded-xl bg-emerald-700 px-3 py-2 text-xs font-black text-white transition hover:bg-emerald-800"
                      >
                        ดาวน์โหลด Backup (.json) 1 คลิก
                      </a>
                    </div>
                  </div>
                </section>
              );
            })()}

            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-1 flex items-center gap-2 text-base font-black">
                <Trophy className="h-5 w-5 text-purple-700" />
                สร้างรายการแข่งขัน (Tournament) ใหม่
              </h2>
              <p className="mb-3 text-xs text-slate-500">
                ใช้โครงสร้างมาตรฐานเดียวกัน (9 ประเภท · กติกาคะแนนทีม/คู่ · โพเดียมอันดับ 1–4 · สนามแข่งและระบบ Check-in)
                {tTemplateFromId && (
                  <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                    คัดลอกรูปแบบจาก {tTemplateFromId}
                  </span>
                )}
              </p>
              <form onSubmit={createTournament} className="grid gap-3 md:grid-cols-[2fr_1fr_auto]">
                <input
                  required
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="ชื่อรายการ เช่น การแข่งขันแบดมินตันบุคลากร มช. ประจำปี 2570"
                  className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-purple-600 focus:bg-white"
                />
                <input
                  required
                  value={tSeason}
                  onChange={(e) => setTSeason(e.target.value)}
                  placeholder="ปี พ.ศ. (เช่น 2570)"
                  className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-purple-600 focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 rounded-xl bg-purple-700 px-5 text-sm font-bold text-white hover:bg-purple-800"
                >
                  + สร้างรายการ
                </button>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 md:col-span-3">
                  <input
                    type="checkbox"
                    checked={tSetActive}
                    onChange={(e) => setTSetActive(e.target.checked)}
                  />
                  เปิดใช้งานรายการนี้ทันที (และจัดเก็บรายการเดิมเป็นประวัติ Archive)
                </label>
              </form>
            </section>

            <section className="space-y-3">
              {tournaments.map((t) => (
                <div
                  key={t.id}
                  className={`rounded-2xl border p-5 shadow-sm ${
                    t.status === "active"
                      ? "border-emerald-300 bg-emerald-50/40"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                            t.status === "active"
                              ? "bg-emerald-600 text-white"
                              : t.status === "archived"
                              ? "bg-slate-200 text-slate-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {t.status === "active"
                            ? "กำลังใช้งาน (ACTIVE)"
                            : t.status === "archived"
                            ? "ประวัติย้อนหลัง (ARCHIVED)"
                            : "ร่าง (DRAFT)"}
                        </span>
                        <span className="text-xs font-bold text-purple-700">
                          ปี {t.season}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-black text-slate-900">{t.name}</h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        รหัสรายการ: {t.id}
                        {t.archivedAt
                          ? ` · จัดเก็บเมื่อ ${new Date(t.archivedAt).toLocaleString("th-TH")}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const nextYear = /^\d{4}$/.test(t.season)
                            ? String(Number(t.season) + 1)
                            : "";
                          const nextName =
                            nextYear && t.name.includes(t.season)
                              ? t.name.replace(t.season, nextYear)
                              : `${t.name} (ครั้งถัดไป)`;
                          setTName(nextName);
                          setTSeason(nextYear);
                          setTTemplateFromId(t.id);
                          setTSetActive(false);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-800 hover:bg-purple-100"
                      >
                        + ใช้รูปแบบนี้สร้างครั้งถัดไป
                      </button>
                      {t.status !== "active" && (
                        <button
                          type="button"
                          onClick={() => updateTournament(t.id, "activate")}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          ตั้งเป็นรายการหลัก
                        </button>
                      )}
                      {t.status !== "archived" && (
                        <button
                          type="button"
                          onClick={() => updateTournament(t.id, "archive")}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          ปิดและเก็บเข้าประวัติ (Archive)
                        </button>
                      )}
                    </div>
                  </div>

                  {t.summary && (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-white/90 p-3 text-xs">
                      <p className="font-bold text-slate-700">
                        สรุปประวัติ: แข่งจบ {t.summary.finishedMatches} / {t.summary.totalMatches} แมตช์
                      </p>
                      {t.summary.champions.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {t.summary.champions.map((ch) => (
                            <span
                              key={ch.category}
                              className="rounded-lg bg-amber-50 px-2.5 py-1 font-bold text-amber-900 ring-1 ring-amber-200"
                            >
                              🏆 {ch.category}: {ch.winner} ({ch.org})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </section>
          </div>
        )}

        {/* TAB 3: IMPORT STAGING */}
        {tab === "import" && (
          <div className="space-y-5">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-black">
                    นำเข้าสายแข่งและรายชื่อปีหน้าจาก Excel / CSV (1-Click Staging Import)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    อัปโหลดไฟล์ <code>.csv</code> จาก Excel หรือวางข้อมูลแถวละ 1 แมตช์ (<code>ประเภท, ทีมA, ทีมB, วันที่, เวลา</code>) ระบบจะตรวจสอบความถูกต้องก่อนบันทึกจริง
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={downloadCsvTemplate}
                    className="rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-800 hover:bg-purple-100"
                  >
                    ดาวน์โหลดไฟล์ตัวอย่าง (.csv)
                  </button>
                  <label className="cursor-pointer rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800">
                    เลือกไฟล์ CSV / Excel
                    <input
                      type="file"
                      accept=".csv,.tsv,.txt"
                      className="hidden"
                      onChange={(e) => handleCsvFileUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>
              <form onSubmit={previewImport} className="space-y-3">
                <textarea
                  rows={4}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="TEAM, DENT_1, MED_1, 21/12/2569, 18.00น"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs outline-none focus:border-purple-600 focus:bg-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-purple-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-purple-800"
                >
                  วิเคราะห์ข้อมูล (สร้าง Preview)
                </button>
              </form>
            </section>

            {jobs.map((job) => (
              <section
                key={job.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-black text-slate-900">{job.fileName}</span> ·{" "}
                    <span className="text-slate-500">
                      {job.rowCount} แถว · สถานะ: <strong>{job.status}</strong>
                    </span>
                  </div>
                  {job.status === "preview" && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => confirmImport(job.id, false)}
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 font-bold text-white"
                      >
                        ยืนยันนำเข้า
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmImport(job.id, true)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-rose-700"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  )}
                </div>
                <div className="space-y-1 text-xs">
                  {job.rows.slice(0, 10).map((r, i) => (
                    <div
                      key={i}
                      className={`rounded-lg px-3 py-1.5 ${
                        r.valid ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-800"
                      }`}
                    >
                      {r.category} | {r.teamA} vs {r.teamB} {r.warning ? `⚠️ ${r.warning}` : "✓"}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {/* TAB 4: AUDIT LOGS & SECURITY STATUS */}
        {tab === "audit" && (
          <div className="space-y-4">
            <section className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-xs text-emerald-950">
              <div className="mb-2 flex items-center gap-2 text-sm font-black">
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
                สถานะระบบป้องกันความปลอดภัย (Active)
              </div>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                <li>✓ Security Headers (HSTS, X-Frame-Options: DENY, NoSniff, NoIndex API)</li>
                <li>✓ Same-Origin CSRF Protection ทุก API เปลี่ยนแปลงข้อมูล</li>
                <li>✓ Rate Limiting ป้องกัน Brute-Force และ Scraping รายชื่อนักกีฬา</li>
                <li>✓ scrypt Password Hash + HMAC-SHA256 Signed HttpOnly Cookies</li>
                <li>✓ Optimistic Locking (version check) ป้องกันกรรมการเขียนทับกัน</li>
                <li>✓ จำกัดคะแนน 0–30 ฝั่งเซิร์ฟเวอร์ + บังคับสิทธิ์ Admin/Referee</li>
              </ul>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-black">
                ประวัติการบันทึก/แก้ไขคะแนนล่าสุด ({events.length})
              </h2>
              {events.length === 0 ? (
                <p className="text-xs text-slate-500">ยังไม่มีประวัติการบันทึกคะแนน</p>
              ) : (
                <div className="max-h-[480px] space-y-2 overflow-y-auto">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-black text-purple-800">{ev.matchId}</span>{" "}
                        <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px]">
                          {ev.action}
                        </span>{" "}
                        <span className="text-slate-700">
                          ({ev.prevScoreA ?? "-"}-{ev.prevScoreB ?? "-"} →{" "}
                          <strong>
                            {ev.nextScoreA ?? "-"}-{ev.nextScoreB ?? "-"}
                          </strong>
                          )
                        </span>
                        {ev.note && <span className="ml-2 text-slate-500">{ev.note}</span>}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        โดย <strong>{ev.actor}</strong> ·{" "}
                        {new Date(ev.timestamp).toLocaleString("th-TH")}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
