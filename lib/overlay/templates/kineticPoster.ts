import type { OverlayState } from '../types';
import {
  DrawContextOptions,
  TemplateDefinition,
  displayFont,
  drawFittedText,
  drawMedalBadge,
  drawOrgLogoCircle,
  formatPlayerNames,
  getEffectiveTournamentTitle,
  getExtraStatsItems,
  getLogoImage,
  getMatchMetaText,
  getMaxSmashText,
  getWinningSide,
  hasActiveMedal,
  hexToRgba,
  resolveThemeColors,
  uiFont,
  withDropShadow,
} from './helpers';

const WIDTH = 980;
const PAD_X = 36;
const PAD_Y = 30;

interface KineticLayout {
  width: number;
  height: number;
  titleText: string | null;
  titleLines: string[];
  metaText: string | null;
  showSetScore: boolean;
  showTeamAbbr: boolean;
  showGameScores: boolean;
  showPlayers: boolean;
  showMedal: boolean;
  smashText: string | null;
  extraItems: string[];
  topZoneH: number;
  midZoneH: number;
  hasMidZone: boolean;
  hasBottomBar: boolean;
  bottomBarH: number;
}

function splitTitleTwoLines(title: string): string[] {
  const upper = title.trim().toUpperCase();
  const words = upper.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [upper];
  if (words.length === 2) return [words[0], words[1]];

  // Split roughly in half by character length
  let bestIdx = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ').length;
    const l2 = words.slice(i).join(' ').length;
    const diff = Math.abs(l1 - l2);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
}

function computeKineticLayout(state: OverlayState): KineticLayout {
  const { match, visibility } = state;
  const titleText = getEffectiveTournamentTitle(match, visibility);
  const titleLines = titleText ? splitTitleTwoLines(titleText) : [];
  const metaText = getMatchMetaText(match, visibility);
  const showSetScore = visibility.showSetScore;
  const showTeamAbbr = visibility.showTeamAbbr;
  const showGameScores = visibility.showGameScores && match.gameScores.length > 0;
  const pA = formatPlayerNames(match.teamA.players, 'slash');
  const pB = formatPlayerNames(match.teamB.players, 'slash');
  const showPlayers = visibility.showPlayerNames && Boolean(pA || pB);
  const showMedal = hasActiveMedal(match, visibility);
  const smashText = getMaxSmashText(match, visibility);
  const extraItems = getExtraStatsItems(match, visibility);

  // Top Zone: Meta + Tilted 2-line Title (left) | Oversized 2:0 (right)
  let topLeftH = 0;
  if (metaText) topLeftH += 56;
  if (titleText) {
    topLeftH += (metaText ? 22 : 0) + (titleLines.length > 1 ? 158 : 96);
  }
  const topRightH = showSetScore ? 248 : 0;
  const topZoneH = Math.max(topLeftH, topRightH);

  // Mid Zone: Chevrons + DENT vs ENG + Game Scores
  const hasMidZone = showTeamAbbr || showGameScores;
  let midZoneH = 0;
  if (hasMidZone) {
    midZoneH += 28; // chevrons
    if (showTeamAbbr) midZoneH += 74;
    if (showGameScores) midZoneH += (showTeamAbbr ? 10 : 0) + 36;
  }

  // Bottom Bar: Speedometer Gauge | Bracketed Players (+ Extra Stats) | 3D Medal
  const hasBottomBar = Boolean(
    smashText || showPlayers || showMedal || extraItems.length > 0
  );
  let bottomBarH = 0;
  if (hasBottomBar) {
    if (smashText || showMedal) {
      bottomBarH = 132;
    } else if (showPlayers && extraItems.length > 0) {
      bottomBarH = 88;
    } else {
      bottomBarH = 66;
    }
  }

  let totalH = PAD_Y;
  const addZone = (zh: number, gap: number) => {
    if (zh <= 0) return;
    if (totalH > PAD_Y) totalH += gap;
    totalH += zh;
  };
  addZone(topZoneH, 0);
  addZone(midZoneH, 22);
  addZone(bottomBarH, 26);
  totalH += PAD_Y;

  return {
    width: WIDTH,
    height: Math.max(120, Math.round(totalH)),
    titleText,
    titleLines,
    metaText,
    showSetScore,
    showTeamAbbr,
    showGameScores,
    showPlayers,
    showMedal,
    smashText,
    extraItems,
    topZoneH,
    midZoneH,
    hasMidZone,
    hasBottomBar,
    bottomBarH,
  };
}

