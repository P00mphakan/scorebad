export type CategoryId =
  | "TEAM"
  | "MD"
  | "MD35"
  | "OPEN"
  | "WD"
  | "WD40"
  | "XD"
  | "XD35"
  | "XD40";

export type CategoryMeta = {
  id: CategoryId;
  name: string;
  shortName: string;
  description: string;
  drawSize: number;
  totalMatches: number;
  isTeam: boolean;
};

export type RubberType = "MD" | "WD" | "XD";

export type RubberScore = {
  type: RubberType;
  label: string;
  order: number;
  scoreA: number | null;
  scoreB: number | null;
  winner: "A" | "B" | null;
  status: "pending" | "finished";
};

export type GameScore = {
  game: 1 | 2 | 3;
  scoreA: number | null;
  scoreB: number | null;
  winner: "A" | "B" | null;
  status: "pending" | "finished";
};

export const DEFAULT_GAMES: GameScore[] = [
  { game: 1, scoreA: null, scoreB: null, winner: null, status: "pending" },
  { game: 2, scoreA: null, scoreB: null, winner: null, status: "pending" },
  { game: 3, scoreA: null, scoreB: null, winner: null, status: "pending" },
];

export type MatchStatus = "pending" | "live" | "finished" | "bye";

export type BracketSlot = {
  name: string;
  org: string;
  seed?: number;
  isBye?: boolean;
};

export type MatchSchedule = {
  date: string; // e.g. "14/12/2569"
  day: string; // e.g. "Day1"
  orderPlay: number;
  time: string; // e.g. "18.00น"
  code: string; // e.g. "Day1-1-18.00น"
};

export type BaseMatchDef = {
  id: string; // e.g. "TEAM#1"
  category: CategoryId;
  matchNumber: number;
  round: string;
  roundIndex: number; // 0 = first round of that bracket
  slotA?: BracketSlot;
  slotB?: BracketSlot;
  nextMatchId?: string;
  nextSlot?: "A" | "B";
  schedule?: MatchSchedule;
};

export const TOURNAMENT_COURTS = [1, 2, 3, 4, 5, 6] as const;
export type CourtNumber = number;

export type CourtConfig = {
  number: number;
  name: string;
  active: boolean;
};

export type CheckinDisplayMode = "day_play" | "all";

export type CheckinGateMode = "closed" | "open" | "scheduled";

export type CheckinDayGate = {
  date: string; // e.g. "22/12/2569"
  mode: CheckinGateMode; // default "closed"
  openAt?: string; // "HH:MM" (Asia/Bangkok)
  closeAt?: string; // optional "HH:MM" (Asia/Bangkok)
  updatedAt?: string;
  updatedBy?: string;
};

export type TournamentRecord = {
  id: string;
  name: string;
  season: string; // e.g. "2569"
  status: "active" | "archived" | "draft";
  teamDates: string[];
  pairDates: string[];
  checkinDisplayMode?: CheckinDisplayMode; // default "day_play"
  frozen?: boolean; // Read-Only Freeze after tournament ends (disables scoring & stops Vercel polling)
  checkinClosedForTournament?: boolean; // Permanently closes /checkin for finished tournament until next tournament
  templateFromId?: string;
  createdAt: string;
  archivedAt?: string;
  summary?: {
    totalMatches: number;
    finishedMatches: number;
    champions: { category: string; winner: string; org: string }[];
    podiums?: {
      category: string;
      gold?: { name: string; org: string };
      silver?: { name: string; org: string };
      bronze: { name: string; org: string }[];
    }[];
  };
};

export type MatchResultOverlay = {
  status: "pending" | "live" | "finished";
  scoreA: number | null;
  scoreB: number | null;
  winner: "A" | "B" | null;
  rubbers?: RubberScore[];
  games?: GameScore[];
  court?: number | null;
  version?: number;
  updatedAt?: string;
  updatedBy?: string;
};

export type HydratedMatch = BaseMatchDef & {
  teamA: BracketSlot | null;
  teamB: BracketSlot | null;
  status: MatchStatus;
  scoreA: number | null;
  scoreB: number | null;
  winner: "A" | "B" | null;
  winnerSlot: BracketSlot | null;
  rubbers?: RubberScore[];
  games?: GameScore[];
  teamWinsA?: number;
  teamWinsB?: number;
  teamSummary?: string;
  court?: number | null;
  version: number;
  updatedAt?: string;
  updatedBy?: string;
};

export type UserRole = "admin" | "referee" | "pending";

export type SessionUser = {
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  organization?: string;
  phone?: string;
  assignedCourts?: number[];
};

export type ScoreEventLog = {
  id: string;
  matchId: string;
  rubberIndex?: number;
  action: "point_add" | "point_sub" | "set_score" | "undo" | "finish" | "reset";
  side?: "A" | "B";
  prevScoreA: number | null;
  prevScoreB: number | null;
  nextScoreA: number | null;
  nextScoreB: number | null;
  version: number;
  actor: string;
  timestamp: string;
  note?: string;
};

export type CheckinRecord = {
  key: string; // e.g. "TEAM:DENT_2:MD" or "MD:กรกช มาลี-นพคุณ วรสา"
  category: CategoryId;
  entryName: string;
  org: string;
  rubber?: RubberType;
  status: "checked_in" | "absent";
  checkedInAt: string; // ISO timestamp
  checkedInBy: string; // admin/officer username
  checkedInByName: string; // officer display name
  history: {
    status: "checked_in" | "absent";
    at: string;
    by: string;
    byName: string;
    note?: string;
  }[];
};

