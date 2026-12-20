import { NextResponse } from "next/server";
import { getDbBackendLabel } from "@/lib/db";
import { CATEGORIES, TOURNAMENT_COURTS } from "@/lib/types";

export async function GET() {
  return NextResponse.json({
    backend: getDbBackendLabel(),
    tournaments: [
      {
        id: "cmu-badminton-2569",
        name: "การแข่งขันกีฬาแบดมินตันบุคลากร มหาวิทยาลัยเชียงใหม่ ประจำปี 2569",
        shortName: "CMU Badminton 2569",
        status: "published",
        teamDates: ["14/12/2569", "17/12/2569", "18/12/2569", "19/12/2569"],
        pairDates: ["21/12/2569", "22/12/2569", "23/12/2569", "24/12/2569", "25/12/2569"],
        courts: [...TOURNAMENT_COURTS],
        categories: CATEGORIES,
        scoringRule: {
          minScore: 0,
          maxScore: 30,
          teamBestOf: 3,
          teamOrder: ["MD", "WD", "XD"],
        },
      },
    ],
  });
}
