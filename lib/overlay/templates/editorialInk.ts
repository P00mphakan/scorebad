import type { OverlayState } from '../types';
import {
  LOGICAL_WIDTH,
  displayFont,
  drawFittedText,
  drawHairline,
  drawMedalBadge,
  drawOrgLogoCircle,
  drawSpeedometerMiniIcon,
  fitText,
  formatPlayerNames,
  getEffectiveTournamentTitle,
  getExtraStatsItems,
  getLogoImage,
  getMatchMetaText,
  getMaxSmashText,
  hasActiveMedal,
  resolveThemeColors,
  uiFont,
  withDropShadow,
  type DrawContextOptions,
  type TemplateDefinition,
} from './helpers';

interface EditorialLayout {
  headerText: string | null;
  hasHeader: boolean;
  pA: string;
  pB: string;
  hasPlayers: boolean;
  hasSetScore: boolean;
  hasTeamAbbr: boolean;
  hasHero: boolean;
  hasGames: boolean;
  hasMedal: boolean;
  maxSmash: string | null;
  extraStats: string[];
  hasFooter: boolean;
  hasExtraRow: boolean;
  totalHeight: number;
}

function computeLayout(state: OverlayState): EditorialLayout {
  const { match, visibility } = state;
  const title = getEffectiveTournamentTitle(match, visibility);
  const meta = getMatchMetaText(match, visibility, ' • ');
  const headerParts = [title, meta].filter((x): x is string => Boolean(x));
  const headerText = headerParts.length > 0 ? headerParts.join('   •   ') : null;
  const hasHeader = Boolean(headerText);

  const pA = formatPlayerNames(match.teamA.players, 'slash');
  const pB = formatPlayerNames(match.teamB.players, 'slash');
  const hasPlayers = visibility.showPlayerNames && Boolean(pA || pB);

  const hasSetScore = visibility.showSetScore;
  const hasTeamAbbr = visibility.showTeamAbbr && Boolean(match.teamA.abbr || match.teamB.abbr);
  const hasHero = hasSetScore || hasTeamAbbr;

  const hasGames = visibility.showGameScores && match.gameScores.length > 0;
  const hasMedal = hasActiveMedal(match, visibility);
  const maxSmash = getMaxSmashText(match, visibility);
  const extraStats = getExtraStatsItems(match, visibility);
  const hasFooter = hasMedal || Boolean(maxSmash);
  const hasExtraRow = extraStats.length > 0;

  let h = 24; // top pad

  if (hasHeader) {
    h += 38 + 16; // header + 1.5px solid rule
    if (hasPlayers || hasHero || hasGames || hasFooter || hasExtraRow) h += 24;
  }

  if (hasPlayers) {
    h += 40;
    if (hasHero || hasGames) h += 10;
  }

  if (hasHero) {
    h += hasSetScore ? 148 : 72;
    if (hasGames) h += 12;
  }

  if (hasGames) {
    h += 44;
  }

  if (hasFooter || hasExtraRow) {
    if (hasHeader || hasPlayers || hasHero || hasGames) {
      h += 20 + 22; // gap + 1.5px bottom rule + gap
    }
    if (hasFooter) {
      h += hasMedal ? 56 : 42;
    }
    if (hasExtraRow) {
      if (hasFooter) h += 10;
      h += 28;
    }
  }

  h += 24; // bottom pad
  if (h < 80) h = 80;

  return {
    headerText,
    hasHeader,
    pA,
    pB,
    hasPlayers,
    hasSetScore,
    hasTeamAbbr,
    hasHero,
    hasGames,
    hasMedal,
    maxSmash,
    extraStats,
    hasFooter,
    hasExtraRow,
    totalHeight: Math.round(h),
  };
}

