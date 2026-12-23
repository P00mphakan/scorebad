"use client";

import { useState } from "react";
import { STAFF_DUTY_LABELS } from "@/lib/roles";
import { ORG_NAMES, ORG_OPTIONS, type SessionUser, type StaffDuty } from "@/lib/types";

const FIELD =
  "mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal";

/** Lets a general user apply to become a team manager or staff. */
export default function StaffRequestCard({ initialUser }: { initialUser: SessionUser }) {
  const [request, setRequest] = useState(initialUser.staffRequest);
  const [editing, setEditing] = useState(!initialUser.staffRequest);
  const [duty, setDuty] = useState<StaffDuty>(initialUser.staffRequest?.duty ?? "manager");
  const [org, setOrg] = useState(
    () =>
      initialUser.staffRequest?.org ??
      ORG_OPTIONS.find(([, name]) => name === initialUser.organization?.trim())?.[0] ??
      ""
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function apply() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/staff-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duty, org }),
      });
      const data = (await res.json()) as { user?: SessionUser; error?: string };
      if (res.ok && data.user) {
        setRequest(data.user.staffRequest);
        setEditing(false);
      } else setError(data.error ?? "ส่งใบสมัครไม่สำเร็จ");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="staff" className="scroll-mt-20 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-base font-black">สมัครเป็นผู้จัดการทีมหรือเจ้าหน้าที่</h2>
      {request && (
        <p className="mt-2 text-sm text-slate-600">
          ส่งใบสมัคร “{STAFF_DUTY_LABELS[request.duty]}
          {request.org && ` ${ORG_NAMES[request.org]}`}” แล้วเมื่อ{" "}
          {new Date(request.at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })}{" "}
          {request.duty === "manager" ? "กำลังรอ Admin หรือเจ้าหน้าที่อนุมัติ" : "กำลังรอ Admin จัดการแข่งอนุมัติ"}
        </p>
      )}
      {!editing ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="mt-3 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50"
        >
          แก้ไขใบสมัคร
        </button>
      ) : (
        <>
          <div className="mt-4 grid items-end gap-3 sm:grid-cols-2">
            <label className="text-xs font-bold text-slate-700">
              สมัครเป็น
              <select value={duty} onChange={(e) => setDuty(e.target.value as StaffDuty)} className={FIELD}>
                {Object.entries(STAFF_DUTY_LABELS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {duty === "manager" && (
              <label className="text-xs font-bold text-slate-700">
                คณะ/หน่วยงานที่ดูแล
                <select value={org} onChange={(e) => setOrg(e.target.value)} className={FIELD}>
                  <option value="" disabled>
                    เลือกคณะ/หน่วยงาน
                  </option>
                  {ORG_OPTIONS.map(([code, name]) => (
                    <option key={code} value={code}>
                      {name} ({code})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <p className="mt-3 text-sm text-slate-600">
            {duty === "manager"
              ? "เมื่อได้รับอนุมัติ จะส่งรายชื่อนักกีฬาและรายงานตัวแทนทีมของหน่วยงานนี้ได้"
              : "เมื่อ Admin จัดการแข่งอนุมัติ จะบันทึกคะแนนและรับรายงานตัวนักกีฬาได้"}
          </p>
          <button
            type="button"
            disabled={busy || (duty === "manager" && !org)}
            onClick={apply}
            className="mt-4 rounded-xl bg-purple-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-60"
          >
            {busy ? "กำลังส่ง..." : "ส่งใบสมัคร"}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}
