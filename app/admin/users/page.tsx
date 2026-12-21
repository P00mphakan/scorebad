import Link from "next/link";
import { Lock } from "lucide-react";
import UsersAdmin from "@/components/UsersAdmin";
import { getServerSession, listPublicUsers } from "@/lib/auth";
import { readCourts } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const user = await getServerSession();
  if (!user || user.role !== "admin") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f4f7fc] p-4">
        <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 text-rose-600">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-black text-slate-900">
            เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            หน้าจัดการผู้ใช้งานและสิทธิ์เข้าใช้งานได้เฉพาะ Admin
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Link
              href="/login"
              className="rounded-xl bg-purple-700 px-5 py-2.5 text-sm font-bold text-white"
            >
              เข้าสู่ระบบ
            </Link>
            <Link
              href="/"
              className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-bold text-slate-700"
            >
              กลับหน้าหลัก
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const [users, courts] = await Promise.all([listPublicUsers(), readCourts()]);
  return <UsersAdmin currentUser={user} initialUsers={users} initialCourts={courts} />;
}
