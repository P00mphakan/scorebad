import type {
  FieldVisibility,
  GameScorePair,
  MatchOverlayData,
  MedalType,
  OverlayState,
  StyleConfig,
  TemplateId,
} from '../types';

export const LOGICAL_WIDTH = 1080;

export const FONT_DISPLAY =
  '"Barlow Condensed", "Oswald", "Arial Narrow", system-ui, sans-serif';
export const FONT_UI =
  '"Prompt", "Kanit", "Noto Sans Thai", -apple-system, BlinkMacSystemFont, sans-serif';

export interface DrawContextOptions {
  isTransparentExport?: boolean;
  backgroundCanvas?: HTMLCanvasElement | HTMLImageElement | null;
  overlayRectInBg?: { x: number; y: number; w: number; h: number };
  orgLogos?: Record<string, HTMLImageElement>;
}

export interface TemplateDefinition {
  id: TemplateId;
  name: string;
  thaiName: string;
  description: string;
  bestFor: string;
  logicalWidth: number;
  logicalHeight: number;
  measureHeight?: (state: OverlayState) => number;
  draw: (
    ctx: CanvasRenderingContext2D,
    state: OverlayState,
    opts?: DrawContextOptions
  ) => { width: number; height: number };
}

export interface ThemeColors {
  isDarkText: boolean;
  primary: string;
  secondary: string;
  muted: string;
  hairline: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  cardBg: string;
  cardBgStrong: string;
  glassFill: string;
  glassFillTransparent: string;
  glassBorder: string;
  glassHighlight: string;
  pillBg: string;
  pillBorder: string;
  shadowColor: string;
}

// ---------------------------------------------------------------------------
// Color Utilities
// ---------------------------------------------------------------------------

