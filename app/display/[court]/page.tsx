import { notFound } from "next/navigation";
import DisplayScreen from "@/components/DisplayScreen";
import { TOURNAMENT_COURTS } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DisplayCourtPage({
  params,
}: {
  params: Promise<{ court: string }>;
}) {
  const { court } = await params;
  const num = Number(court);
  if (!TOURNAMENT_COURTS.includes(num as (typeof TOURNAMENT_COURTS)[number])) {
    notFound();
  }
  return <DisplayScreen courtFilter={num} />;
}
