import type { OverlayState } from '../types';
import {
  DrawContextOptions,
  TemplateDefinition,
  displayFont,
  drawFittedText,
  drawFrostedRect,
  drawHairline,
  drawMedalBadge,
  drawOrgLogoCircle,
  drawShuttlecockIcon,
  formatPlayerNames,
  getEffectiveTournamentTitle,
  getExtraStatsItems,
  getLogoImage,
  getMatchMetaText,
  getMaxSmashText,
  getWinningSide,
  hasActiveMedal,
  resolveThemeColors,
  uiFont,
  withDropShadow,
} from './helpers';

const WIDTH = 468;
const PAD_X = 24;
const PAD_Y = 20;

interface CornerStampLayout {
  width: number;
  height: number;
  headerText: string | null;
  showScoreLine: boolean;
  showGameScores: boolean;
  showPlayers: boolean;
  extraItems: string[];
  showMedal: boolean;
  smashText: string | null;
  hasFooter: boolean;
}

function computeCornerStampLayout(state: OverlayState): CornerStampLayout {
  const { match, visibility } = state;
  const title = getEffectiveTournamentTitle(match, visibility);
  const meta = getMatchMetaText(match, visibility, ' ');
  const headerParts = [title, meta].filter((p): p is string => Boolean(p));
  const headerText = headerParts.length > 0 ? headerParts.join(' • ') : null;

  const showScoreLine = visibility.showTeamAbbr || visibility.showSetScore;
  const showGameScores = visibility.showGameScores && match.gameScores.length > 0;
  const pA = formatPlayerNames(match.teamA.players, 'slash');
  const pB = formatPlayerNames(match.teamB.players, 'slash');
  const showPlayers = visibility.showPlayerNames && Boolean(pA || pB);
  const extraItems = getExtraStatsItems(match, visibility);
  const showMedal = hasActiveMedal(match, visibility);
  const smashText = getMaxSmashText(match, visibility);
  const hasFooter = Boolean(showMedal || smashText);

  let h = PAD_Y;
  const add = (rowH: number, gap: number = 8) => {
    if (h > PAD_Y) h += gap;
    h += rowH;
  };

  if (headerText) add(22, 0);
  if (showScoreLine) add(50, 8);
  if (showGameScores) add(26, 6);
  if (showPlayers) add(24, 6);
  if (extraItems.length > 0) add(20, 6);
  if (hasFooter) add(36, 12);

  h += PAD_Y;
  const height = Math.max(90, Math.round(h));

  return {
    width: WIDTH,
    height,
    headerText,
    showScoreLine,
    showGameScores,
    showPlayers,
    extraItems,
    showMedal,
    smashText,
    hasFooter,
  };
}