function drawTwoToneCrosshair(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  arm: number,
  primary: string,
  accent: string
): void {
  ctx.save();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.strokeStyle = primary;
  ctx.moveTo(cx - arm, cy);
  ctx.lineTo(cx, cy);
  ctx.moveTo(cx, cy - arm);
  ctx.lineTo(cx, cy);
  ctx.stroke();

  ctx.beginPath();
  ctx.strokeStyle = accent;
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + arm, cy);
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy + arm);
  ctx.stroke();
  ctx.restore();
}

function drawHazardBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  primary: string,
  accent: string
): void {
  ctx.save();
  // Leading solid white slant block
  const blockW = Math.min(72, width * 0.24);
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(x + 6, y);
  ctx.lineTo(x + blockW + 6, y);
  ctx.lineTo(x + blockW, y + height);
  ctx.lineTo(x, y + height);
  ctx.closePath();
  ctx.fill();

  // Middle accent diagonal hazard stripes
  let curX = x + blockW + 10;
  const stripesEnd = x + width * 0.62;
  ctx.fillStyle = accent;
  while (curX < stripesEnd) {
    ctx.beginPath();
    ctx.moveTo(curX + 5, y);
    ctx.lineTo(curX + 10, y);
    ctx.lineTo(curX + 5, y + height);
    ctx.lineTo(curX, y + height);
    ctx.closePath();
    ctx.fill();
    curX += 11;
  }

  // Trailing thin accent rule
  ctx.fillStyle = accent;
  ctx.fillRect(curX + 6, y + height * 0.35, Math.max(20, x + width - curX - 6), 2.5);
  ctx.restore();
}

function drawChevronArrows(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
  primary: string,
  accent: string
): void {
  ctx.save();
  const h = 22;
  const w = 14;
  const thick = 8;
  for (let i = 0; i < count; i++) {
    const ox = x + i * 19;
    ctx.beginPath();
    ctx.moveTo(ox, y);
    ctx.lineTo(ox + thick, y);
    ctx.lineTo(ox + w + thick, y + h / 2);
    ctx.lineTo(ox + thick, y + h);
    ctx.lineTo(ox, y + h);
    ctx.lineTo(ox + w, y + h / 2);
    ctx.closePath();
    ctx.fillStyle = i < 2 ? primary : accent;
    ctx.fill();
  }
  ctx.restore();
}

function drawSpeedometerGauge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  speedKmh: number,
  accent: string,
  primary: string,
  isDarkText: boolean
): void {
  ctx.save();
  const startAngle = Math.PI * 0.72;
  const endAngle = Math.PI * 2.28;
  const totalSweep = endAngle - startAngle;
  const ratio = Math.max(0.18, Math.min(1, (speedKmh - 140) / 250));
  const valueAngle = startAngle + totalSweep * ratio;

  // Dark circular dial backdrop
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
  ctx.fillStyle = isDarkText
    ? 'rgba(255, 255, 255, 0.86)'
    : 'rgba(10, 14, 22, 0.78)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = hexToRgba(primary, 0.28);
  ctx.stroke();

  // Outer faint track
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 2, startAngle, endAngle);
  ctx.strokeStyle = hexToRgba(primary, 0.22);
  ctx.lineWidth = 8;
  ctx.lineCap = 'butt';
  ctx.stroke();

  // Glowing neon-accent progress arc
  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 2, startAngle, valueAngle);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.lineCap = 'butt';
  ctx.stroke();
  ctx.restore();

  // Fine radial tick marks (with redline zone at the end)
  const ticks = 24;
  for (let i = 0; i <= ticks; i++) {
    const frac = i / ticks;
    const a = startAngle + totalSweep * frac;
    const isMajor = i % 4 === 0;
    const rIn = radius - (isMajor ? 16 : 12);
    const rOut = radius - 7;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
    ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
    ctx.strokeStyle =
      frac >= 0.82
        ? '#FF3B30'
        : frac <= ratio
          ? primary
          : hexToRgba(primary, 0.35);
    ctx.lineWidth = isMajor ? 2 : 1.1;
    ctx.stroke();
  }

  // Bold speed numeral
  ctx.fillStyle = primary;
  ctx.font = displayFont(42, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.round(speedKmh)), cx, cy - 3);

  // KM/H unit
  ctx.fillStyle = hexToRgba(primary, 0.85);
  ctx.font = displayFont(16, 700);
  ctx.fillText('KM/H', cx, cy + 23);

  // Micro SMASH SPEED label at bottom gap
  ctx.fillStyle = hexToRgba(primary, 0.72);
  ctx.font = displayFont(12, 700);
  ctx.fillText('SMASH SPEED', cx, cy + radius + 1);

  ctx.restore();
}