export type ImportPreviewJob = {
  id: string;
  fileName: string;
  fileType: string;
  uploadedBy: string;
  uploadedAt: string;
  status: "preview" | "confirmed" | "cancelled";
  rowCount: number;
  rows: {
    category: string;
    matchNumber?: number;
    teamA: string;
    teamB: string;
    date?: string;
    time?: string;
    valid: boolean;
    warning?: string;
  }[];
};

export const CATEGORIES: CategoryMeta[] = [
  { id: "TEAM", name: "ประเภททีม", shortName: "TEAM", description: "ชายคู่ · หญิงคู่ · คู่ผสม (รวมคะแนนดิบ 3 คู่ · เท่ากันดูจำนวนคู่ 30 แต้ม)", drawSize: 64, totalMatches: 63, isTeam: true },
  { id: "MD", name: "ชายคู่ ทั่วไป", shortName: "MD", description: "ประเภทชายคู่ ไม่จำกัดอายุ", drawSize: 32, totalMatches: 31, isTeam: false },
  { id: "WD", name: "หญิงคู่ ทั่วไป", shortName: "WD", description: "ประเภทหญิงคู่ ไม่จำกัดอายุ", drawSize: 32, totalMatches: 31, isTeam: false },
  { id: "XD", name: "คู่ผสม ทั่วไป", shortName: "XD", description: "ประเภทคู่ผสม ไม่จำกัดอายุ", drawSize: 64, totalMatches: 63, isTeam: false },
  { id: "MD35", name: "ชายคู่ 35+", shortName: "MD35", description: "ประเภทชายคู่ รุ่นอายุ 35 ปีขึ้นไป", drawSize: 16, totalMatches: 15, isTeam: false },
  { id: "XD35", name: "คู่ผสม 35+", shortName: "XD35", description: "ประเภทคู่ผสม รุ่นอายุ 35 ปีขึ้นไป", drawSize: 8, totalMatches: 7, isTeam: false },
  { id: "WD40", name: "หญิงคู่ 40+", shortName: "WD40", description: "ประเภทหญิงคู่ รุ่นอายุ 40 ปีขึ้นไป", drawSize: 16, totalMatches: 15, isTeam: false },
  { id: "XD40", name: "คู่ผสม 40+", shortName: "XD40", description: "ประเภทคู่ผสม รุ่นอายุ 40 ปีขึ้นไป", drawSize: 16, totalMatches: 15, isTeam: false },
  { id: "OPEN", name: "ประเภท Open", shortName: "OPEN", description: "คู่ผสม/ชายคู่ รุ่น Open", drawSize: 16, totalMatches: 15, isTeam: false },
];

export const DEFAULT_RUBBERS: RubberScore[] = [
  { type: "MD", label: "ชายคู่", order: 1, scoreA: null, scoreB: null, winner: null, status: "pending" },
  { type: "WD", label: "หญิงคู่", order: 2, scoreA: null, scoreB: null, winner: null, status: "pending" },
  { type: "XD", label: "คู่ผสม", order: 3, scoreA: null, scoreB: null, winner: null, status: "pending" },
];

export const ORG_NAMES: Record<string, string> = {
  PHARX: "คณะเภสัชศาสตร์",
  CAMT: "วิทยาลัยศิลปะ สื่อ และเทคโนโลยี",
  DENT: "คณะทันตแพทยศาสตร์",
  SOC: "คณะสังคมศาสตร์",
  ITSC: "สำนักบริการเทคโนโลยีสารสนเทศ",
  HUMAN: "คณะมนุษยศาสตร์",
  OOU: "สำนักงานมหาวิทยาลัย",
  FOFA: "คณะวิจิตรศิลป์",
  MIdS: "วิทยาลัยพหุวิทยาการและสหวิทยาการ",
  VetMed: "คณะสัตวแพทยศาสตร์",
  RIHES: "สถาบันวิจัยวิทยาศาสตร์สุขภาพ",
  CMUBS: "คณะบริหารธุรกิจ",
  LI: "สถาบันภาษา",
  STeP: "อุทยานวิทยาศาสตร์และเทคโนโลยี",
  SCI: "คณะวิทยาศาสตร์",
  AGRI: "คณะเกษตรศาสตร์",
  ENG: "คณะวิศวกรรมศาสตร์",
  EDU: "คณะศึกษาศาสตร์",
  AMS: "คณะเทคนิคการแพทย์",
  LE: "คณะนิติศาสตร์",
  ICDI: "วิทยาลัยนานาชาตินวัตกรรมดิจิทัล",
  AGRO: "คณะอุตสาหกรรมเกษตร",
  FON: "คณะพยาบาลศาสตร์",
  ECON: "คณะเศรษฐศาสตร์",
  ARCH: "คณะสถาปัตยกรรมศาสตร์",
  Med: "คณะแพทยศาสตร์",
  MED: "คณะแพทยศาสตร์",
  REG: "สำนักทะเบียนและประมวลผล",
  ACCL: "สำนักส่งเสริมศิลปวัฒนธรรมและล้านนาสร้างสรรค์ มหาวิทยาลัยเชียงใหม่",
  MC: "คณะการสื่อสารมวลชน",
};
