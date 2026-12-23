import { redirect } from "next/navigation";
import BtmsDashboard from "@/components/BtmsDashboard";
import { getServerSession } from "@/lib/auth";
import { mergeOrgMaps } from "@/lib/orgs";
import { loadMatches, loadPublicSeason } from "@/lib/season";
import { readCourts, readOrgOverrides } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const view = await loadPublicSeason((await searchParams).year);
  if (!view) redirect("/");
  const { tournament } = view.season;
  const [user, initialMatches, orgOverrides, courts] = await Promise.all([
    getServerSession(),
    loadMatches(view.season),
    readOrgOverrides(),
    readCourts(),
  ]);
  const orgMaps = mergeOrgMaps(orgOverrides);
  return (
    <BtmsDashboard
      key={tournament.id}
      season={{
        year: tournament.season,
        name: tournament.name,
        teamDates: tournament.teamDates,
        pairDates: tournament.pairDates,
        current: view.current,
        years: view.years,
      }}
      initialMatches={initialMatches}
      initialUser={user}
      initialOrgNames={orgMaps.names}
      initialOrgLogos={orgMaps.logos}
      initialOrgShorts={orgMaps.shortNames}
      initialCourts={courts}
    />
  );
}
