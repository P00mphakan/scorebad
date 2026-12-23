import type { OverlayState } from '../types';
import {
  DrawContextOptions,
  TemplateDefinition,
  displayFont,
  drawFittedText,
  drawHairline,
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
const SPLIT_X = 686; // ~70% main stub, ~30% right stub
const NOTCH_R = 18;
const CORNER_R = 20;
const PAD_Y = 26;

interface TicketLayout {
  width: number;
  height: number;
  titleText: string | null;
  metaText: string | null;
  showHero: boolean;
  showGameScores: boolean;
  showPlayers: boolean;
  showMedal: boolean;
  smashText: string | null;
  extraItems: string[];
}

function computeTicketLayout(state: OverlayState): TicketLayout {
  const { match, visibility } = state;
  const titleText = getEffectiveTournamentTitle(match, visibility);
  const metaText = getMatchMetaText(match, visibility);
  const showHero = visibility.showTeamAbbr || visibility.showSetScore;
  const showGameScores = visibility.showGameScores && match.gameScores.length > 0;
  const pA = formatPlayerNames(match.teamA.players, 'slash');
  const pB = formatPlayerNames(match.teamB.players, 'slash');
  const showPlayers = visibility.showPlayerNames && Boolean(pA || pB);
  const showMedal = hasActiveMedal(match, visibility);
  const smashText = getMaxSmashText(match, visibility);
  const extraItems = getExtraStatsItems(match, visibility);

  let leftH = PAD_Y;
  const addLeft = (h: number, gap: number = 12) => {
    if (leftH > PAD_Y) leftH += gap;
    leftH += h;
  };
  if (titleText) addLeft(32, 0);
  if (showHero) addLeft(88, 12);
  if (showGameScores) addLeft(32, 10);
  if (showPlayers) addLeft(30, 10);
  if (extraItems.length > 0) addLeft(24, 10);
  leftH += PAD_Y;

  let rightH = PAD_Y;
  if (metaText) rightH += 46;
  rightH += 76; // deterministic vector barcode
  if (smashText) rightH += 44;
  rightH += PAD_Y;

  const height = Math.max(216, Math.round(Math.max(leftH, rightH)));

  return {
    width: WIDTH,
    height,
    titleText,
    metaText,
    showHero,
    showGameScores,
    showPlayers,
    showMedal,
    smashText,
    extraItems,
  };
}

/**
 * Traces the wireframe ticket outline with rounded corners and semicircular
 * cutouts on left and right edges, plus perforation notches at SPLIT_X.
 */
function traceTicketOutline(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  splitX: number,
  cornerR: number,
  notchR: number
): void {
  const midY = h / 2;
  const perfR = 11;

  ctx.beginPath();
  // Top-left corner
  ctx.moveTo(cornerR, 0);
  // Top edge up to perforation notch
  ctx.lineTo(splitX - perfR, 0);
  ctx.arc(splitX, 0, perfR, Math.PI, 0, true);
  // Top-right corner
  ctx.lineTo(w - cornerR, 0);
  ctx.quadraticCurveTo(w, 0, w, cornerR);
  // Right edge with middle semicircle cutout
  ctx.lineTo(w, midY - notchR);
  ctx.arc(w, midY, notchR, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(w, h - cornerR);
  ctx.quadraticCurveTo(w, h, w - cornerR, h);
  // Bottom edge back to perforation notch
  ctx.lineTo(splitX + perfR, h);
  ctx.arc(splitX, h, perfR, 0, Math.PI, true);
  // Bottom-left corner
  ctx.lineTo(cornerR, h);
  ctx.quadraticCurveTo(0, h, 0, h - cornerR);
  // Left edge with middle semicircle cutout
  ctx.lineTo(0, midY + notchR);
  ctx.arc(0, midY, notchR, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(0, cornerR);
  ctx.quadraticCurveTo(0, 0, cornerR, 0);
  ctx.closePath();
}

/**
 * Draws a crisp, deterministic vector barcode seeded from matchOrder.
 */
function drawDeterministicBarcode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seedText: string,
  color: string
): void {
  const clean = (seedText || 'MATCH00').toUpperCase();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  ctx.save();
  ctx.fillStyle = color;

  let curX = x;
  const endX = x + w;
  let step = 0;
  while (curX < endX - 2) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const bits = Math.abs(hash);

    const barW = step === 0 || curX + 10 >= endX ? 3 : 1.5 + (bits % 3) * 1.3;
    const gapW = 2 + ((bits >>> 4) % 3) * 1.4;
    if (curX + barW <= endX) {
      ctx.fillRect(curX, y, barW, h);
    }
    curX += barW + gapW;
    step++;
  }
  ctx.restore();
}

export const matchTicketTemplate: TemplateDefinition = {
  id: 'match-ticket',
  name: 'Match Ticket',
  thaiName: 'ตั๋วแมตช์แข่งขัน',
  description: 'Transparent wireframe match ticket with perforation & barcode',
  bestFor: 'IG Stories & Doubles',
  logicalWidth: WIDTH,
  logicalHeight: 290,
  measureHeight(state: OverlayState): number {
    return computeTicketLayout(state).height;
  },
  draw(
    ctx: CanvasRenderingContext2D,
    state: OverlayState,
    opts?: DrawContextOptions
  ): { width: number; height: number } {
    const layout = computeTicketLayout(state);
    const colors = resolveThemeColors(state.style, state.match);
    const { match, visibility, style } = state;
    const winner = getWinningSide(match);

    ctx.save();

    // 1. Transparent Wireframe Ticket Shell
    traceTicketOutline(ctx, WIDTH, layout.height, SPLIT_X, CORNER_R, NOTCH_R);
    ctx.fillStyle = colors.isDarkText
      ? 'rgba(255, 255, 255, 0.24)'
      : 'rgba(10, 14, 22, 0.26)';
    ctx.fill();

    ctx.lineWidth = 2.2;
    ctx.strokeStyle = colors.primary;
    ctx.stroke();

    // Subtle inner wireframe hairline inset
    ctx.save();
    ctx.strokeStyle = colors.hairline;
    ctx.lineWidth = 1;
    ctx.strokeRect(
      NOTCH_R + 10,
      10,
      SPLIT_X - NOTCH_R - 24,
      layout.height - 20
    );
    ctx.restore();

    // 2. Dashed Vertical Perforation Line
    drawHairline(
      ctx,
      SPLIT_X,
      16,
      SPLIT_X,
      layout.height - 16,
      colors.primary,
      1.8,
      [7, 7]
    );

    // 3. Left Main Ticket Stub (~70% width)
    const leftPadX = NOTCH_R + 26;
    const medalSpace = layout.showMedal ? 96 : 0;
    const leftContentW = SPLIT_X - leftPadX - 24 - medalSpace;
    let curY = PAD_Y;
    const advance = (gap: number = 12) => {
      if (curY > PAD_Y) curY += gap;
    };

    withDropShadow(
      ctx,
      style.dropShadow,
      () => {
        if (layout.titleText) {
          ctx.fillStyle = colors.accent;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            layout.titleText.toUpperCase(),
            leftPadX,
            curY,
            SPLIT_X - leftPadX - 24,
            24,
            15,
            (s) => displayFont(s, 700),
            'left'
          );
          curY += 32;
        }

        if (layout.showHero) {
          advance(12);
          const heroMidY = curY + 44;
          const logoA = visibility.showOrgLogo
            ? getLogoImage(opts, match.teamA.logoUrl, match.teamA.abbr)
            : null;
          const logoB = visibility.showOrgLogo
            ? getLogoImage(opts, match.teamB.logoUrl, match.teamB.abbr)
            : null;
          const logoR = 17;
          const logoGap = 8;

          if (visibility.showTeamAbbr && visibility.showSetScore) {
            const abbrLine = `${(match.teamA.abbr || 'TEAM A').toUpperCase()}  vs  ${(match.teamB.abbr || 'TEAM B').toUpperCase()}`;
            let teamX = leftPadX;
            if (logoA) {
              drawOrgLogoCircle(ctx, logoA, match.teamA.abbr, teamX + logoR, heroMidY, logoR, {
                bg: '#FFFFFF',
                borderColor: colors.hairline,
                borderWidth: 1.4,
                paddingRatio: 0.14,
              });
              teamX += logoR * 2 + logoGap;
            }

            const logoOverhead = (logoA ? logoR * 2 + logoGap : 0) + (logoB ? logoR * 2 + logoGap : 0);
            ctx.fillStyle = colors.primary;
            ctx.textBaseline = 'middle';
            const fittedTeams = drawFittedText(
              ctx,
              abbrLine,
              teamX,
              heroMidY,
              Math.max(100, leftContentW * 0.56 - logoOverhead),
              44,
              22,
              (s) => displayFont(s, 800),
              'left'
            );

            let afterTeamsX = teamX + fittedTeams.width;
            if (logoB) {
              drawOrgLogoCircle(
                ctx,
                logoB,
                match.teamB.abbr,
                afterTeamsX + logoGap + logoR,
                heroMidY,
                logoR,
                {
                  bg: '#FFFFFF',
                  borderColor: colors.hairline,
                  borderWidth: 1.4,
                  paddingRatio: 0.14,
                }
              );
              afterTeamsX += logoR * 2 + logoGap;
            }

            // Large Set Score alongside teams
            const scoreX = afterTeamsX + 22;
            const scoreA = String(match.teamA.setsWon);
            const scoreB = String(match.teamB.setsWon);
            ctx.font = displayFont(84, 800);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';

            ctx.fillStyle = winner === 'A' ? colors.accent : colors.primary;
            ctx.fillText(scoreA, scoreX, heroMidY + 2);
            const wA = ctx.measureText(scoreA).width;

            ctx.fillStyle = colors.muted;
            ctx.fillText(' - ', scoreX + wA, heroMidY);
            const wDash = ctx.measureText(' - ').width;

            ctx.fillStyle = winner === 'B' ? colors.accent : colors.primary;
            ctx.fillText(scoreB, scoreX + wA + wDash, heroMidY + 2);
          } else if (visibility.showSetScore) {
            const scoreStr = `${match.teamA.setsWon}  -  ${match.teamB.setsWon}`;
            ctx.fillStyle = colors.accent;
            ctx.font = displayFont(84, 800);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(scoreStr, leftPadX, heroMidY + 2);
          } else {
            const abbrLine = `${(match.teamA.abbr || 'TEAM A').toUpperCase()}  vs  ${(match.teamB.abbr || 'TEAM B').toUpperCase()}`;
            let teamX = leftPadX;
            if (logoA) {
              drawOrgLogoCircle(ctx, logoA, match.teamA.abbr, teamX + logoR, heroMidY, logoR, {
                bg: '#FFFFFF',
                borderColor: colors.hairline,
                borderWidth: 1.4,
                paddingRatio: 0.14,
              });
              teamX += logoR * 2 + logoGap;
            }
            const logoOverhead = (logoA ? logoR * 2 + logoGap : 0) + (logoB ? logoR * 2 + logoGap : 0);
            ctx.fillStyle = colors.primary;
            ctx.textBaseline = 'middle';
            const fitted = drawFittedText(
              ctx,
              abbrLine,
              teamX,
              heroMidY,
              Math.max(120, leftContentW - logoOverhead),
              52,
              24,
              (s) => displayFont(s, 800),
              'left'
            );
            if (logoB) {
              drawOrgLogoCircle(
                ctx,
                logoB,
                match.teamB.abbr,
                teamX + fitted.width + logoGap + logoR,
                heroMidY,
                logoR,
                {
                  bg: '#FFFFFF',
                  borderColor: colors.hairline,
                  borderWidth: 1.4,
                  paddingRatio: 0.14,
                }
              );
            }
          }

          curY += 88;
        }

        if (layout.showGameScores) {
          advance(10);
          const gameStr = match.gameScores
            .map((g) => `${g.a}-${g.b}`)
            .join('   •   ');
          ctx.fillStyle = colors.secondary;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            gameStr,
            leftPadX,
            curY,
            leftContentW,
            28,
            18,
            (s) => displayFont(s, 700),
            'left'
          );
          curY += 32;
        }

        if (layout.showPlayers) {
          advance(10);
          const pA = formatPlayerNames(match.teamA.players, 'slash');
          const pB = formatPlayerNames(match.teamB.players, 'slash');
          const playersStr = pA && pB ? `${pA}  vs  ${pB}` : pA || pB;
          ctx.fillStyle = colors.primary;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            playersStr,
            leftPadX,
            curY,
            leftContentW,
            22,
            14,
            (s) => uiFont(s, 500),
            'left'
          );
          curY += 30;
        }

        if (layout.extraItems.length > 0) {
          advance(10);
          ctx.fillStyle = colors.muted;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            layout.extraItems.join('  •  '),
            leftPadX,
            curY,
            leftContentW,
            18,
            12,
            (s) => displayFont(s, 600),
            'left'
          );
          curY += 24;
        }
      },
      { color: colors.shadowColor, blur: 10, offsetY: 2 }
    );

    // Medal Stamp on right edge of left stub
    if (layout.showMedal) {
      const stampCx = SPLIT_X - 58;
      const stampCy = layout.height / 2 + 8;
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.arc(stampCx, stampCy, 40, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(colors.accent, 0.75);
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();

      drawMedalBadge(ctx, stampCx, stampCy, 28, match.medal, {
        showRibbon: false,
      });
    }

    // 4. Right Stub (~30% width): Meta, Deterministic Vector Barcode, Max Smash
    const rightX = SPLIT_X + 20;
    const rightW = WIDTH - SPLIT_X - NOTCH_R - 36;
    const rightCenterX = rightX + rightW / 2;

    const barcodeH = 56;
    const stubContentH =
      (layout.metaText ? 46 : 0) +
      (barcodeH + 18) +
      (layout.smashText ? 44 : 0);
    let rY = Math.max(PAD_Y, (layout.height - stubContentH) / 2);

    withDropShadow(
      ctx,
      style.dropShadow,
      () => {
        if (layout.metaText) {
          ctx.fillStyle = colors.primary;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            layout.metaText.toUpperCase(),
            rightCenterX,
            rY,
            rightW,
            24,
            14,
            (s) => displayFont(s, 700),
            'center'
          );
          drawHairline(
            ctx,
            rightX + 8,
            rY + 34,
            rightX + rightW - 8,
            rY + 34,
            colors.hairline,
            1
          );
          rY += 46;
        }

        // Deterministic Barcode generated from matchOrder
        const seed =
          `${match.matchDay || ''}-${match.matchOrder || ''}-${match.teamA.abbr || ''}`.trim();
        drawDeterministicBarcode(
          ctx,
          rightX + 4,
          rY,
          rightW - 8,
          barcodeH,
          seed,
          colors.primary
        );

        const codeLabel = (match.matchOrder || 'BADMINTON').toUpperCase();
        ctx.fillStyle = colors.muted;
        ctx.font = displayFont(14, 600);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(codeLabel, rightCenterX, rY + barcodeH + 4);
        rY += barcodeH + 24;

        if (layout.smashText) {
          ctx.fillStyle = colors.muted;
          ctx.font = displayFont(14, 700);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText('MAX SMASH', rightCenterX, rY);

          ctx.fillStyle = colors.accent;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            layout.smashText,
            rightCenterX,
            rY + 17,
            rightW,
            26,
            16,
            (s) => displayFont(s, 800),
            'center'
          );
        }
      },
      { color: colors.shadowColor, blur: 8, offsetY: 2 }
    );

    ctx.restore();
    return { width: WIDTH, height: layout.height };
  },
};