export function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return {
      r: Number.isNaN(r) ? 255 : r,
      g: Number.isNaN(g) ? 255 : g,
      b: Number.isNaN(b) ? 255 : b,
    };
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return {
    r: Number.isNaN(r) ? 255 : r,
    g: Number.isNaN(g) ? 255 : g,
    b: Number.isNaN(b) ? 255 : b,
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = parseHexColor(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = parseHexColor(hex);
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function resolveThemeColors(
  style: StyleConfig,
  _data?: MatchOverlayData
): ThemeColors {
  const rawAccent = style.accentColor || '#C8FF00';
  const accentLum = getRelativeLuminance(rawAccent);
  const accentText = accentLum > 0.42 ? '#111111' : '#FFFFFF';

  if (style.themeMode === 'black') {
    // Light photo -> Matte Black ink & light surfaces
    const readableAccent = accentLum > 0.85 ? '#111111' : rawAccent;
    return {
      isDarkText: true,
      primary: '#111111',
      secondary: 'rgba(17, 17, 17, 0.78)',
      muted: 'rgba(17, 17, 17, 0.54)',
      hairline: 'rgba(17, 17, 17, 0.30)',
      accent: readableAccent,
      accentText: getRelativeLuminance(readableAccent) > 0.42 ? '#111111' : '#FFFFFF',
      accentSoft: hexToRgba(readableAccent, 0.16),
      cardBg: 'rgba(255, 255, 255, 0.88)',
      cardBgStrong: 'rgba(255, 255, 255, 0.94)',
      glassFill: 'rgba(255, 255, 255, 0.58)',
      glassFillTransparent: 'rgba(255, 255, 255, 0.76)',
      glassBorder: 'rgba(17, 17, 17, 0.16)',
      glassHighlight: 'rgba(255, 255, 255, 0.55)',
      pillBg: 'rgba(17, 17, 17, 0.08)',
      pillBorder: 'rgba(17, 17, 17, 0.16)',
      shadowColor: 'rgba(255, 255, 255, 0.65)',
    };
  }

  if (style.themeMode === 'auto') {
    // Team / Accent adaptive mode
    const { r, g, b } = parseHexColor(rawAccent);
    const isNearBlackAccent = accentLum < 0.06;

    if (isNearBlackAccent) {
      return {
        isDarkText: true,
        primary: '#111111',
        secondary: 'rgba(17, 17, 17, 0.76)',
        muted: 'rgba(17, 17, 17, 0.54)',
        hairline: 'rgba(17, 17, 17, 0.28)',
        accent: '#111111',
        accentText: '#FFFFFF',
        accentSoft: 'rgba(17, 17, 17, 0.12)',
        cardBg: 'rgba(248, 250, 252, 0.90)',
        cardBgStrong: 'rgba(248, 250, 252, 0.95)',
        glassFill: 'rgba(248, 250, 252, 0.62)',
        glassFillTransparent: 'rgba(248, 250, 252, 0.80)',
        glassBorder: 'rgba(17, 17, 17, 0.22)',
        glassHighlight: 'rgba(255, 255, 255, 0.5)',
        pillBg: 'rgba(17, 17, 17, 0.08)',
        pillBorder: 'rgba(17, 17, 17, 0.18)',
        shadowColor: 'rgba(255, 255, 255, 0.55)',
      };
    }

    // Deep accent-tinted dark surface with crisp white typography + vibrant accent
    const tintR = Math.round(12 + r * 0.14);
    const tintG = Math.round(16 + g * 0.14);
    const tintB = Math.round(26 + b * 0.14);

    return {
      isDarkText: false,
      primary: '#FFFFFF',
      secondary: 'rgba(255, 255, 255, 0.84)',
      muted: 'rgba(255, 255, 255, 0.60)',
      hairline: hexToRgba(rawAccent, 0.45),
      accent: rawAccent,
      accentText,
      accentSoft: hexToRgba(rawAccent, 0.22),
      cardBg: `rgba(${tintR}, ${tintG}, ${tintB}, 0.86)`,
      cardBgStrong: `rgba(${tintR}, ${tintG}, ${tintB}, 0.94)`,
      glassFill: `rgba(${tintR}, ${tintG}, ${tintB}, 0.52)`,
      glassFillTransparent: `rgba(${tintR}, ${tintG}, ${tintB}, 0.72)`,
      glassBorder: hexToRgba(rawAccent, 0.48),
      glassHighlight: hexToRgba(rawAccent, 0.20),
      pillBg: hexToRgba(rawAccent, 0.18),
      pillBorder: hexToRgba(rawAccent, 0.42),
      shadowColor: 'rgba(0, 0, 0, 0.68)',
    };
  }

  // Default: 'white' (Dark photo -> Pure White floating typography & dark frosted glass)
  const readableAccent = accentLum < 0.06 ? '#FFFFFF' : rawAccent;
  return {
    isDarkText: false,
    primary: '#FFFFFF',
    secondary: 'rgba(255, 255, 255, 0.82)',
    muted: 'rgba(255, 255, 255, 0.56)',
    hairline: 'rgba(255, 255, 255, 0.40)',
    accent: readableAccent,
    accentText: getRelativeLuminance(readableAccent) > 0.42 ? '#111111' : '#FFFFFF',
    accentSoft: hexToRgba(readableAccent, 0.20),
    cardBg: 'rgba(15, 23, 35, 0.82)',
    cardBgStrong: 'rgba(15, 23, 35, 0.92)',
    glassFill: 'rgba(16, 22, 34, 0.46)',
    glassFillTransparent: 'rgba(16, 22, 34, 0.68)',
    glassBorder: 'rgba(255, 255, 255, 0.34)',
    glassHighlight: 'rgba(255, 255, 255, 0.22)',
    pillBg: 'rgba(255, 255, 255, 0.14)',
    pillBorder: 'rgba(255, 255, 255, 0.24)',
    shadowColor: 'rgba(0, 0, 0, 0.68)',
  };
}

// ---------------------------------------------------------------------------
// Typography & Data Formatting Helpers
// ---------------------------------------------------------------------------

let _cachedDisplayFamily: string | null = null;
let _cachedUiFamily: string | null = null;

function resolveDisplayFamily(): string {
  if (_cachedDisplayFamily) return _cachedDisplayFamily;
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const cssVar = getComputedStyle(document.documentElement)
      .getPropertyValue('--font-barlow-condensed')
      .trim();
    if (cssVar) {
      _cachedDisplayFamily = `${cssVar}, ${FONT_DISPLAY}`;
      return _cachedDisplayFamily;
    }
  }
  return FONT_DISPLAY;
}

function resolveUiFamily(): string {
  if (_cachedUiFamily) return _cachedUiFamily;
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const cssVar = getComputedStyle(document.documentElement)
      .getPropertyValue('--font-prompt')
      .trim();
    if (cssVar) {
      _cachedUiFamily = `${cssVar}, ${FONT_UI}`;
      return _cachedUiFamily;
    }
  }
  return FONT_UI;
}

export function displayFont(
  sizePx: number,
  weight: number = 700,
  italic: boolean = false
): string {
  return `${italic ? 'italic ' : ''}${weight} ${Math.round(sizePx)}px ${resolveDisplayFamily()}`;
}

