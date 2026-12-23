import { redirect } from "next/navigation";
import SeasonList from "@/components/SeasonList";
import { getServerSession } from "@/lib/auth";
import { isAdmin } from "@/lib/roles";
import { readTournaments } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function SeasonsPage() {
  const user = await getServerSession();
  if (!user) redirect("/login");
  if (!isAdmin(user.role)) redirect("/");
  return <SeasonList tournaments={await readTournaments()} />;
}
