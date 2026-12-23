import type { OverlayState } from '../types';
import {
  LOGICAL_WIDTH,
  displayFont,
  drawFittedText,
  drawHairline,
  drawMedalBadge,
  drawOrgLogoCircle,
  drawShuttlecockIcon,
  fitText,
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
  type DrawContextOptions,
  type TemplateDefinition,
} from './helpers';

interface LayoutMetrics {
  title: string | null;
  meta: string | null;
  hasHeader: boolean;
  hasHero: boolean;
  hasSetScore: boolean;
  hasTeamAbbr: boolean;
  hasGames: boolean;
  hasPlayers: boolean;
  pA: string;
  pB: string;
  hasMedal: boolean;
  maxSmash: string | null;
  extraStats: string[];
  hasFooterRow1: boolean;
  hasFooterRow2: boolean;
  hasFooter: boolean;
  totalHeight: number;
}

function computeLayout(state: OverlayState): LayoutMetrics {
  const { match, visibility } = state;
  const title = getEffectiveTournamentTitle(match, visibility);
  const meta = getMatchMetaText(match, visibility, ' • ');
  const hasHeader = Boolean(title || meta);

  const hasSetScore = visibility.showSetScore;
  const hasTeamAbbr = visibility.showTeamAbbr && Boolean(match.teamA.abbr || match.teamB.abbr);
  const hasHero = hasSetScore || hasTeamAbbr;

  const hasGames = visibility.showGameScores && match.gameScores.length > 0;

  const pA = formatPlayerNames(match.teamA.players, 'slash');
  const pB = formatPlayerNames(match.teamB.players, 'slash');
  const hasPlayers = visibility.showPlayerNames && Boolean(pA || pB);

  const hasMedal = hasActiveMedal(match, visibility);
  const maxSmash = getMaxSmashText(match, visibility);
  const extraStats = getExtraStatsItems(match, visibility);
  const hasFooterRow1 = hasMedal || Boolean(maxSmash);
  const hasFooterRow2 = extraStats.length > 0;
  const hasFooter = hasFooterRow1 || hasFooterRow2;

  let h = 24; // top pad

  if (hasHeader) {
    h += 38;
    if (hasHero || hasGames || hasPlayers || hasFooter) {
      h += 14 + 22; // gap + hairline + gap
    }
  }

  if (hasHero) {
    h += hasSetScore ? 156 : 74;
    if (hasGames || hasPlayers) h += 12;
  }

  if (hasGames) {
    h += 44;
    if (hasPlayers) h += 12;
  }

  if (hasPlayers) {
    h += 42;
  }

  if (hasFooter) {
    if (hasHeader || hasHero || hasGames || hasPlayers) {
      h += 18 + 22; // gap + hairline + gap
    }
    if (hasFooterRow1) {
      h += 64;
    }
    if (hasFooterRow2) {
      if (hasFooterRow1) h += 12;
      h += 30;
    }
  }

  h += 24; // bottom pad
  if (h < 80) h = 80;

  return {
    title,
    meta,
    hasHeader,
    hasHero,
    hasSetScore,
    hasTeamAbbr,
    hasGames,
    hasPlayers,
    pA,
    pB,
    hasMedal,
    maxSmash,
    extraStats,
    hasFooterRow1,
    hasFooterRow2,
    hasFooter,
    totalHeight: Math.round(h),
  };
}

