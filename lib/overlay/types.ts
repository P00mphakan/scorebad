export type MedalType = 'none' | 'gold' | 'silver' | 'bronze';

export type TournamentTitleMode = 'cmu' | 'neutral' | 'custom' | 'hidden';

export type BadmintonCategory = 'MS' | 'WS' | 'MD' | 'WD' | 'XD' | '';

export interface TeamSideData {
  abbr: string;
  orgName?: string;
  logoUrl?: string;
  players: string[];
  setsWon: number;
}

export interface GameScorePair {
  a: number;
  b: number;
}

export interface FitnessTelemetryData {
  activityLabel: string;
  avgHrBpm: number;
  maxHrBpm: number;
  caloriesKcal: number;
  calorieGoalKcal: number;
  durationMin: number;
  venueTag: string;
}

export interface MatchOverlayData {
  id?: string;
  tournamentMode: TournamentTitleMode;
  tournamentTitle: string;
  matchDay: string;
  matchOrder: string;
  teamA: TeamSideData;
  teamB: TeamSideData;
  gameScores: GameScorePair[];
  medal: MedalType;
  maxSmashKmh?: number;
  category?: BadmintonCategory;
  categoryId?: string;
  categoryLabel?: string;
  round?: string;
  durationMin?: number;
  courtVenue?: string;
  gearTag?: string;
  showTotalPoints?: boolean;
  status?: 'pending' | 'live' | 'finished' | 'bye';
  fitness?: FitnessTelemetryData;
}

export interface FieldVisibility {
  showTournamentTitle: boolean;
  showMatchMeta: boolean;
  showTeamAbbr: boolean;
  showOrgLogo: boolean;
  showPlayerNames: boolean;
  showSetScore: boolean;
  showGameScores: boolean;
  showMedal: boolean;
  showMaxSmash: boolean;
  showExtraStats: boolean;
}

export type TemplateId =
  | 'strava-minimal'
  | 'bwf-broadcast'
  | 'editorial-ink'
  | 'liquid-glass'
  | 'kinetic-poster'
  | 'vertical-rail'
  | 'match-ticket'
  | 'corner-stamp'
  | 'bwf-tour'
  | 'podium-glass'
  | 'medal-gold'
  | 'medal-silver'
  | 'medal-bronze'
  | 'fitness-card'
  | 'fitness-hr'
  | 'fitness-cal'
  | 'fitness-activity'
  | 'fitness-text';

export function isFitnessTemplate(id: TemplateId): boolean {
  return (
    id === 'fitness-card' ||
    id === 'fitness-hr' ||
    id === 'fitness-cal' ||
    id === 'fitness-activity' ||
    id === 'fitness-text'
  );
}

export interface OverlayLayer {
  id: string;
  name: string;
  templateId: TemplateId;
  visible: boolean;
  style: StyleConfig;
  visibility: FieldVisibility;
  transform: OverlayTransform;
}

export interface PodiumWinnerEntry {
  abbr: string;
  orgName?: string;
  logoUrl?: string;
  players?: string[];
  scoreText?: string;
  rank: 1 | 2 | 3;
}

export interface CategoryPodium {
  categoryId: string;
  categoryLabel: string;
  first: PodiumWinnerEntry[];
  second: PodiumWinnerEntry[];
  third: PodiumWinnerEntry[];
}

export type ThemeMode = 'white' | 'black' | 'auto';

export type SnapPosition =
  | 'top'
  | 'center'
  | 'bottom'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export type RailSide = 'left' | 'right';

export interface StyleConfig {
  themeMode: ThemeMode;
  accentColor: string;
  scale: number;
  dropShadow: boolean;
  edgeScrim: number;
  railSide: RailSide;
}

export interface OverlayTransform {
  x: number;
  y: number;
  scale: number;
}

export interface OverlayState {
  templateId: TemplateId;
  match: MatchOverlayData;
  visibility: FieldVisibility;
  style: StyleConfig;
  transform: OverlayTransform;
  podium?: CategoryPodium | null;
}

export interface AccentPreset {
  id: string;
  label: string;
  hex: string;
}

export const TOURNAMENT_TITLES: Record<'cmu' | 'neutral', string> = {
  cmu: 'CMU Badminton TOURNAMENT 2569',
  neutral: 'Badminton Tournament 2569',
};

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'lime', label: 'Neon Lime', hex: '#C8FF00' },
  { id: 'gold', label: 'Gold', hex: '#F5C542' },
  { id: 'purple', label: 'CMU Purple', hex: '#7C4DFF' },
  { id: 'crimson', label: 'Crimson', hex: '#FF3B30' },
  { id: 'cyan', label: 'Cyan', hex: '#00D2FF' },
  { id: 'white', label: 'Pure White', hex: '#FFFFFF' },
  { id: 'black', label: 'Matte Black', hex: '#111111' },
];

export const DEFAULT_FITNESS_DATA: FitnessTelemetryData = {
  activityLabel: 'BADMINTON',
  avgHrBpm: 152,
  maxHrBpm: 178,
  caloriesKcal: 485,
  calorieGoalKcal: 600,
  durationMin: 45,
  venueTag: 'CMU Gym',
};

export const DEFAULT_MATCH_DATA: MatchOverlayData = {
  id: 'sample-36',
  tournamentMode: 'cmu',
  tournamentTitle: TOURNAMENT_TITLES.cmu,
  matchDay: 'DAY 2',
  matchOrder: 'MATCH #36',
  teamA: {
    abbr: 'DENT',
    orgName: 'คณะทันตแพทยศาสตร์',
    logoUrl: '/logos/DENT.png',
    players: ['P. BOONPIM', 'N. NAM'],
    setsWon: 2,
  },
  teamB: {
    abbr: 'ENG',
    orgName: 'คณะวิศวกรรมศาสตร์',
    players: ['J. NATH', 'S. SANGA'],
    setsWon: 1,
  },
  gameScores: [
    { a: 21, b: 18 },
    { a: 19, b: 21 },
    { a: 21, b: 15 },
  ],
  medal: 'none',
  maxSmashKmh: 328,
  category: 'MD',
  categoryId: 'MD',
  categoryLabel: 'ชายคู่ ทั่วไป',
  round: 'SF',
  durationMin: 42,
  courtVenue: 'COURT 3 • CMU',
  gearTag: '',
  showTotalPoints: false,
  status: 'finished',
  fitness: DEFAULT_FITNESS_DATA,
};

export const DEFAULT_FIELD_VISIBILITY: FieldVisibility = {
  showTournamentTitle: true,
  showMatchMeta: true,
  showTeamAbbr: true,
  showOrgLogo: true,
  showPlayerNames: true,
  showSetScore: true,
  showGameScores: true,
  showMedal: false,
  showMaxSmash: false,
  showExtraStats: false,
};

export const DEFAULT_STYLE_CONFIG: StyleConfig = {
  themeMode: 'white',
  accentColor: '#C8FF00',
  scale: 1,
  dropShadow: true,
  edgeScrim: 20,
  railSide: 'left',
};

export const DEFAULT_TRANSFORM: OverlayTransform = {
  x: 0.5,
  y: 0.78,
  scale: 1,
};

export const DEFAULT_OVERLAY_STATE: OverlayState = {
  templateId: 'strava-minimal',
  match: DEFAULT_MATCH_DATA,
  visibility: DEFAULT_FIELD_VISIBILITY,
  style: DEFAULT_STYLE_CONFIG,
  transform: DEFAULT_TRANSFORM,
  podium: null,
};