export const kineticPosterTemplate: TemplateDefinition = {
  id: 'kinetic-poster',
  name: 'Kinetic Poster',
  thaiName: 'สปอร์ตโปสเตอร์',
  description: 'High-energy slanted athletic typography, chevrons & smash gauge',
  bestFor: 'Action shots, 1:1 & 4:5',
  logicalWidth: WIDTH,
  logicalHeight: 560,
  measureHeight(state: OverlayState): number {
    return computeKineticLayout(state).height;
  },
  draw(
    ctx: CanvasRenderingContext2D,
    state: OverlayState,
    opts?: DrawContextOptions
  ): { width: number; height: number } {
    const layout = computeKineticLayout(state);
    const colors = resolveThemeColors(state.style, state.match);
    const { match, style } = state;
    const winner = getWinningSide(match);

    ctx.save();

    let zoneY = PAD_Y;

    // -----------------------------------------------------------------------
    // 1. TOP ZONE: Meta + Tilted 2-line Title (left) | Huge 2:0 (right)
    // -----------------------------------------------------------------------
    if (layout.topZoneH > 0) {
      const leftMaxW = layout.showSetScore ? 420 : WIDTH - PAD_X * 2;
      let leftY = zoneY;

      // Meta box with 4 corner crosshairs
      if (layout.metaText) {
        const metaUpper = layout.metaText.toUpperCase();
        ctx.font = displayFont(26, 700);
        const textW = Math.min(leftMaxW - 36, ctx.measureText(metaUpper).width);
        const boxW = Math.max(180, textW + 40);
        const boxH = 44;
        const boxX = PAD_X + 6;
        const boxY = leftY + 6;

        ctx.fillStyle = colors.isDarkText
          ? 'rgba(255, 255, 255, 0.78)'
          : 'rgba(15, 20, 28, 0.72)';
        ctx.fillRect(boxX, boxY, boxW, boxH);

        // 4 framing crosshairs around meta box
        const ch = 8;
        drawTwoToneCrosshair(ctx, boxX, boxY, ch, colors.primary, colors.primary);
        drawTwoToneCrosshair(ctx, boxX + boxW, boxY, ch, colors.primary, colors.primary);
        drawTwoToneCrosshair(ctx, boxX, boxY + boxH, ch, colors.primary, colors.primary);
        drawTwoToneCrosshair(ctx, boxX + boxW, boxY + boxH, ch, colors.primary, colors.primary);

        ctx.fillStyle = colors.primary;
        ctx.textBaseline = 'middle';
        drawFittedText(
          ctx,
          metaUpper,
          boxX + boxW / 2,
          boxY + boxH / 2 + 1,
          boxW - 24,
          25,
          15,
          (s) => displayFont(s, 700),
          'center'
        );
        leftY += 56;
      }

      // Tilted Bold 2-line Tournament Title framed by hazard stripe bars
      if (layout.titleText) {
        if (layout.metaText) leftY += 22;
        ctx.save();
        ctx.translate(PAD_X + 10, leftY + 14);
        ctx.rotate(-0.105); // ~ -6 degrees energetic streetwear tilt

        const barW = Math.min(leftMaxW - 10, 390);
        drawHazardBar(ctx, 0, -14, barW, 11, colors.primary, colors.accent);

        withDropShadow(
          ctx,
          style.dropShadow,
          () => {
            ctx.fillStyle = colors.primary;
            ctx.textBaseline = 'top';
            if (layout.titleLines.length > 1) {
              drawFittedText(
                ctx,
                layout.titleLines[0],
                0,
                6,
                barW,
                62,
                28,
                (s) => displayFont(s, 800, true),
                'left'
              );
              drawFittedText(
                ctx,
                layout.titleLines[1],
                0,
                66,
                barW,
                62,
                28,
                (s) => displayFont(s, 800, true),
                'left'
              );
            } else {
              drawFittedText(
                ctx,
                layout.titleLines[0],
                0,
                8,
                barW,
                64,
                30,
                (s) => displayFont(s, 800, true),
                'left'
              );
            }
          },
          { color: colors.shadowColor, blur: 16, offsetY: 5 }
        );

        const bottomBarY = layout.titleLines.length > 1 ? 132 : 76;
        drawHazardBar(ctx, 20, bottomBarY, barW - 10, 10, colors.accent, colors.primary);
        ctx.restore();
      }

      // Right: Oversized Kinetic Set Score (2:0) with neon accent stroke + offset wireframe shadow
      if (layout.showSetScore) {
        const scoreA = String(match.teamA.setsWon);
        const scoreB = String(match.teamB.setsWon);
        const scoreCenterX = WIDTH - PAD_X - 220;
        const scoreCenterY = zoneY + layout.topZoneH / 2 + 4;

        // Framing two-tone crosshairs around the giant score
        drawTwoToneCrosshair(ctx, WIDTH - PAD_X - 18, zoneY + 14, 16, colors.primary, colors.accent);
        drawTwoToneCrosshair(ctx, scoreCenterX - 200, zoneY + layout.topZoneH - 12, 14, colors.primary, colors.accent);
        drawTwoToneCrosshair(ctx, WIDTH - PAD_X - 24, zoneY + layout.topZoneH - 22, 14, colors.primary, colors.accent);

        ctx.save();
        ctx.translate(scoreCenterX, scoreCenterY);
        ctx.rotate(-0.085); // dynamic kinetic slant

        const fontSize = 248;
        ctx.font = displayFont(fontSize, 800, true);
        const wA = ctx.measureText(scoreA).width;
        const wColon = ctx.measureText(':').width;
        const wB = ctx.measureText(scoreB).width;
        const totalW = wA + wColon + wB + 18;
        const startX = -totalW / 2;

        withDropShadow(
          ctx,
          style.dropShadow,
          () => {
            ctx.font = displayFont(fontSize, 800, true);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'miter';

            const drawKineticGlyph = (
              glyph: string,
              gx: number,
              gy: number,
              isWinnerHighlight: boolean
            ) => {
              // 1. Offset wireframe echo shadow
              ctx.lineWidth = 4;
              ctx.strokeStyle = hexToRgba(colors.accent, 0.72);
              ctx.strokeText(glyph, gx + 10, gy + 10);

              // 2. Bold outer neon accent outline
              ctx.lineWidth = 9;
              ctx.strokeStyle = colors.accent;
              ctx.strokeText(glyph, gx, gy);

              // 3. Crisp primary fill (or accent-tinted highlight)
              ctx.fillStyle = isWinnerHighlight ? colors.primary : hexToRgba(colors.primary, 0.92);
              ctx.fillText(glyph, gx, gy);
            };

            drawKineticGlyph(scoreA, startX, 0, winner === 'A');
            drawKineticGlyph(':', startX + wA + 6, -12, false);
            drawKineticGlyph(scoreB, startX + wA + wColon + 14, 0, winner === 'B');
          },
          { color: colors.shadowColor, blur: 24, offsetY: 8 }
        );

        ctx.restore();
      }

      zoneY += layout.topZoneH;
    }

    // -----------------------------------------------------------------------
    // 2. MID ZONE: Chevrons + Tilted DENT vs ENG + Game Scores
    // -----------------------------------------------------------------------
    if (layout.hasMidZone) {
      if (layout.topZoneH > 0) zoneY += 22;
      ctx.save();
      ctx.translate(PAD_X + 6, zoneY);
      ctx.rotate(-0.06); // subtle upward streetwear angle

      drawChevronArrows(ctx, 0, 0, 4, colors.primary, colors.accent);

      let midY = 30;
      const midMaxW = 540;

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          if (layout.showTeamAbbr) {
            const abbrA = (match.teamA.abbr || 'TEAM A').toUpperCase();
            const abbrB = (match.teamB.abbr || 'TEAM B').toUpperCase();
            const logoA = state.visibility.showOrgLogo
              ? getLogoImage(opts, match.teamA.logoUrl, match.teamA.abbr)
              : null;
            const logoB = state.visibility.showOrgLogo
              ? getLogoImage(opts, match.teamB.logoUrl, match.teamB.abbr)
              : null;
            const logoR = 22;
            const logoGap = 10;
            const logoTotalW =
              (logoA ? logoR * 2 + logoGap : 0) + (logoB ? logoR * 2 + logoGap : 0);
            const fullLine = `${abbrA}  vs  ${abbrB}`;
            const textStartX = logoA ? logoR * 2 + logoGap : 0;

            if (logoA) {
              drawOrgLogoCircle(ctx, logoA, abbrA, logoR, midY + 34, logoR, {
                bg: '#FFFFFF',
                borderColor: colors.accent,
                borderWidth: 2,
                paddingRatio: 0.14,
              });
            }

            // Accent offset shadow outline behind team names
            ctx.textBaseline = 'top';
            ctx.fillStyle = hexToRgba(colors.accent, 0.82);
            const fitted = drawFittedText(
              ctx,
              fullLine,
              textStartX + 4,
              midY + 4,
              Math.max(120, midMaxW - logoTotalW),
              68,
              32,
              (s) => displayFont(s, 800, true),
              'left'
            );

            // Crisp primary text on top
            ctx.fillStyle = colors.primary;
            ctx.font = displayFont(fitted.size, 800, true);
            ctx.textAlign = 'left';
            ctx.fillText(fitted.text, textStartX, midY);

            if (logoB) {
              drawOrgLogoCircle(
                ctx,
                logoB,
                abbrB,
                textStartX + fitted.width + logoGap + logoR,
                midY + 34,
                logoR,
                {
                  bg: '#FFFFFF',
                  borderColor: colors.accent,
                  borderWidth: 2,
                  paddingRatio: 0.14,
                }
              );
            }

            // Small L-bracket accent under right end of matchup
            const bx = Math.min(
              midMaxW,
              textStartX + fitted.width + (logoB ? logoR * 2 + logoGap : 0) + 10
            );
            ctx.strokeStyle = colors.accent;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(bx - 64, midY + 68);
            ctx.lineTo(bx, midY + 68);
            ctx.lineTo(bx, midY + 42);
            ctx.stroke();

            midY += 74;
          }

          if (layout.showGameScores) {
            if (layout.showTeamAbbr) midY += 6;
            const scoresLine = match.gameScores
              .map((g) => `${g.a}-${g.b}`)
              .join('   •   ');
            ctx.fillStyle = colors.primary;
            ctx.textBaseline = 'top';
            drawFittedText(
              ctx,
              scoresLine,
              2,
              midY,
              midMaxW,
              32,
              18,
              (s) => displayFont(s, 700),
              'left'
            );
          }
        },
        { color: colors.shadowColor, blur: 16, offsetY: 4 }
      );

      ctx.restore();
      zoneY += layout.midZoneH;
    }

    // -----------------------------------------------------------------------
    // 3. BOTTOM BAR: Speedometer Gauge | Bracketed Players | Metallic Medal
    // -----------------------------------------------------------------------
    if (layout.hasBottomBar) {
      if (zoneY > PAD_Y) zoneY += 26;
      const barCenterY = zoneY + layout.bottomBarH / 2;

      let centerLeft = PAD_X;
      let centerRight = WIDTH - PAD_X;

      // Bottom-Left: Speedometer Gauge
      if (layout.smashText && match.maxSmashKmh) {
        const gaugeR = 54;
        const gaugeCx = PAD_X + gaugeR + 10;
        withDropShadow(
          ctx,
          style.dropShadow,
          () => {
            drawSpeedometerGauge(
              ctx,
              gaugeCx,
              barCenterY,
              gaugeR,
              match.maxSmashKmh!,
              colors.accent,
              colors.primary,
              colors.isDarkText
            );
          },
          { color: colors.shadowColor, blur: 14, offsetY: 4 }
        );
        centerLeft = gaugeCx + gaugeR + 30;
      }

      // Bottom-Right: Prominent 3D Metallic Medal
      if (layout.showMedal) {
        const medalR = 42;
        const medalCx = WIDTH - PAD_X - medalR - 8;
        const medalCy = barCenterY + 6;
        drawMedalBadge(ctx, medalCx, medalCy, medalR, match.medal, {
          showRibbon: true,
        });
        centerRight = medalCx - medalR - 28;
      }

      // Bottom-Center: Corner-Bracketed Player Plate (+ Extra Stats)
      if (layout.showPlayers || layout.extraItems.length > 0) {
        const boxW = Math.max(200, centerRight - centerLeft);
        const boxH = layout.extraItems.length > 0 && layout.showPlayers ? 86 : 68;
        const boxX = centerLeft;
        const boxY = barCenterY - boxH / 2;

        // Translucent dark plate behind bracketed player names
        ctx.fillStyle = colors.isDarkText
          ? 'rgba(255, 255, 255, 0.78)'
          : 'rgba(10, 14, 22, 0.68)';
        ctx.fillRect(boxX, boxY, boxW, boxH);

        // Thick corner L-brackets (top-left, bottom-left, top-right, bottom-right)
        const arm = 22;
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = 4;
        ctx.beginPath();
        // TL
        ctx.moveTo(boxX, boxY + arm);
        ctx.lineTo(boxX, boxY);
        ctx.lineTo(boxX + arm, boxY);
        // BL
        ctx.moveTo(boxX, boxY + boxH - arm);
        ctx.lineTo(boxX, boxY + boxH);
        ctx.lineTo(boxX + arm, boxY + boxH);
        // TR
        ctx.moveTo(boxX + boxW - arm, boxY);
        ctx.lineTo(boxX + boxW, boxY);
        ctx.lineTo(boxX + boxW, boxY + arm);
        // BR
        ctx.moveTo(boxX + boxW, boxY + boxH - arm);
        ctx.lineTo(boxX + boxW, boxY + boxH);
        ctx.lineTo(boxX + boxW - arm, boxY + boxH);
        ctx.stroke();

        // Top & bottom neon accent strips along bracket edges
        ctx.fillStyle = colors.accent;
        ctx.fillRect(boxX + arm + 14, boxY - 3, Math.min(96, boxW * 0.25), 6);
        ctx.fillRect(
          boxX + boxW - arm - Math.min(110, boxW * 0.28) - 10,
          boxY + boxH - 3,
          Math.min(110, boxW * 0.28),
          6
        );

        const pA = formatPlayerNames(match.teamA.players, 'amp');
        const pB = formatPlayerNames(match.teamB.players, 'amp');
        const centerX = boxX + boxW / 2;
        const textMaxW = boxW - 36;

        withDropShadow(
          ctx,
          style.dropShadow,
          () => {
            if (layout.showPlayers) {
              const pY =
                layout.extraItems.length > 0 ? boxY + boxH * 0.38 : boxY + boxH / 2 + 1;
              const fullStr = pA && pB ? `${pA} / ${pB}` : pA || pB;
              ctx.fillStyle = colors.primary;
              ctx.textBaseline = 'middle';
              drawFittedText(
                ctx,
                fullStr.toUpperCase(),
                centerX,
                pY,
                textMaxW,
                34,
                16,
                (s) => displayFont(s, 700),
                'center'
              );
            }

            if (layout.extraItems.length > 0) {
              const eY = layout.showPlayers ? boxY + boxH * 0.74 : boxY + boxH / 2;
              ctx.fillStyle = colors.accent;
              ctx.textBaseline = 'middle';
              drawFittedText(
                ctx,
                layout.extraItems.join('  •  ').toUpperCase(),
                centerX,
                eY,
                textMaxW,
                19,
                12,
                (s) => displayFont(s, 700),
                'center'
              );
            }
          },
          { color: colors.shadowColor, blur: 10, offsetY: 2 }
        );
      }
    }

    ctx.restore();
    return { width: layout.width, height: layout.height };
  },
};