export function uiFont(
  sizePx: number,
  weight: number = 500,
  italic: boolean = false
): string {
  return `${italic ? 'italic ' : ''}${weight} ${Math.round(sizePx)}px ${resolveUiFamily()}`;
}

export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  baseSize: number,
  minSize: number,
  makeFont: (size: number) => string
): { size: number; text: string; width: number } {
  const safeMax = Math.max(20, maxWidth);
  let size = baseSize;
  ctx.font = makeFont(size);
  let width = ctx.measureText(text).width;

  while (width > safeMax && size > minSize) {
    const ratio = safeMax / width;
    const nextSize = Math.max(minSize, Math.floor(size * Math.min(0.92, ratio)));
    if (nextSize === size) {
      size = Math.max(minSize, size - 1);
    } else {
      size = nextSize;
    }
    ctx.font = makeFont(size);
    width = ctx.measureText(text).width;
  }

  let output = text;
  if (width > safeMax && output.length > 2) {
    while (output.length > 1 && ctx.measureText(output + '…').width > safeMax) {
      output = output.slice(0, -1);
    }
    output = output.trimEnd() + '…';
    width = ctx.measureText(output).width;
  }

  return { size, text: output, width };
}

export function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  baseSize: number,
  minSize: number,
  makeFont: (size: number) => string,
  align: CanvasTextAlign = 'left'
): { size: number; text: string; width: number } {
  const fitted = fitText(ctx, text, maxWidth, baseSize, minSize, makeFont);
  ctx.font = makeFont(fitted.size);
  ctx.textAlign = align;
  ctx.fillText(fitted.text, x, y);
  return fitted;
}

export function getEffectiveTournamentTitle(
  match: MatchOverlayData,
  visibility: FieldVisibility
): string | null {
  if (!visibility.showTournamentTitle) return null;
  if (match.tournamentMode === 'hidden') return null;
  const trimmed = (match.tournamentTitle || '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getMatchMetaText(
  match: MatchOverlayData,
  visibility: FieldVisibility,
  separator: string = ' • '
): string | null {
  if (!visibility.showMatchMeta) return null;
  const parts = [match.matchDay?.trim(), match.matchOrder?.trim()].filter(
    (p): p is string => Boolean(p && p.length > 0)
  );
  return parts.length > 0 ? parts.join(separator) : null;
}

export function getTotalPoints(gameScores: GameScorePair[]): { a: number; b: number } {
  return gameScores.reduce(
    (acc, g) => ({
      a: acc.a + (Number.isFinite(g.a) ? g.a : 0),
      b: acc.b + (Number.isFinite(g.b) ? g.b : 0),
    }),
    { a: 0, b: 0 }
  );
}

export function formatPlayerNames(
  players: string[],
  mode: 'slash' | 'amp' | 'comma' | 'dot' = 'slash'
): string {
  const clean = (players || []).map((p) => p.trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];
  const sep =
    mode === 'amp'
      ? ' & '
      : mode === 'comma'
        ? ', '
        : mode === 'dot'
          ? ' · '
          : ' / ';
  return clean.join(sep);
}

export function getExtraStatsItems(
  match: MatchOverlayData,
  visibility: FieldVisibility
): string[] {
  if (!visibility.showExtraStats) return [];
  const items: string[] = [];
  if (match.category) items.push(match.category);
  if (match.round?.trim()) items.push(match.round.trim());
  if (match.durationMin && match.durationMin > 0) {
    items.push(`${Math.round(match.durationMin)} MIN`);
  }
  if (match.showTotalPoints && match.gameScores.length > 0) {
    const totals = getTotalPoints(match.gameScores);
    items.push(`${totals.a}-${totals.b} PTS`);
  }
  if (match.courtVenue?.trim()) items.push(match.courtVenue.trim());
  if (match.gearTag?.trim()) items.push(match.gearTag.trim());
  return items;
}

export function hasActiveMedal(
  match: MatchOverlayData,
  visibility: FieldVisibility
): boolean {
  return Boolean(visibility.showMedal && match.medal && match.medal !== 'none');
}

export function getMaxSmashText(
  match: MatchOverlayData,
  visibility: FieldVisibility
): string | null {
  if (!visibility.showMaxSmash) return null;
  if (!match.maxSmashKmh || match.maxSmashKmh <= 0) return null;
  return `${Math.round(match.maxSmashKmh)} KM/H`;
}

export function getWinningSide(match: MatchOverlayData): 'A' | 'B' | 'tie' {
  if (match.teamA.setsWon > match.teamB.setsWon) return 'A';
  if (match.teamB.setsWon > match.teamA.setsWon) return 'B';
  const totals = getTotalPoints(match.gameScores);
  if (totals.a > totals.b) return 'A';
  if (totals.b > totals.a) return 'B';
  return 'tie';
}

// ---------------------------------------------------------------------------
// Shape & Shadow Drawing Helpers
// ---------------------------------------------------------------------------

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number | [number, number, number, number]
): void {
  const [tl, tr, br, bl] =
    typeof radius === 'number'
      ? [radius, radius, radius, radius]
      : radius;

  const maxR = Math.min(w / 2, h / 2);
  const rTL = Math.max(0, Math.min(tl, maxR));
  const rTR = Math.max(0, Math.min(tr, maxR));
  const rBR = Math.max(0, Math.min(br, maxR));
  const rBL = Math.max(0, Math.min(bl, maxR));

  ctx.beginPath();
  ctx.moveTo(x + rTL, y);
  ctx.lineTo(x + w - rTR, y);
  if (rTR > 0) ctx.quadraticCurveTo(x + w, y, x + w, y + rTR);
  ctx.lineTo(x + w, y + h - rBR);
  if (rBR > 0) ctx.quadraticCurveTo(x + w, y + h, x + w - rBR, y + h);
  ctx.lineTo(x + rBL, y + h);
  if (rBL > 0) ctx.quadraticCurveTo(x, y + h, x, y + h - rBL);
  ctx.lineTo(x, y + rTL);
  if (rTL > 0) ctx.quadraticCurveTo(x, y, x + rTL, y);
  ctx.closePath();
}

