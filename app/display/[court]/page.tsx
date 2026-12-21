import Link from "next/link";
import DisplayScreen from "@/components/DisplayScreen";
import { readCourts } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function DisplayCourtPage({
  params,
}: {
  params: Promise<{ court: string }>;
}) {
  const { court } = await params;
  const num = Number(court);
  const courts = await readCourts();
  const target = courts.find((c) => c.number === num);

  if (!target || !target.active) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0f0b24] p-4 text-white">
        <div className="max-w-md rounded-3xl border border-white/15 bg-white/5 p-8 text-center">
          <h1 className="text-2xl font-black">
            {target ? `${target.name} ปิดใช้งานชั่วคราว` : `ไม่พบสนามหมายเลข ${court}`}
          </h1>
          <p className="mt-2 text-sm text-purple-200">
            Admin สามารถเปิดหรือเพิ่มสนามได้ในหน้า จัดการระบบ (/admin/manage)
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link
              href="/display"
              className="rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-bold text-white"
            >
              ดูสนามที่เปิดอยู่ทั้งหมด
            </Link>
            <Link
              href="/"
              className="rounded-xl bg-white/10 px-5 py-2.5 text-sm font-bold text-white"
            >
              กลับหน้าหลัก
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <DisplayScreen courtFilter={num} />;
}
