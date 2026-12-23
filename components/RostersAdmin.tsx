"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import RosterView, { countByCategory } from "@/components/RosterView";
import type { Roster } from "@/lib/roster";

export default function RostersAdmin({
  groups,
  orgNames,
  canReopen,
}: {
  groups: { id: string; name: string; editable: boolean; rosters: Roster[] }[];
  orgNames: Record<string, string>;
  canReopen: boolean;
}) {
  const [data, setData] = useState(groups);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function reopen(r: Roster) {
    if (!window.confirm(`ปลดล็อกให้ ${orgNames[r.org] ?? r.org} แก้ไขรายชื่อ?\nคณะต้องกดส่งใหม่ก่อนจึงจะรายงานตัวได้`)) {
      return;
    }
    setMsg(null);
    try {
      const res = await fetch("/api/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reopen", tournamentId: r.tournamentId, org: r.org }),
      });
      const body = (await res.json()) as { roster?: Roster; error?: string };
      if (res.ok && body.roster) {
        const next = body.roster;
        setData((prev) =>
          prev.map((g) =>
            g.id === next.tournamentId
              ? { ...g, rosters: g.rosters.map((x) => (x.org === next.org ? next : x)) }
              : g
          )
        );
        setMsg({ ok: true, text: `ปลดล็อกรายชื่อ ${orgNames[r.org] ?? r.org} แล้ว` });
      } else {
        setMsg({ ok: false, text: body.error ?? "ปลดล็อกไม่สำเร็จ" });
      }
    } catch {
      setMsg({ ok: false, text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้" });
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="border-b border-slate-200 bg-white px-4 py-3 md:px-8">
        <div className="mx-auto flex max-w-4xl items-center gap-3">
          <Link
            href="/"
            aria-label="กลับหน้าหลัก"
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="text-lg font-black">รายชื่อที่คณะส่ง</h1>
        </div>
      </header>
      <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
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
        {data.length === 0 && (
          <p className="text-sm text-slate-600">
            ยังไม่มีปีการแข่งขันที่เปิดรับรายชื่อ เมื่อ Admin เพิ่มปีการแข่งขันและกำหนดช่วงส่งรายชื่อ
            ผู้จัดการทีมจะเริ่มกรอกรายชื่อได้
          </p>
        )}
        {data.map((g) => (
          <section key={g.id} className="rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-4 md:px-5">
              <h2 className="text-base font-black">{g.name}</h2>
              <p className="mt-1 text-sm text-slate-600">
                ส่งแล้ว {g.rosters.filter((r) => r.status === "submitted").length} หน่วยงาน · กำลังแก้ไข{" "}
                {g.rosters.filter((r) => r.status === "draft").length} หน่วยงาน
              </p>
              <p className="mt-1 text-sm text-slate-600">
                {countByCategory(g.rosters.filter((r) => r.status === "submitted").flatMap((r) => r.entries))}
              </p>
            </div>
            {g.rosters.length === 0 && (
              <p className="px-4 py-4 text-sm text-slate-600 md:px-5">ยังไม่มีคณะใดเริ่มกรอกรายชื่อ</p>
            )}
            <ul className="divide-y divide-slate-100">
              {g.rosters.map((r) => (
                <li key={r.org} className="px-4 py-3 md:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold">{orgNames[r.org] ?? r.org}</p>
                      <p className="text-xs text-slate-600">
                        สมาชิก {r.athletes.length} คน ·{" "}
                        {r.status === "submitted"
                          ? `${countByCategory(r.entries)} · ส่งเมื่อ ${new Date(r.submittedAt!).toLocaleString("th-TH", {
                              dateStyle: "medium",
                              timeStyle: "short",
                              timeZone: "Asia/Bangkok",
                            })} โดย ${r.submittedByName}`
                          : "ยังไม่ได้ส่ง"}
                      </p>
                    </div>
                    {canReopen && g.editable && r.status === "submitted" && (
                      <button
                        type="button"
                        onClick={() => reopen(r)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                      >
                        ปลดล็อกให้แก้ไข
                      </button>
                    )}
                  </div>
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-xs font-bold text-purple-700">
                      ดูรายชื่อ
                    </summary>
                    <div className="mt-3">
                      <RosterView roster={r} />
                    </div>
                    {r.history.length > 0 && (
                      <p className="mt-2 text-xs text-slate-600">
                        ประวัติ:{" "}
                        {r.history
                          .map(
                            (h) =>
                              `${h.action === "submit" ? "ส่ง" : "ปลดล็อก"} ${new Date(h.at).toLocaleString(
                                "th-TH",
                                { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Bangkok" }
                              )} (${h.by})`
                          )
                          .join(", ")}
                      </p>
                    )}
                  </details>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
