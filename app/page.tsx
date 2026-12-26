import BtmsDashboard from "@/components/BtmsDashboard";
import { getServerSession } from "@/lib/auth";
import { hydrateMatches } from "@/lib/data";
import { mergeOrgMaps } from "@/lib/orgs";
import { readCourts, readOrgOverrides, readOverlaysAsync, readTournaments } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [user, overlays, orgOverrides, courts, tournaments] = await Promise.all([
    getServerSession(),
    readOverlaysAsync(),
    readOrgOverrides(),
    readCourts(),
    readTournaments(),
  ]);
  const initialMatches = hydrateMatches(overlays);
  const orgMaps = mergeOrgMaps(orgOverrides);
  return (
    <BtmsDashboard
      initialMatches={initialMatches}
      initialUser={user}
      initialOrgNames={orgMaps.names}
      initialOrgLogos={orgMaps.logos}
      initialOrgShorts={orgMaps.shortNames}
      initialCourts={courts}
      initialTournaments={tournaments}
    />
  );
}