export const stravaMinimalTemplate: TemplateDefinition = {
  id: 'strava-minimal',
  name: 'Strava Pure Minimal',
  thaiName: 'มินิมอลลอยตัว',
  description: 'Pure floating typography with hairline dividers and zero box clutter',
  bestFor: 'Dark action shots, 9:16, 4:5, 1:1',
  logicalWidth: LOGICAL_WIDTH,
  logicalHeight: 440,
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
    const winner = getWinningSide(match);
    const logoA = visibility.showOrgLogo
      ? getLogoImage(opts, match.teamA.logoUrl, match.teamA.abbr)
      : null;
    const logoB = visibility.showOrgLogo
      ? getLogoImage(opts, match.teamB.logoUrl, match.teamB.abbr)
      : null;

    const width = LOGICAL_WIDTH;
    const padX = 56;
    const innerW = width - padX * 2;
    const centerX = width / 2;

    const shadowOpts = {
      color: theme.shadowColor,
      blur: 18,
      offsetX: 0,
      offsetY: 3,
    };

    let y = 24;

    ctx.save();
    ctx.textBaseline = 'middle';

    // 1. Top Row: Tournament Title (left) • DAY X • MATCH #XX (right)
    if (layout.hasHeader) {
      const headerMidY = y + 19;
      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = theme.primary;
          if (layout.title && layout.meta) {
            drawFittedText(
              ctx,
              layout.title.toUpperCase(),
              padX,
              headerMidY,
              innerW * 0.62,
              25,
              15,
              (s) => uiFont(s, 500),
              'left'
            );
            ctx.fillStyle = theme.secondary;
            drawFittedText(
              ctx,
              layout.meta.toUpperCase(),
              width - padX,
              headerMidY,
              innerW * 0.36,
              25,
              15,
              (s) => uiFont(s, 500),
              'right'
            );
          } else if (layout.title) {
            drawFittedText(
              ctx,
              layout.title.toUpperCase(),
              centerX,
              headerMidY,
              innerW,
              25,
              15,
              (s) => uiFont(s, 500),
              'center'
            );
          } else if (layout.meta) {
            ctx.fillStyle = theme.secondary;
            drawFittedText(
              ctx,
              layout.meta.toUpperCase(),
              centerX,
              headerMidY,
              innerW,
              25,
              15,
              (s) => uiFont(s, 500),
              'center'
            );
          }
        },
        shadowOpts
      );

      y += 38;

      if (layout.hasHero || layout.hasGames || layout.hasPlayers || layout.hasFooter) {
        y += 14;
        drawHairline(ctx, padX, y, width - padX, y, theme.hairline, 1.2);
        y += 22;
      }
    }

    // 2. Hero Center Row: DENT  2 - 1  ENG (massive ~164px condensed score)
    if (layout.hasHero) {
      const heroH = layout.hasSetScore ? 156 : 74;
      const heroMidY = y + heroH / 2;

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          if (layout.hasSetScore) {
            const scoreA = String(match.teamA.setsWon);
            const scoreB = String(match.teamB.setsWon);

            ctx.font = displayFont(164, 800);
            const wA = ctx.measureText(scoreA).width;
            const wB = ctx.measureText(scoreB).width;
            const dashW = 46;
            const dashGap = 42;
            const totalScoreW = wA + dashGap * 2 + dashW + wB;

            const scoreStartX = centerX - totalScoreW / 2;
            const scoreAX = scoreStartX + wA / 2;
            const dashCenterX = scoreStartX + wA + dashGap + dashW / 2;
            const scoreBX = scoreStartX + wA + dashGap * 2 + dashW + wB / 2;

            const useAccentWinner = style.themeMode === 'auto';

            ctx.textAlign = 'center';
            ctx.fillStyle =
              useAccentWinner && winner === 'A' ? theme.accent : theme.primary;
            ctx.fillText(scoreA, scoreAX, heroMidY + 6);

            // Bold clean horizontal dash bar
            ctx.fillStyle = useAccentWinner ? theme.accent : theme.primary;
            ctx.fillRect(dashCenterX - dashW / 2, heroMidY - 5, dashW, 13);

            ctx.fillStyle =
              useAccentWinner && winner === 'B' ? theme.accent : theme.primary;
            ctx.fillText(scoreB, scoreBX, heroMidY + 6);

            // Flanking Team Abbreviations + optional Organization Logos
            if (layout.hasTeamAbbr || logoA || logoB) {
              const teamOffset = totalScoreW / 2 + 52;
              const logoR = 28;
              const logoGap = 16;

              // Team A (left of score)
              if (layout.hasTeamAbbr && match.teamA.abbr) {
                const maxTeamW = Math.max(
                  90,
                  centerX - teamOffset - padX - (logoA ? logoR * 2 + logoGap : 0)
                );
                ctx.fillStyle = theme.primary;
                const fittedA = drawFittedText(
                  ctx,
                  match.teamA.abbr.toUpperCase(),
                  centerX - teamOffset,
                  heroMidY + 4,
                  maxTeamW,
                  76,
                  30,
                  (s) => displayFont(s, 700),
                  'right'
                );
                if (logoA) {
                  const logoCx = centerX - teamOffset - fittedA.width - logoGap - logoR;
                  drawOrgLogoCircle(ctx, logoA, match.teamA.abbr, logoCx, heroMidY + 2, logoR, {
                    borderColor: theme.hairline,
                    borderWidth: 2,
                  });
                }
              } else if (logoA) {
                drawOrgLogoCircle(
                  ctx,
                  logoA,
                  match.teamA.abbr,
                  centerX - teamOffset - logoR,
                  heroMidY + 2,
                  logoR + 4,
                  { borderColor: theme.hairline, borderWidth: 2 }
                );
              }

              // Team B (right of score)
              if (layout.hasTeamAbbr && match.teamB.abbr) {
                const maxTeamW = Math.max(
                  90,
                  centerX - teamOffset - padX - (logoB ? logoR * 2 + logoGap : 0)
                );
                ctx.fillStyle = theme.primary;
                const fittedB = drawFittedText(
                  ctx,
                  match.teamB.abbr.toUpperCase(),
                  centerX + teamOffset,
                  heroMidY + 4,
                  maxTeamW,
                  76,
                  30,
                  (s) => displayFont(s, 700),
                  'left'
                );
                if (logoB) {
                  const logoCx = centerX + teamOffset + fittedB.width + logoGap + logoR;
                  drawOrgLogoCircle(ctx, logoB, match.teamB.abbr, logoCx, heroMidY + 2, logoR, {
                    borderColor: theme.hairline,
                    borderWidth: 2,
                  });
                }
              } else if (logoB) {
                drawOrgLogoCircle(
                  ctx,
                  logoB,
                  match.teamB.abbr,
                  centerX + teamOffset + logoR,
                  heroMidY + 2,
                  logoR + 4,
                  { borderColor: theme.hairline, borderWidth: 2 }
                );
              }
            }
          } else if (layout.hasTeamAbbr) {
            const logoR = 24;
            const logoGap = 14;
            const maxTeamW = centerX - padX - 48 - (logoA || logoB ? logoR * 2 + logoGap : 0);
            ctx.fillStyle = theme.muted;
            ctx.font = uiFont(30, 500);
            ctx.textAlign = 'center';
            ctx.fillText('vs', centerX, heroMidY);

            ctx.fillStyle = theme.primary;
            const fittedA = drawFittedText(
              ctx,
              match.teamA.abbr.toUpperCase(),
              centerX - 42,
              heroMidY,
              maxTeamW,
              68,
              28,
              (s) => displayFont(s, 700),
              'right'
            );
            if (logoA) {
              drawOrgLogoCircle(
                ctx,
                logoA,
                match.teamA.abbr,
                centerX - 42 - fittedA.width - logoGap - logoR,
                heroMidY,
                logoR,
                { borderColor: theme.hairline, borderWidth: 1.5 }
              );
            }
            const fittedB = drawFittedText(
              ctx,
              match.teamB.abbr.toUpperCase(),
              centerX + 42,
              heroMidY,
              maxTeamW,
              68,
              28,
              (s) => displayFont(s, 700),
              'left'
            );
            if (logoB) {
              drawOrgLogoCircle(
                ctx,
                logoB,
                match.teamB.abbr,
                centerX + 42 + fittedB.width + logoGap + logoR,
                heroMidY,
                logoR,
                { borderColor: theme.hairline, borderWidth: 1.5 }
              );
            }
          }
        },
        shadowOpts
      );

      y += heroH;
      if (layout.hasGames || layout.hasPlayers) y += 12;
    }

    // 3. Sub-score Row: 21-18   19-21   21-15
    if (layout.hasGames) {
      const midY = y + 22;
      const joined = match.gameScores.map((g) => `${g.a}-${g.b}`).join('     ');

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = theme.muted;
          drawFittedText(
            ctx,
            joined,
            centerX,
            midY,
            innerW,
            34,
            20,
            (s) => uiFont(s, 500),
            'center'
          );
        },
        shadowOpts
      );

      y += 44;
      if (layout.hasPlayers) y += 12;
    }

    // 4. Player Row: P. BOONPIM (bold) vs (muted) K. WONG (bold)
    if (layout.hasPlayers) {
      const midY = y + 21;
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
              32,
              15,
              (s) => uiFont(s, 700)
            );
            const size = fitted.size;

            ctx.font = uiFont(size, 700);
            const wA = ctx.measureText(layout.pA.toUpperCase()).width;
            const wB = ctx.measureText(layout.pB.toUpperCase()).width;
            ctx.font = uiFont(Math.round(size * 0.85), 400);
            const wVs = ctx.measureText('  vs  ').width;

            if (wA + wVs + wB <= innerW + 8) {
              const startX = centerX - (wA + wVs + wB) / 2;
              ctx.textAlign = 'left';

              ctx.fillStyle = theme.primary;
              ctx.font = uiFont(size, 700);
              ctx.fillText(layout.pA.toUpperCase(), startX, midY);

              ctx.fillStyle = theme.muted;
              ctx.font = uiFont(Math.round(size * 0.85), 400);
              ctx.fillText('  vs  ', startX + wA, midY);

              ctx.fillStyle = theme.primary;
              ctx.font = uiFont(size, 700);
              ctx.fillText(layout.pB.toUpperCase(), startX + wA + wVs, midY);
            } else {
              ctx.fillStyle = theme.primary;
              ctx.font = uiFont(size, 700);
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
              32,
              15,
              (s) => uiFont(s, 700),
              'center'
            );
          }
        },
        shadowOpts
      );
      y += 42;
    }

    // 5. Bottom Footer: Medal | Shuttlecock + Stacked MAX SMASH / 328 KM/H
    if (layout.hasFooter) {
      if (layout.hasHeader || layout.hasHero || layout.hasGames || layout.hasPlayers) {
        y += 18;
        drawHairline(ctx, padX, y, width - padX, y, theme.hairline, 1.2);
        y += 22;
      }

      if (layout.hasFooterRow1) {
        const rowH = 64;
        const midY = y + rowH / 2;

        const medalW = layout.hasMedal ? 52 : 0;
        const sepW = layout.hasMedal && layout.maxSmash ? 44 : 0;

        let smashW = 0;
        if (layout.maxSmash) {
          ctx.font = uiFont(20, 400);
          const lblW = ctx.measureText('MAX SMASH').width;
          ctx.font = uiFont(28, 700);
          const valW = ctx.measureText(layout.maxSmash).width;
          smashW = 46 + 14 + Math.max(lblW, valW);
        }

        const totalW = medalW + sepW + smashW;
        let curX = centerX - totalW / 2;

        if (layout.hasMedal) {
          drawMedalBadge(ctx, curX + 26, midY + 8, 22, match.medal, {
            showRibbon: true,
          });
          curX += medalW;
        }

        if (layout.hasMedal && layout.maxSmash) {
          drawHairline(
            ctx,
            curX + sepW / 2,
            midY - 24,
            curX + sepW / 2,
            midY + 24,
            theme.hairline,
            1.4
          );
          curX += sepW;
        }

        if (layout.maxSmash) {
          withDropShadow(
            ctx,
            style.dropShadow,
            () => {
              drawShuttlecockIcon(
                ctx,
                curX + 22,
                midY + 2,
                40,
                theme.primary,
                theme.accent
              );
              const textX = curX + 58;
              ctx.textAlign = 'left';

              // Stacked 2-line Strava telemetry
              ctx.fillStyle = theme.muted;
              ctx.font = uiFont(20, 400);
              ctx.fillText('MAX SMASH', textX, midY - 13);

              ctx.fillStyle =
                style.themeMode === 'auto' ? theme.accent : theme.primary;
              ctx.font = uiFont(28, 700);
              ctx.fillText(layout.maxSmash!, textX, midY + 15);
            },
            shadowOpts
          );
        }

        y += rowH;
      }

      if (layout.hasFooterRow2) {
        if (layout.hasFooterRow1) y += 12;
        const midY = y + 15;
        const statsLine = layout.extraStats.join('  •  ');
        withDropShadow(
          ctx,
          style.dropShadow,
          () => {
            ctx.fillStyle = theme.muted;
            drawFittedText(
              ctx,
              statsLine.toUpperCase(),
              centerX,
              midY,
              innerW,
              20,
              14,
              (s) => uiFont(s, 500),
              'center'
            );
          },
          shadowOpts
        );
        y += 30;
      }
    }

    ctx.restore();
    return { width, height: layout.totalHeight };
  },
};