export function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    fill?: string;
    stroke?: string;
    lineWidth?: number;
    radius?: number;
  }
): void {
  const r = opts.radius ?? h / 2;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  if (opts.fill) {
    ctx.fillStyle = opts.fill;
    ctx.fill();
  }
  if (opts.stroke) {
    ctx.strokeStyle = opts.stroke;
    ctx.lineWidth = opts.lineWidth ?? 1;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHairline(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number = 1,
  dashed?: number[]
): void {
  ctx.save();
  ctx.beginPath();
  if (dashed && dashed.length > 0) {
    ctx.setLineDash(dashed);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export function withDropShadow(
  ctx: CanvasRenderingContext2D,
  enabled: boolean,
  fn: () => void,
  options?: {
    color?: string;
    blur?: number;
    offsetX?: number;
    offsetY?: number;
  }
): void {
  if (!enabled) {
    fn();
    return;
  }
  ctx.save();
  ctx.shadowColor = options?.color ?? 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = options?.blur ?? 14;
  ctx.shadowOffsetX = options?.offsetX ?? 0;
  ctx.shadowOffsetY = options?.offsetY ?? 3;
  fn();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Crisp Vector Badminton Shuttlecock Icon
// ---------------------------------------------------------------------------

export function drawShuttlecockIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  accentColor?: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 5); // Dynamic angled shuttlecock

  const s = size / 24;
  ctx.scale(s, s);

  // Cork tip (bottom)
  ctx.beginPath();
  ctx.arc(0, 7.5, 3.6, 0, Math.PI, false);
  ctx.lineTo(-3.6, 5.2);
  ctx.lineTo(3.6, 5.2);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();

  // Collar band
  ctx.fillStyle = accentColor ?? color;
  ctx.fillRect(-4.1, 3.2, 8.2, 1.8);

  // Feather skirt outline + crisp vanes
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.65;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Left, inner-left, center, inner-right, right feather ribs
  const ribs: Array<[number, number, number, number]> = [
    [-3.6, 3.2, -9.2, -9.2],
    [-1.8, 3.2, -4.6, -10.4],
    [0, 3.2, 0, -10.8],
    [1.8, 3.2, 4.6, -10.4],
    [3.6, 3.2, 9.2, -9.2],
  ];

  for (const [x1, y1, x2, y2] of ribs) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Feather tips arc
  ctx.beginPath();
  ctx.moveTo(-9.2, -9.2);
  ctx.quadraticCurveTo(0, -12.6, 9.2, -9.2);
  ctx.stroke();

  // Cross-stitching thread rings
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-6.2, -2.5);
  ctx.quadraticCurveTo(0, -4.0, 6.2, -2.5);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-7.7, -6.2);
  ctx.quadraticCurveTo(0, -7.8, 7.7, -6.2);
  ctx.stroke();

  ctx.restore();
}

export function drawLightningIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(2, -11);
  ctx.lineTo(-7, 1);
  ctx.lineTo(-0.5, 1);
  ctx.lineTo(-2.5, 11);
  ctx.lineTo(7, -1.5);
  ctx.lineTo(0.5, -1.5);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export function drawSpeedometerMiniIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  mutedColor: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  // Outer arc (semi-circle)
  ctx.beginPath();
  ctx.arc(0, radius * 0.25, radius, Math.PI, 0, false);
  ctx.strokeStyle = mutedColor;
  ctx.lineWidth = Math.max(2.2, radius * 0.16);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Active high-speed arc segment (left to 72%)
  ctx.beginPath();
  ctx.arc(0, radius * 0.25, radius, Math.PI, Math.PI * 1.78, false);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.4, radius * 0.18);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Needle pointing upper-right
  ctx.beginPath();
  ctx.moveTo(0, radius * 0.25);
  ctx.lineTo(radius * 0.62, -radius * 0.36);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, radius * 0.14);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Center pivot dot
  ctx.beginPath();
  ctx.arc(0, radius * 0.25, Math.max(2.2, radius * 0.16), 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Crisp Metallic 3D Gold / Silver / Bronze Medal Badge
// ---------------------------------------------------------------------------

interface MedalPalette {
  rank: string;
  rimLight: string;
  rimMid: string;
  rimDark: string;
  innerLight: string;
  innerDark: string;
  ribbonMain: string;
  ribbonStripe: string;
  textColor: string;
}

const MEDAL_PALETTES: Record<Exclude<MedalType, 'none'>, MedalPalette> = {
  gold: {
    rank: '1',
    rimLight: '#FFF6B7',
    rimMid: '#F5C542',
    rimDark: '#A67208',
    innerLight: '#FFE27A',
    innerDark: '#C88D12',
    ribbonMain: '#DC2626',
    ribbonStripe: '#F5C542',
    textColor: '#5C3A00',
  },
  silver: {
    rank: '2',
    rimLight: '#FFFFFF',
    rimMid: '#D1D5DB',
    rimDark: '#64748B',
    innerLight: '#F1F5F9',
    innerDark: '#94A3B8',
    ribbonMain: '#2563EB',
    ribbonStripe: '#E2E8F0',
    textColor: '#1E293B',
  },
  bronze: {
    rank: '3',
    rimLight: '#FDE1C6',
    rimMid: '#CD7F32',
    rimDark: '#6E3810',
    innerLight: '#E8A56A',
    innerDark: '#9A551B',
    ribbonMain: '#0F766E',
    ribbonStripe: '#F3C08E',
    textColor: '#3E1D04',
  },
};

export function drawMedalBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  medal: MedalType,
  opts?: {
    minimal?: boolean;
    minimalColor?: string;
    showRibbon?: boolean;
  }
): void {
  if (medal === 'none') return;
  const palette = MEDAL_PALETTES[medal];
  const showRibbon = opts?.showRibbon ?? true;

  ctx.save();

  if (opts?.minimal) {
    const stroke = opts.minimalColor ?? palette.rimMid;
    // Minimalist editorial medal outline with subtle metallic tint
    if (showRibbon) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1.5, radius * 0.1);
      ctx.beginPath();
      ctx.moveTo(cx - radius * 0.45, cy - radius * 0.85);
      ctx.lineTo(cx - radius * 0.72, cy - radius * 1.48);
      ctx.lineTo(cx - radius * 0.15, cy - radius * 1.48);
      ctx.lineTo(cx, cy - radius * 0.95);
      ctx.lineTo(cx + radius * 0.15, cy - radius * 1.48);
      ctx.lineTo(cx + radius * 0.72, cy - radius * 1.48);
      ctx.lineTo(cx + radius * 0.45, cy - radius * 0.85);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(palette.rimMid, 0.22);
    ctx.fill();
    ctx.lineWidth = Math.max(1.8, radius * 0.11);
    ctx.strokeStyle = stroke;
    ctx.stroke();

    ctx.fillStyle = stroke;
    ctx.font = displayFont(radius * 1.15, 700);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(palette.rank, cx, cy + radius * 0.06);
    ctx.restore();
    return;
  }

  // Full 3D Metallic Medal
  const r = radius;

  // 1. V-shaped top ribbons
  if (showRibbon) {
    ctx.save();
    // Left ribbon
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.52, cy - r * 0.65);
    ctx.lineTo(cx - r * 0.88, cy - r * 1.55);
    ctx.lineTo(cx - r * 0.20, cy - r * 1.55);
    ctx.lineTo(cx + r * 0.06, cy - r * 0.82);
    ctx.closePath();
    ctx.fillStyle = palette.ribbonMain;
    ctx.fill();

    // Right ribbon
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.52, cy - r * 0.65);
    ctx.lineTo(cx + r * 0.88, cy - r * 1.55);
    ctx.lineTo(cx + r * 0.20, cy - r * 1.55);
    ctx.lineTo(cx - r * 0.06, cy - r * 0.82);
    ctx.closePath();
    ctx.fillStyle = palette.ribbonMain;
    ctx.fill();

    // Subtle ribbon accent stripes
    ctx.strokeStyle = palette.ribbonStripe;
    ctx.lineWidth = Math.max(1.5, r * 0.11);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.54, cy - r * 1.50);
    ctx.lineTo(cx - r * 0.22, cy - r * 0.78);
    ctx.moveTo(cx + r * 0.54, cy - r * 1.50);
    ctx.lineTo(cx + r * 0.22, cy - r * 0.78);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Drop shadow under medallion
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = r * 0.45;
  ctx.shadowOffsetY = r * 0.16;

  // Outer metallic rim
  const rimGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rimGrad.addColorStop(0, palette.rimLight);
  rimGrad.addColorStop(0.45, palette.rimMid);
  rimGrad.addColorStop(1, palette.rimDark);

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.restore();

  // 3. Inner beveled disc (inverted gradient for 3D depth)
  const innerR = r * 0.80;
  const innerGrad = ctx.createLinearGradient(
    cx + innerR,
    cy + innerR,
    cx - innerR,
    cy - innerR
  );
  innerGrad.addColorStop(0, palette.innerLight);
  innerGrad.addColorStop(0.55, palette.rimMid);
  innerGrad.addColorStop(1, palette.innerDark);

  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = innerGrad;
  ctx.fill();

  // Fine inner engraved ring
  ctx.beginPath();
  ctx.arc(cx, cy, innerR * 0.90, 0, Math.PI * 2);
  ctx.strokeStyle = hexToRgba(palette.rimLight, 0.55);
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.stroke();

  // 4. Diagonal specular sheen clipped to medallion
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.96, 0, Math.PI * 2);
  ctx.clip();

  const sheenGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.4, cy + r * 0.4);
  sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  sheenGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.08)');
  sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheenGrad;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.25, cy - r * 0.35, r * 0.95, r * 0.52, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 5. Crisp rank numeral in center
  ctx.fillStyle = palette.textColor;
  ctx.font = displayFont(r * 1.12, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(palette.rank, cx, cy + r * 0.06);

  // Subtle highlight bevel on numeral
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillText(palette.rank, cx - r * 0.02, cy + r * 0.03);

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Frosted Glass (Liquid Glass) Canvas 2D Helper + iOS Safari Box-Blur Fallback
// ---------------------------------------------------------------------------

let _cachedFilterSupport: boolean | null = null;

function supportsCanvasFilterBlur(): boolean {
  if (_cachedFilterSupport !== null) return _cachedFilterSupport;
  if (typeof document === 'undefined') {
    _cachedFilterSupport = false;
    return false;
  }
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 10;
    testCanvas.height = 10;
    const tctx = testCanvas.getContext('2d');
    if (!tctx || typeof tctx.filter !== 'string') {
      _cachedFilterSupport = false;
      return false;
    }
    tctx.filter = 'blur(2px)';
    if (tctx.filter !== 'blur(2px)') {
      _cachedFilterSupport = false;
      return false;
    }
    tctx.fillStyle = '#ffffff';
    tctx.fillRect(4, 4, 2, 2);
    // If blur worked, pixel (2, 5) should have non-zero alpha
    const px = tctx.getImageData(2, 5, 1, 1).data;
    _cachedFilterSupport = px[3] > 0;
    return _cachedFilterSupport;
  } catch {
    _cachedFilterSupport = false;
    return false;
  }
}

