import { redirect } from "next/navigation";
import MyCheckin from "@/components/MyCheckin";
import { getServerSession } from "@/lib/auth";
import { loadMyCheckin } from "@/lib/my-checkin";
import { mergeOrgMaps } from "@/lib/orgs";
import { loadSeason } from "@/lib/season";
import { readCheckinGates, readOrgOverrides } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function CheckinPage() {
  const user = await getServerSession();
  if (!user) redirect("/login?next=checkin");
  const [mine, orgOverrides, gates] = await Promise.all([
    loadSeason().then((season) => loadMyCheckin(user, season)),
    readOrgOverrides(),
    readCheckinGates(),
  ]);
  const { names, logos } = mergeOrgMaps(orgOverrides);
  return (
    <MyCheckin
      playerName={user.cmuName ?? user.playerName}
      account={user.cmuAccount}
      isManager={user.role === "manager"}
      initial={mine}
      initialGates={gates}
      orgNames={names}
      orgLogos={logos}
    />
  );
}
