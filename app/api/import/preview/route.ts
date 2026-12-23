import crypto from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { isAdmin } from "@/lib/roles";
import { readImportJobs, saveImportJobs } from "@/lib/store";
import type { ImportPreviewJob } from "@/lib/types";

export async function GET() {
  const user = await getServerSession();
  if (!user || !isAdmin(user.role)) {
    return NextResponse.json({ error: "เฉพาะ Admin เท่านั้น" }, { status: 403 });
  }
  return NextResponse.json({ jobs: await readImportJobs() });
}

/**
 * Staging preview: parses submitted rows WITHOUT modifying live tournament data
 * until Admin explicitly calls POST /api/import/confirm.
 */
export async function POST(req: Request) {
  const user = await getServerSession();
  if (!user || !isAdmin(user.role)) {
    return NextResponse.json({ error: "เฉพาะ Admin เท่านั้น" }, { status: 403 });
  }

  const body = (await req.json()) as {
    fileName?: string;
    fileType?: string;
    rows?: {
      category?: string;
      matchNumber?: number;
      teamA?: string;
      teamB?: string;
      date?: string;
      time?: string;
    }[];
  };

  const rows = (body.rows ?? []).map((r) => {
    const valid = Boolean(r.category && r.teamA && r.teamB);
    return {
      category: r.category ?? "",
      matchNumber: r.matchNumber,
      teamA: r.teamA ?? "",
      teamB: r.teamB ?? "",
      date: r.date,
      time: r.time,
      valid,
      ...(valid ? {} : { warning: "ข้อมูลไม่ครบ (ต้องมี category, teamA, teamB)" }),
    };
  });

  const job: ImportPreviewJob = {
    id: crypto.randomUUID(),
    fileName: body.fileName ?? "import-staging",
    fileType: body.fileType ?? "pdf",
    uploadedBy: user.username,
    uploadedAt: new Date().toISOString(),
    status: "preview",
    rowCount: rows.length,
    rows,
  };

  const jobs = await readImportJobs();
  await saveImportJobs([job, ...jobs]);

  return NextResponse.json({ job });
}