export const editorialInkTemplate: TemplateDefinition = {
  id: 'editorial-ink',
  name: 'Editorial Ink',
  thaiName: 'นิตยสารมินิมอล',
  description: 'Magazine editorial typography with crisp 1.5px rules and slash scores',
  bestFor: 'Bright high-key photos, white jerseys, light gyms',
  logicalWidth: LOGICAL_WIDTH,
  logicalHeight: 420,
  measureHeight(state: OverlayState): number {
    return computeLayout(state).totalHeight;
  },
  draw(
    ctx: CanvasRenderingContext2D,
    state: OverlayState,
    opts?: DrawContextOptions
  ): { width: number; height: number } {
    const { match, style, visibility } = state;
    const theme = resolveThemeColors(style, match);
    const layout = computeLayout(state);
    const logoA = visibility.showOrgLogo
      ? getLogoImage(opts, match.teamA.logoUrl, match.teamA.abbr)
      : null;
    const logoB = visibility.showOrgLogo
      ? getLogoImage(opts, match.teamB.logoUrl, match.teamB.abbr)
      : null;

    const width = LOGICAL_WIDTH;
    const padX = 64;
    const innerW = width - padX * 2;
    const centerX = width / 2;

    const ruleColor = theme.isDarkText
      ? 'rgba(17, 17, 17, 0.85)'
      : 'rgba(255, 255, 255, 0.80)';

    const shadowOpts = {
      color: theme.shadowColor,
      blur: 12,
      offsetX: 0,
      offsetY: 2,
    };

    let y = 24;

    ctx.save();
    ctx.textBaseline = 'middle';

    // 1. Top Header Line + 1.5px Solid Rule
    if (layout.hasHeader && layout.headerText) {
      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = theme.primary;
          drawFittedText(
            ctx,
            layout.headerText!.toUpperCase(),
            centerX,
            y + 19,
            innerW,
            26,
            14,
            (s) => uiFont(s, 600),
            'center'
          );
        },
        shadowOpts
      );
      y += 38 + 16;
      drawHairline(ctx, padX, y, width - padX, y, ruleColor, 1.8);
      if (
        layout.hasPlayers ||
        layout.hasHero ||
        layout.hasGames ||
        layout.hasFooter ||
        layout.hasExtraRow
      ) {
        y += 24;
      }
    }

    // 2. Player Names Row: P. BOONPIM vs K. WONG
    if (layout.hasPlayers) {
      const midY = y + 20;
      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          if (layout.pA && layout.pB) {
            const fullText = `${layout.pA.toUpperCase()}  vs  ${layout.pB.toUpperCase()}`;
            const fitted = fitText(
              ctx,
              fullText,
              innerW,
              28,
              14,
              (s) => uiFont(s, 600)
            );
            const sz = fitted.size;
            ctx.font = uiFont(sz, 600);
            const wA = ctx.measureText(layout.pA.toUpperCase()).width;
            const wB = ctx.measureText(layout.pB.toUpperCase()).width;
            ctx.font = uiFont(sz, 400);
            const wVs = ctx.measureText('  vs  ').width;

            if (wA + wVs + wB <= innerW + 8) {
              const sx = centerX - (wA + wVs + wB) / 2;
              ctx.textAlign = 'left';
              ctx.fillStyle = theme.primary;
              ctx.font = uiFont(sz, 600);
              ctx.fillText(layout.pA.toUpperCase(), sx, midY);

              ctx.fillStyle = theme.secondary;
              ctx.font = uiFont(sz, 400);
              ctx.fillText('  vs  ', sx + wA, midY);

              ctx.fillStyle = theme.primary;
              ctx.font = uiFont(sz, 600);
              ctx.fillText(layout.pB.toUpperCase(), sx + wA + wVs, midY);
            } else {
              ctx.fillStyle = theme.primary;
              ctx.font = uiFont(sz, 600);
              ctx.textAlign = 'center';
              ctx.fillText(fitted.text, centerX, midY);
            }
          } else {
            ctx.fillStyle = theme.primary;
            drawFittedText(
              ctx,
              (layout.pA || layout.pB).toUpperCase(),
              centerX,
              midY,
              innerW,
              28,
              14,
              (s) => uiFont(s, 600),
              'center'
            );
          }
        },
        shadowOpts
      );
      y += 40;
      if (layout.hasHero || layout.hasGames) y += 10;
    }

    // 3. Huge Minimalist Score Block: DENT  2 — 1  ENG (wide architectural em-dash)
    if (layout.hasHero) {
      const heroH = layout.hasSetScore ? 148 : 72;
      const midY = y + heroH / 2;

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          if (layout.hasSetScore) {
            const scoreA = String(match.teamA.setsWon);
            const scoreB = String(match.teamB.setsWon);

            ctx.font = displayFont(156, 800);
            const wA = ctx.measureText(scoreA).width;
            const wB = ctx.measureText(scoreB).width;
            const dashW = 92;
            const dashGap = 28;
            const scoreSpan = wA + dashGap * 2 + dashW + wB;

            const startX = centerX - scoreSpan / 2;
            const ax = startX + wA / 2;
            const dashX = startX + wA + dashGap;
            const bx = startX + wA + dashGap * 2 + dashW + wB / 2;

            ctx.textAlign = 'center';
            ctx.fillStyle = theme.primary;
            ctx.fillText(scoreA, ax, midY + 6);

            // Architectural wide em-dash bar
            ctx.fillStyle = style.themeMode === 'auto' ? theme.accent : theme.primary;
            ctx.fillRect(dashX, midY - 4, dashW, 10);

            ctx.fillStyle = theme.primary;
            ctx.fillText(scoreB, bx, midY + 6);

            if (layout.hasTeamAbbr || logoA || logoB) {
              const offset = scoreSpan / 2 + 42;
              const logoR = 26;
              const logoGap = 14;

              if (layout.hasTeamAbbr && match.teamA.abbr) {
                const maxTeamW = Math.max(
                  85,
                  centerX - offset - padX - (logoA ? logoR * 2 + logoGap : 0)
                );
                ctx.fillStyle = theme.primary;
                const fittedA = drawFittedText(
                  ctx,
                  match.teamA.abbr.toUpperCase(),
                  centerX - offset,
                  midY + 6,
                  maxTeamW,
                  56,
                  24,
                  (s) => uiFont(s, 700),
                  'right'
                );
                if (logoA) {
                  drawOrgLogoCircle(
                    ctx,
                    logoA,
                    match.teamA.abbr,
                    centerX - offset - fittedA.width - logoGap - logoR,
                    midY + 4,
                    logoR,
                    { borderColor: ruleColor, borderWidth: 1.5 }
                  );
                }
              } else if (logoA) {
                drawOrgLogoCircle(
                  ctx,
                  logoA,
                  match.teamA.abbr,
                  centerX - offset - logoR,
                  midY + 4,
                  logoR + 3,
                  { borderColor: ruleColor, borderWidth: 1.5 }
                );
              }

              if (layout.hasTeamAbbr && match.teamB.abbr) {
                const maxTeamW = Math.max(
                  85,
                  centerX - offset - padX - (logoB ? logoR * 2 + logoGap : 0)
                );
                ctx.fillStyle = theme.primary;
                const fittedB = drawFittedText(
                  ctx,
                  match.teamB.abbr.toUpperCase(),
                  centerX + offset,
                  midY + 6,
                  maxTeamW,
                  56,
                  24,
                  (s) => uiFont(s, 700),
                  'left'
                );
                if (logoB) {
                  drawOrgLogoCircle(
                    ctx,
                    logoB,
                    match.teamB.abbr,
                    centerX + offset + fittedB.width + logoGap + logoR,
                    midY + 4,
                    logoR,
                    { borderColor: ruleColor, borderWidth: 1.5 }
                  );
                }
              } else if (logoB) {
                drawOrgLogoCircle(
                  ctx,
                  logoB,
                  match.teamB.abbr,
                  centerX + offset + logoR,
                  midY + 4,
                  logoR + 3,
                  { borderColor: ruleColor, borderWidth: 1.5 }
                );
              }
            }
          } else if (layout.hasTeamAbbr) {
            const logoR = 23;
            const logoGap = 14;
            const maxTeamW = centerX - padX - 58 - (logoA || logoB ? logoR * 2 + logoGap : 0);
            ctx.fillStyle = theme.primary;
            ctx.fillRect(centerX - 28, midY - 3, 56, 6);

            const fittedA = drawFittedText(
              ctx,
              match.teamA.abbr.toUpperCase(),
              centerX - 44,
              midY,
              maxTeamW,
              56,
              26,
              (s) => uiFont(s, 700),
              'right'
            );
            if (logoA) {
              drawOrgLogoCircle(
                ctx,
                logoA,
                match.teamA.abbr,
                centerX - 44 - fittedA.width - logoGap - logoR,
                midY,
                logoR,
                { borderColor: ruleColor, borderWidth: 1.5 }
              );
            }
            const fittedB = drawFittedText(
              ctx,
              match.teamB.abbr.toUpperCase(),
              centerX + 44,
              midY,
              maxTeamW,
              56,
              26,
              (s) => uiFont(s, 700),
              'left'
            );
            if (logoB) {
              drawOrgLogoCircle(
                ctx,
                logoB,
                match.teamB.abbr,
                centerX + 44 + fittedB.width + logoGap + logoR,
                midY,
                logoR,
                { borderColor: ruleColor, borderWidth: 1.5 }
              );
            }
          }
        },
        shadowOpts
      );

      y += heroH;
      if (layout.hasGames) y += 12;
    }

    // 4. Slash-separated Game Scores: 21-19 / 17-21 / 21-16
    if (layout.hasGames) {
      const slashText = match.gameScores.map((g) => `${g.a}-${g.b}`).join(' / ');
      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = theme.primary;
          drawFittedText(
            ctx,
            slashText,
            centerX,
            y + 22,
            innerW,
            34,
            18,
            (s) => uiFont(s, 500),
            'center'
          );
        },
        shadowOpts
      );
      y += 44;
    }

    // 5. Bottom Rule + Minimalist Footer (MAX SMASH 310 KM/H + mini speedometer + minimalist medal)
    if (layout.hasFooter || layout.hasExtraRow) {
      if (layout.hasHeader || layout.hasPlayers || layout.hasHero || layout.hasGames) {
        y += 20;
        drawHairline(ctx, padX, y, width - padX, y, ruleColor, 1.8);
        y += 22;
      }

      if (layout.hasFooter) {
        const rowH = layout.hasMedal ? 56 : 42;
        const midY = y + rowH / 2;

        // Measure total width of smash block + speedometer + medal
        let smashTotalW = 0;
        let lblW = 0;
        let numW = 0;
        let unitW = 0;
        let speedNum = '';
        let speedUnit = '';

        if (layout.maxSmash) {
          const parts = layout.maxSmash.split(' ');
          speedNum = parts[0] || layout.maxSmash;
          speedUnit = parts.slice(1).join(' ');

          ctx.font = uiFont(26, 400);
          lblW = ctx.measureText('MAX SMASH').width;
          ctx.font = uiFont(38, 700);
          numW = ctx.measureText(speedNum).width;
          ctx.font = uiFont(26, 700);
          unitW = speedUnit ? ctx.measureText(speedUnit).width + 8 : 0;
          // label + gap + num + unit + gap + speedometer(42)
          smashTotalW = lblW + 22 + numW + unitW + 18 + 42;
        }

        const medalGap = layout.maxSmash && layout.hasMedal ? 34 : 0;
        const medalW = layout.hasMedal ? 42 : 0;
        const totalRowW = smashTotalW + medalGap + medalW;
        let curX = centerX - totalRowW / 2;

        withDropShadow(
          ctx,
          style.dropShadow,
          () => {
            if (layout.maxSmash) {
              ctx.textAlign = 'left';

              ctx.fillStyle = theme.secondary;
              ctx.font = uiFont(26, 400);
              ctx.fillText('MAX SMASH', curX, midY + 2);
              curX += lblW + 22;

              ctx.fillStyle = theme.primary;
              ctx.font = uiFont(38, 700);
              ctx.fillText(speedNum, curX, midY);
              curX += numW;

              if (speedUnit) {
                curX += 8;
                ctx.fillStyle = theme.primary;
                ctx.font = uiFont(26, 700);
                ctx.fillText(speedUnit, curX, midY + 3);
                curX += unitW - 8;
              }

              curX += 18;
              drawSpeedometerMiniIcon(
                ctx,
                curX + 20,
                midY + 2,
                19,
                theme.primary,
                theme.hairline
              );
              curX += 42;
            }

            if (layout.hasMedal) {
              curX += medalGap;
              drawMedalBadge(ctx, curX + 20, midY + 6, 19, match.medal, {
                minimal: true,
                minimalColor: theme.primary,
                showRibbon: true,
              });
            }
          },
          shadowOpts
        );

        y += rowH;
      }

      if (layout.hasExtraRow) {
        if (layout.hasFooter) y += 10;
        const statsLine = layout.extraStats.join('   /   ').toUpperCase();
        withDropShadow(
          ctx,
          style.dropShadow,
          () => {
            ctx.fillStyle = theme.muted;
            drawFittedText(
              ctx,
              statsLine,
              centerX,
              y + 14,
              innerW,
              19,
              13,
              (s) => uiFont(s, 500),
              'center'
            );
          },
          shadowOpts
        );
      }
    }

    ctx.restore();
    return { width, height: layout.totalHeight };
  },
};
