import { redirect } from "next/navigation";
import RostersAdmin from "@/components/RostersAdmin";
import { getServerSession } from "@/lib/auth";
import { mergeOrgMaps } from "@/lib/orgs";
import { isAdmin, isStaff } from "@/lib/roles";
import { BUILT_IN_TOURNAMENT_ID, usesRoster, type Roster } from "@/lib/roster";
import { readRosters } from "@/lib/roster-store";
import { readOrgOverrides, readTournaments } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function RostersPage() {
  const user = await getServerSession();
  if (!user) redirect("/login");
  if (!isStaff(user.role)) redirect("/");
  const [tournaments, overrides] = await Promise.all([readTournaments(), readOrgOverrides()]);
  const admin = isAdmin(user.role);
  // Staff verify who the players are; contact details stay with admins and the team manager
  const visible = (r: Roster): Roster =>
    admin ? r : { ...r, athletes: r.athletes.map((a) => ({ ...a, email: "", phone: "" })) };
  const groups = await Promise.all(
    tournaments
      .filter((t) => t.id !== BUILT_IN_TOURNAMENT_ID)
      .map(async (t) => ({ id: t.id, name: t.name, editable: usesRoster(t), rosters: (await readRosters(t.id)).map(visible) }))
  );
  return (
    <RostersAdmin
      groups={groups}
      orgNames={mergeOrgMaps(overrides).names}
      canReopen={admin}
    />
  );
}