function fastBoxBlurImageData(
  imageData: ImageData,
  radius: number
): ImageData {
  const { data, width, height } = imageData;
  const r = Math.max(1, Math.min(24, Math.round(radius)));
  const temp = new Uint8ClampedArray(data.length);
  const div = r * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let aSum = 0;

    for (let i = -r; i <= r; i++) {
      const ix = Math.max(0, Math.min(width - 1, i));
      const idx = rowOffset + ix * 4;
      rSum += data[idx];
      gSum += data[idx + 1];
      bSum += data[idx + 2];
      aSum += data[idx + 3];
    }

    for (let x = 0; x < width; x++) {
      const outIdx = rowOffset + x * 4;
      temp[outIdx] = rSum / div;
      temp[outIdx + 1] = gSum / div;
      temp[outIdx + 2] = bSum / div;
      temp[outIdx + 3] = aSum / div;

      const prevX = Math.max(0, x - r);
      const nextX = Math.min(width - 1, x + r + 1);
      const prevIdx = rowOffset + prevX * 4;
      const nextIdx = rowOffset + nextX * 4;

      rSum += data[nextIdx] - data[prevIdx];
      gSum += data[nextIdx + 1] - data[prevIdx + 1];
      bSum += data[nextIdx + 2] - data[prevIdx + 2];
      aSum += data[nextIdx + 3] - data[prevIdx + 3];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let aSum = 0;

    for (let i = -r; i <= r; i++) {
      const iy = Math.max(0, Math.min(height - 1, i));
      const idx = (iy * width + x) * 4;
      rSum += temp[idx];
      gSum += temp[idx + 1];
      bSum += temp[idx + 2];
      aSum += temp[idx + 3];
    }

    for (let y = 0; y < height; y++) {
      const outIdx = (y * width + x) * 4;
      data[outIdx] = rSum / div;
      data[outIdx + 1] = gSum / div;
      data[outIdx + 2] = bSum / div;
      data[outIdx + 3] = aSum / div;

      const prevY = Math.max(0, y - r);
      const nextY = Math.min(height - 1, y + r + 1);
      const prevIdx = (prevY * width + x) * 4;
      const nextIdx = (nextY * width + x) * 4;

      rSum += temp[nextIdx] - temp[prevIdx];
      gSum += temp[nextIdx + 1] - temp[prevIdx + 1];
      bSum += temp[nextIdx + 2] - temp[prevIdx + 2];
      aSum += temp[nextIdx + 3] - temp[prevIdx + 3];
    }
  }

  return imageData;
}

