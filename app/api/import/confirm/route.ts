import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { isAdmin } from "@/lib/roles";
import { readImportJobs, saveImportJobs } from "@/lib/store";

export async function POST(req: Request) {
  const user = await getServerSession();
  if (!user || !isAdmin(user.role)) {
    return NextResponse.json({ error: "เฉพาะ Admin เท่านั้น" }, { status: 403 });
  }

  const body = (await req.json()) as { jobId?: string; cancel?: boolean };
  if (!body.jobId) {
    return NextResponse.json({ error: "กรุณาระบุ jobId" }, { status: 400 });
  }

  const jobs = await readImportJobs();
  const idx = jobs.findIndex((j) => j.id === body.jobId);
  if (idx === -1) {
    return NextResponse.json({ error: "ไม่พบรายการ preview นี้" }, { status: 404 });
  }

  const target = jobs[idx];
  const hasInvalid = target.rows.some((r) => !r.valid);
  if (!body.cancel && hasInvalid) {
    return NextResponse.json(
      { error: "พบแถวข้อมูลไม่สมบูรณ์ กรุณาตรวจสอบและแก้ไขก่อนยืนยันนำเข้า" },
      { status: 400 }
    );
  }

  jobs[idx] = { ...target, status: body.cancel ? "cancelled" : "confirmed" };
  await saveImportJobs(jobs);

  return NextResponse.json({ job: jobs[idx] });
}