export const cornerStampTemplate: TemplateDefinition = {
  id: 'corner-stamp',
  name: 'Corner Stamp',
  thaiName: 'ตรามุมภาพมินิมอล',
  description: 'Ultra-compact corner badge leaving 85%+ of your photo clean',
  bestFor: 'Photographer shots & minimal look',
  logicalWidth: WIDTH,
  logicalHeight: 210,
  measureHeight(state: OverlayState): number {
    return computeCornerStampLayout(state).height;
  },
  draw(
    ctx: CanvasRenderingContext2D,
    state: OverlayState,
    opts?: DrawContextOptions
  ): { width: number; height: number } {
    const layout = computeCornerStampLayout(state);
    const colors = resolveThemeColors(state.style, state.match);
    const { match, visibility, style } = state;
    const winner = getWinningSide(match);
    const innerW = WIDTH - PAD_X * 2;

    ctx.save();

    // Subtle frosted corner badge
    drawFrostedRect(ctx, 0, 0, WIDTH, layout.height, {
      radius: 20,
      fillColor: colors.glassFill,
      transparentFillColor: colors.glassFillTransparent,
      borderColor: colors.glassBorder,
      borderWidth: 1.2,
      highlightColor: colors.glassHighlight,
      blurPx: 14,
      drawOpts: opts,
      templateLogicalSize: { width: WIDTH, height: layout.height },
    });

    // Tiny accent top-left indicator pill
    ctx.fillStyle = colors.accent;
    ctx.fillRect(PAD_X, 0, 38, 3.5);

    let curY = PAD_Y;
    const advance = (gap: number = 8) => {
      if (curY > PAD_Y) curY += gap;
    };

    withDropShadow(
      ctx,
      style.dropShadow,
      () => {
        // 1. Micro Header: TOURNAMENT NAME • DAY 2 #36
        if (layout.headerText) {
          ctx.fillStyle = colors.muted;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            layout.headerText.toUpperCase(),
            PAD_X,
            curY,
            innerW,
            16,
            11,
            (s) => uiFont(s, 600),
            'left'
          );
          curY += 22;
        }

        // 2. Bold Single-Line Score: [logo] DENT 2 - 1 ENG [logo]
        if (layout.showScoreLine) {
          advance(8);
          const lineY = curY + 26;
          const logoA = visibility.showOrgLogo
            ? getLogoImage(opts, match.teamA.logoUrl, match.teamA.abbr)
            : null;
          const logoB = visibility.showOrgLogo
            ? getLogoImage(opts, match.teamB.logoUrl, match.teamB.abbr)
            : null;
          const logoR = 14;
          const logoGap = 7;

          if (visibility.showTeamAbbr && visibility.showSetScore) {
            const abbrA = (match.teamA.abbr || 'TEAM A').toUpperCase();
            const abbrB = (match.teamB.abbr || 'TEAM B').toUpperCase();
            const scoreA = String(match.teamA.setsWon);
            const scoreB = String(match.teamB.setsWon);
            const logoOverhead =
              (logoA ? logoR * 2 + logoGap : 0) + (logoB ? logoR * 2 + logoGap : 0);
            const availW = Math.max(120, innerW - logoOverhead);

            // Compute widths at base size, shrink uniformly if needed
            let size = 46;
            const fullStr = `${abbrA}  ${scoreA} - ${scoreB}  ${abbrB}`;
            ctx.font = displayFont(size, 800);
            let totalW = ctx.measureText(fullStr).width;
            while (totalW > availW && size > 20) {
              size -= 2;
              ctx.font = displayFont(size, 800);
              totalW = ctx.measureText(fullStr).width;
            }

            let x = PAD_X;
            if (logoA) {
              drawOrgLogoCircle(ctx, logoA, abbrA, x + logoR, lineY, logoR, {
                bg: '#FFFFFF',
                borderColor: colors.glassBorder,
                borderWidth: 1.2,
                paddingRatio: 0.14,
              });
              x += logoR * 2 + logoGap;
            }

            ctx.font = displayFont(size, 800);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';

            const drawSeg = (text: string, color: string) => {
              ctx.fillStyle = color;
              ctx.fillText(text, x, lineY);
              x += ctx.measureText(text).width;
            };

            drawSeg(`${abbrA}  `, colors.primary);
            drawSeg(scoreA, winner === 'A' ? colors.accent : colors.primary);
            drawSeg(' - ', colors.muted);
            drawSeg(scoreB, winner === 'B' ? colors.accent : colors.primary);
            drawSeg(`  ${abbrB}`, colors.primary);

            if (logoB) {
              drawOrgLogoCircle(ctx, logoB, abbrB, x + logoGap + logoR, lineY, logoR, {
                bg: '#FFFFFF',
                borderColor: colors.glassBorder,
                borderWidth: 1.2,
                paddingRatio: 0.14,
              });
            }
          } else if (visibility.showSetScore) {
            ctx.fillStyle = colors.accent;
            ctx.font = displayFont(48, 800);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${match.teamA.setsWon} - ${match.teamB.setsWon}`, PAD_X, lineY);
          } else {
            const abbrLine = `${(match.teamA.abbr || 'TEAM A').toUpperCase()}  vs  ${(match.teamB.abbr || 'TEAM B').toUpperCase()}`;
            let x = PAD_X;
            if (logoA) {
              drawOrgLogoCircle(ctx, logoA, match.teamA.abbr, x + logoR, lineY, logoR, {
                bg: '#FFFFFF',
                borderColor: colors.glassBorder,
                borderWidth: 1.2,
                paddingRatio: 0.14,
              });
              x += logoR * 2 + logoGap;
            }
            const logoOverhead =
              (logoA ? logoR * 2 + logoGap : 0) + (logoB ? logoR * 2 + logoGap : 0);
            ctx.fillStyle = colors.primary;
            ctx.textBaseline = 'middle';
            const fitted = drawFittedText(
              ctx,
              abbrLine,
              x,
              lineY,
              Math.max(100, innerW - logoOverhead),
              42,
              20,
              (s) => displayFont(s, 800),
              'left'
            );
            if (logoB) {
              drawOrgLogoCircle(
                ctx,
                logoB,
                match.teamB.abbr,
                x + fitted.width + logoGap + logoR,
                lineY,
                logoR,
                {
                  bg: '#FFFFFF',
                  borderColor: colors.glassBorder,
                  borderWidth: 1.2,
                  paddingRatio: 0.14,
                }
              );
            }
          }
          curY += 50;
        }

        // 3. Compact Game Scores: 21-18 • 19-21 • 21-15
        if (layout.showGameScores) {
          advance(6);
          const scoresStr = match.gameScores
            .map((g) => `${g.a}-${g.b}`)
            .join('  •  ');
          ctx.fillStyle = colors.secondary;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            scoresStr,
            PAD_X,
            curY,
            innerW,
            22,
            14,
            (s) => displayFont(s, 600),
            'left'
          );
          curY += 26;
        }

        // 4. Compact Player Names
        if (layout.showPlayers) {
          advance(6);
          const pA = formatPlayerNames(match.teamA.players, 'slash');
          const pB = formatPlayerNames(match.teamB.players, 'slash');
          const playersStr = pA && pB ? `${pA} vs ${pB}` : pA || pB;
          ctx.fillStyle = colors.secondary;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            playersStr,
            PAD_X,
            curY,
            innerW,
            17,
            12,
            (s) => uiFont(s, 500),
            'left'
          );
          curY += 24;
        }

        // 5. Extra Stats
        if (layout.extraItems.length > 0) {
          advance(6);
          ctx.fillStyle = colors.muted;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            layout.extraItems.join(' • '),
            PAD_X,
            curY,
            innerW,
            15,
            11,
            (s) => displayFont(s, 600),
            'left'
          );
          curY += 20;
        }
      },
      { color: colors.shadowColor, blur: 8, offsetY: 2 }
    );

    // 6. Micro Footer: Medal | Shuttle + Max Smash
    if (layout.hasFooter) {
      advance(12);
      drawHairline(ctx, PAD_X, curY, WIDTH - PAD_X, curY, colors.hairline, 1);

      const footMidY = curY + 22;
      let cursorX = PAD_X;

      if (layout.showMedal) {
        drawMedalBadge(ctx, cursorX + 13, footMidY, 13, match.medal, {
          showRibbon: false,
        });
        cursorX += 34;

        if (layout.smashText) {
          drawHairline(
            ctx,
            cursorX,
            footMidY - 8,
            cursorX,
            footMidY + 8,
            colors.hairline,
            1.2
          );
          cursorX += 14;
        }
      }

      if (layout.smashText) {
        drawShuttlecockIcon(
          ctx,
          cursorX + 10,
          footMidY,
          19,
          colors.primary,
          colors.accent
        );
        cursorX += 26;

        ctx.fillStyle = colors.accent;
        ctx.textBaseline = 'middle';
        drawFittedText(
          ctx,
          layout.smashText,
          cursorX,
          footMidY + 1,
          WIDTH - PAD_X - cursorX,
          20,
          14,
          (s) => displayFont(s, 700),
          'left'
        );
      }
    }

    ctx.restore();
    return { width: WIDTH, height: layout.height };
  },
};
