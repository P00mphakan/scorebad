import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { ATHLETE_ID } from "@/lib/roster";
import { readPhoto, RosterError, savePhoto } from "@/lib/roster-store";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

const MAX_DATA_URL = 300_000; // the page shrinks photos to well under this
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** The image and its real type, judged by its first bytes rather than the label it came with. */
function decode(dataUrl: string): { type: string; bytes: Buffer } | null {
  const match = /^data:image\/[a-z]+;base64,([A-Za-z0-9+/]+=*)$/.exec(dataUrl);
  if (!match) return null;
  const bytes = Buffer.from(match[1], "base64");
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { type: "image/jpeg", bytes };
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") {
    return { type: "image/webp", bytes };
  }
  return null;
}

/** Athlete photos are personal data: only staff and the athlete's own team manager see them. */
export async function GET(req: Request) {
  const user = await getServerSession();
  if (!user) return fail("กรุณาเข้าสู่ระบบ", 401);
  const params = new URL(req.url).searchParams;
  const org = params.get("org") ?? "";
  const id = params.get("id") ?? "";
  if (!isStaff(user.role) && !(user.role === "manager" && user.managedOrg === org)) {
    return fail("ไม่มีสิทธิ์ดูรูปนี้", 403);
  }
  const stored = ATHLETE_ID.test(id) ? await readPhoto(params.get("tournament") ?? "", org, id) : null;
  const photo = stored ? decode(stored) : null;
  if (!photo) return fail("ไม่พบรูป", 404);
  return new NextResponse(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": photo.type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    },
  });
}

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const limited = checkRateLimit(req, "athlete_photo", 120, 60 * 1000);
  if (limited) return limited;
  const user = await getServerSession();
  if (!user) return fail("กรุณาเข้าสู่ระบบ", 401);
  if (user.role !== "manager" || !user.managedOrg) return fail("เฉพาะผู้จัดการทีมเท่านั้นที่เพิ่มรูปได้", 403);
  const body = (await req.json()) as { tournamentId?: unknown; athleteId?: unknown; data?: unknown };
  const { athleteId, data } = body;
  if (typeof athleteId !== "string" || !ATHLETE_ID.test(athleteId)) return fail("ข้อมูลสมาชิกไม่ถูกต้อง", 400);
  if (typeof data !== "string" || data.length > MAX_DATA_URL || !decode(data)) {
    return fail("ไฟล์รูปไม่ถูกต้องหรือใหญ่เกินไป", 400);
  }
  try {
    const photo = await savePhoto(String(body.tournamentId ?? ""), user.managedOrg, athleteId, data);
    return NextResponse.json({ photo });
  } catch (e) {
    if (e instanceof RosterError) return fail(e.message, e.status);
    throw e;
  }
}