export interface FrostedRectOptions {
  radius: number;
  fillColor: string;
  transparentFillColor?: string;
  borderColor: string;
  borderWidth?: number;
  highlightColor?: string;
  blurPx?: number;
  drawOpts?: DrawContextOptions;
  templateLogicalSize?: { width: number; height: number };
}

export function drawFrostedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: FrostedRectOptions
): void {
  const {
    radius,
    fillColor,
    transparentFillColor,
    borderColor,
    borderWidth = 1.5,
    highlightColor = 'rgba(255, 255, 255, 0.22)',
    blurPx = 18,
    drawOpts,
    templateLogicalSize,
  } = opts;

  const isTransparent = Boolean(drawOpts?.isTransparentExport);
  const bg = drawOpts?.backgroundCanvas ?? null;
  const rectInBg = drawOpts?.overlayRectInBg;

  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();

  // 1. If we have an underlying photo and aren't exporting transparent sticker, blur the crop
  if (
    !isTransparent &&
    bg &&
    rectInBg &&
    rectInBg.w > 0 &&
    rectInBg.h > 0 &&
    typeof document !== 'undefined'
  ) {
    try {
      const bgW =
        bg instanceof HTMLImageElement ? bg.naturalWidth || bg.width : bg.width;
      const bgH =
        bg instanceof HTMLImageElement ? bg.naturalHeight || bg.height : bg.height;

      if (bgW > 0 && bgH > 0) {
        const refW = templateLogicalSize?.width || w || 1;
        const refH = templateLogicalSize?.height || h || 1;

        const subX = rectInBg.x + (x / refW) * rectInBg.w;
        const subY = rectInBg.y + (y / refH) * rectInBg.h;
        const subW = (w / refW) * rectInBg.w;
        const subH = (h / refH) * rectInBg.h;

        // Downscale offscreen buffer for smooth, fast blur
        const maxSample = 280;
        const scale = Math.min(1, maxSample / Math.max(w, h, 1));
        const offW = Math.max(16, Math.round(w * scale));
        const offH = Math.max(16, Math.round(h * scale));
        const pad = Math.max(6, Math.round(blurPx * scale * 1.2));

        const off = document.createElement('canvas');
        off.width = offW + pad * 2;
        off.height = offH + pad * 2;
        const offCtx = off.getContext('2d');

        if (offCtx) {
          const sx = Math.max(0, Math.min(bgW - 1, subX - (pad / scale) * (rectInBg.w / refW)));
          const sy = Math.max(0, Math.min(bgH - 1, subY - (pad / scale) * (rectInBg.h / refH)));
          const sw = Math.max(
            1,
            Math.min(bgW - sx, subW + ((pad * 2) / scale) * (rectInBg.w / refW))
          );
          const sh = Math.max(
            1,
            Math.min(bgH - sy, subH + ((pad * 2) / scale) * (rectInBg.h / refH))
          );

          const scaledBlur = Math.max(3, Math.round(blurPx * scale));

          if (supportsCanvasFilterBlur()) {
            offCtx.filter = `blur(${scaledBlur}px)`;
            offCtx.drawImage(bg, sx, sy, sw, sh, 0, 0, off.width, off.height);
            offCtx.filter = 'none';
          } else {
            offCtx.drawImage(bg, sx, sy, sw, sh, 0, 0, off.width, off.height);
            const imgData = offCtx.getImageData(0, 0, off.width, off.height);
            fastBoxBlurImageData(imgData, scaledBlur);
            fastBoxBlurImageData(imgData, Math.max(2, Math.round(scaledBlur * 0.7)));
            offCtx.putImageData(imgData, 0, 0);
          }

          ctx.drawImage(
            off,
            pad,
            pad,
            offW,
            offH,
            x,
            y,
            w,
            h
          );
        }
      }
    } catch {
      // Cross-origin or zero-size canvas fallback: proceed cleanly to glass fill
    }
  }

  // 2. Translucent glass tint
  ctx.fillStyle = isTransparent ? (transparentFillColor ?? fillColor) : fillColor;
  ctx.fillRect(x, y, w, h);

  // 3. Top inner luminous specular highlight (Apple Liquid Glass sheen)
  if (highlightColor) {
    const grad = ctx.createLinearGradient(x, y, x, y + h * 0.42);
    grad.addColorStop(0, highlightColor);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h * 0.42);
  }

  ctx.restore();

  // 4. Crisp 1px luminous border
  if (borderWidth > 0 && borderColor) {
    ctx.save();
    roundRectPath(ctx, x + borderWidth / 2, y + borderWidth / 2, w - borderWidth, h - borderWidth, radius);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Organization / Faculty Logo Helpers
// ---------------------------------------------------------------------------

export function getLogoImage(
  opts: DrawContextOptions | undefined,
  logoUrl?: string,
  abbr?: string
): HTMLImageElement | null {
  const map = opts?.orgLogos;
  if (!map) return null;

  const tryKey = (key?: string): HTMLImageElement | null => {
    if (!key) return null;
    const img = map[key];
    if (img && img.complete && img.naturalWidth > 0) return img;
    return null;
  };

  const byUrl = tryKey(logoUrl);
  if (byUrl) return byUrl;

  if (abbr) {
    const trimmed = abbr.trim();
    const byExact = tryKey(trimmed);
    if (byExact) return byExact;

    const upper = trimmed.toUpperCase();
    const byUpper = tryKey(upper);
    if (byUpper) return byUpper;

    const stripped = upper.replace(/[_\-\s]+\d+$/, '');
    if (stripped !== upper) {
      const byStripped = tryKey(stripped);
      if (byStripped) return byStripped;
    }
  }

  return null;
}

export function drawOrgLogoCircle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  abbr: string,
  cx: number,
  cy: number,
  radius: number,
  opts?: {
    bg?: string;
    borderColor?: string;
    borderWidth?: number;
    textColor?: string;
    paddingRatio?: number;
  }
): void {
  const bg = opts?.bg ?? '#FFFFFF';
  const borderColor = opts?.borderColor ?? 'rgba(255, 255, 255, 0.45)';
  const borderWidth = opts?.borderWidth ?? 1.5;
  const textColor = opts?.textColor ?? '#111111';
  const paddingRatio = opts?.paddingRatio ?? 0.16;

  ctx.save();

  // Circle background
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();

  // Clipped image or abbr fallback
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(1, radius - borderWidth * 0.5), 0, Math.PI * 2);
  ctx.clip();

  if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const maxDim = radius * 2 * (1 - paddingRatio);
    const aspect = img.naturalWidth / img.naturalHeight;
    let drawW = maxDim;
    let drawH = maxDim;
    if (aspect > 1) {
      drawH = maxDim / aspect;
    } else if (aspect < 1) {
      drawW = maxDim * aspect;
    }
    ctx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  } else {
    const label = (abbr || '').trim().toUpperCase();
    if (label) {
      ctx.fillStyle = textColor;
      ctx.textBaseline = 'middle';
      drawFittedText(
        ctx,
        label,
        cx,
        cy + 1,
        radius * 1.55,
        Math.round(radius * 0.78),
        10,
        (s) => displayFont(s, 800),
        'center'
      );
    }
  }
  ctx.restore();

  // Crisp outer ring
  if (borderWidth > 0 && borderColor) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
  }

  ctx.restore();
}
