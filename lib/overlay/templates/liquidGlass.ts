import type { OverlayState } from '../types';
import {
  LOGICAL_WIDTH,
  displayFont,
  drawFittedText,
  drawFrostedRect,
  drawLightningIcon,
  drawMedalBadge,
  drawOrgLogoCircle,
  drawPill,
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
  hexToRgba,
  resolveThemeColors,
  uiFont,
  withDropShadow,
  type DrawContextOptions,
  type TemplateDefinition,
} from './helpers';

interface GlassLayout {
  title: string | null;
  meta: string | null;
  hasHeaderPill: boolean;
  isTwoLinePill: boolean;
  hasSetScore: boolean;
  hasTeamAbbr: boolean;
  hasHero: boolean;
  pA: string;
  pB: string;
  hasPlayers: boolean;
  hasGames: boolean;
  hasMedal: boolean;
  maxSmash: string | null;
  extraStats: string[];
  hasBottomLine: boolean;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  totalHeight: number;
}

function computeLayout(state: OverlayState): GlassLayout {
  const { match, visibility } = state;
  const title = getEffectiveTournamentTitle(match, visibility);
  const meta = getMatchMetaText(match, visibility, ' • ');
  const hasHeaderPill = Boolean(title || meta);
  const isTwoLinePill = Boolean(title && meta);

  const hasSetScore = visibility.showSetScore;
  const hasTeamAbbr = visibility.showTeamAbbr && Boolean(match.teamA.abbr || match.teamB.abbr);
  const hasHero = hasSetScore || hasTeamAbbr;

  const pA = formatPlayerNames(match.teamA.players, 'slash');
  const pB = formatPlayerNames(match.teamB.players, 'slash');
  const hasPlayers = visibility.showPlayerNames && Boolean(pA || pB);

  const hasGames = visibility.showGameScores && match.gameScores.length > 0;
  const hasMedal = hasActiveMedal(match, visibility);
  const maxSmash = getMaxSmashText(match, visibility);
  const extraStats = getExtraStatsItems(match, visibility);
  const hasBottomLine = Boolean(maxSmash) || extraStats.length > 0;

  const topInset = 18;
  const bottomInset = 18;
  const sideInset = 36;

  let innerH = 34; // top card padding

  if (hasHeaderPill) {
    innerH += isTwoLinePill ? 76 : 50;
    if (hasHero || hasPlayers || hasGames || hasBottomLine) innerH += 26;
  } else if (hasMedal) {
    // Give clean top breathing room for top-right medal when pill is hidden
    innerH += 28;
  }

  if (hasHero) {
    innerH += hasSetScore ? 136 : 68;
    if (hasPlayers || hasGames) innerH += 14;
  }

  if (hasPlayers) {
    innerH += 42;
    if (hasGames) innerH += 20;
  }

  if (hasGames) {
    innerH += 54;
  }

  if (hasBottomLine) {
    if (hasHeaderPill || hasHero || hasPlayers || hasGames) {
      innerH += 28;
    }
    if (maxSmash) innerH += 36;
    if (extraStats.length > 0) {
      if (maxSmash) innerH += 10;
      innerH += 26;
    }
  }

  innerH += 34; // bottom card padding
  if (innerH < 110) innerH = 110;

  const cardX = sideInset;
  const cardY = topInset;
  const cardW = LOGICAL_WIDTH - sideInset * 2;
  const cardH = Math.round(innerH);
  const totalHeight = topInset + cardH + bottomInset;

  return {
    title,
    meta,
    hasHeaderPill,
    isTwoLinePill,
    hasSetScore,
    hasTeamAbbr,
    hasHero,
    pA,
    pB,
    hasPlayers,
    hasGames,
    hasMedal,
    maxSmash,
    extraStats,
    hasBottomLine,
    cardX,
    cardY,
    cardW,
    cardH,
    totalHeight,
  };
}

export const liquidGlassTemplate: TemplateDefinition = {
  id: 'liquid-glass',
  name: 'Liquid Glass Card',
  thaiName: 'การ์ดกระจก iOS',
  description: 'iOS Glassmorphism frosted card with pill badges and overlapping corner medal',
  bestFor: 'Any photo, busy court backgrounds & crowds',
  logicalWidth: LOGICAL_WIDTH,
  logicalHeight: 490,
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
    const { cardX, cardY, cardW, cardH } = layout;
    const cardCenterX = cardX + cardW / 2;
    const padX = 42;
    const innerW = cardW - padX * 2;

    ctx.save();
    ctx.textBaseline = 'middle';

    // 1. iOS Liquid Glass Frosted Card Surface (rounded-3xl = 40px logical)
    withDropShadow(
      ctx,
      style.dropShadow,
      () => {
        drawFrostedRect(ctx, cardX, cardY, cardW, cardH, {
          radius: 40,
          fillColor: theme.glassFill,
          transparentFillColor: theme.glassFillTransparent,
          borderColor: theme.glassBorder,
          borderWidth: 1.8,
          highlightColor: theme.glassHighlight,
          blurPx: 20,
          drawOpts: opts,
          templateLogicalSize: { width, height: layout.totalHeight },
        });
      },
      { color: 'rgba(0, 0, 0, 0.32)', blur: 28, offsetY: 12 }
    );

    let y = cardY + 34;

    // 2. Top-Left Translucent Glass Pill (Shuttlecock + stacked Title & Meta)
    if (layout.hasHeaderPill) {
      const pillH = layout.isTwoLinePill ? 76 : 50;
      const rightClearance = layout.hasMedal ? 124 : 0;
      const maxPillW = innerW - rightClearance;

      ctx.font = uiFont(23, 600);
      const wTitle = layout.title ? ctx.measureText(layout.title.toUpperCase()).width : 0;
      ctx.font = uiFont(19, 400);
      const wMeta = layout.meta ? ctx.measureText(layout.meta.toUpperCase()).width : 0;

      const textColW = Math.max(wTitle, wMeta);
      const pillW = Math.min(maxPillW, Math.max(200, textColW + 96));
      const pillX = cardX + padX;

      drawPill(ctx, pillX, y, pillW, pillH, {
        fill: theme.pillBg,
        stroke: theme.pillBorder,
        lineWidth: 1.2,
        radius: 20,
      });

      drawShuttlecockIcon(
        ctx,
        pillX + 36,
        y + pillH / 2,
        layout.isTwoLinePill ? 36 : 24,
        theme.primary,
        theme.accent
      );

      const textX = pillX + 68;
      const maxTextW = pillW - 86;

      if (layout.isTwoLinePill && layout.title && layout.meta) {
        ctx.fillStyle = theme.primary;
        drawFittedText(
          ctx,
          layout.title.toUpperCase(),
          textX,
          y + pillH * 0.35,
          maxTextW,
          23,
          14,
          (s) => uiFont(s, 600),
          'left'
        );
        ctx.fillStyle = theme.secondary;
        drawFittedText(
          ctx,
          layout.meta.toUpperCase(),
          textX,
          y + pillH * 0.70,
          maxTextW,
          19,
          13,
          (s) => uiFont(s, 400),
          'left'
        );
      } else {
        const single = (layout.title || layout.meta || '').toUpperCase();
        ctx.fillStyle = theme.primary;
        drawFittedText(
          ctx,
          single,
          textX,
          y + pillH / 2 + 1,
          maxTextW,
          21,
          14,
          (s) => uiFont(s, 600),
          'left'
        );
      }

      y += pillH;
      if (layout.hasHero || layout.hasPlayers || layout.hasGames || layout.hasBottomLine) {
        y += 26;
      }
    } else if (layout.hasMedal) {
      y += 28;
    }

    // 3. Center Score & Teams: DENT  2 - 1  ENG
    if (layout.hasHero) {
      const heroH = layout.hasSetScore ? 136 : 68;
      const midY = y + heroH / 2;

      if (layout.hasSetScore) {
        const scoreA = String(match.teamA.setsWon);
        const scoreB = String(match.teamB.setsWon);

        ctx.font = displayFont(148, 800);
        const wA = ctx.measureText(scoreA).width;
        const wB = ctx.measureText(scoreB).width;
        const dashW = 40;
        const dashGap = 34;
        const span = wA + dashGap * 2 + dashW + wB;

        const startX = cardCenterX - span / 2;
        const ax = startX + wA / 2;
        const dashX = startX + wA + dashGap;
        const bx = startX + wA + dashGap * 2 + dashW + wB / 2;

        const useAccentWinner = style.themeMode === 'auto';

        ctx.textAlign = 'center';
        ctx.fillStyle =
          useAccentWinner && winner === 'A' ? theme.accent : theme.primary;
        ctx.fillText(scoreA, ax, midY + 6);

        ctx.fillStyle = useAccentWinner ? theme.accent : theme.primary;
        ctx.fillRect(dashX, midY - 4, dashW, 11);

        ctx.fillStyle =
          useAccentWinner && winner === 'B' ? theme.accent : theme.primary;
        ctx.fillText(scoreB, bx, midY + 6);

        if (layout.hasTeamAbbr || logoA || logoB) {
          const offset = span / 2 + 44;
          const logoR = 25;
          const logoGap = 14;

          if (layout.hasTeamAbbr && match.teamA.abbr) {
            const maxTeamW = Math.max(
              80,
              cardCenterX - offset - (cardX + padX) - (logoA ? logoR * 2 + logoGap : 0)
            );
            ctx.fillStyle = theme.primary;
            const fittedA = drawFittedText(
              ctx,
              match.teamA.abbr.toUpperCase(),
              cardCenterX - offset,
              midY + 4,
              maxTeamW,
              46,
              20,
              (s) => uiFont(s, 600),
              'right'
            );
            if (logoA) {
              drawOrgLogoCircle(
                ctx,
                logoA,
                match.teamA.abbr,
                cardCenterX - offset - fittedA.width - logoGap - logoR,
                midY + 2,
                logoR,
                { borderColor: theme.glassBorder, borderWidth: 1.8 }
              );
            }
          } else if (logoA) {
            drawOrgLogoCircle(
              ctx,
              logoA,
              match.teamA.abbr,
              cardCenterX - offset - logoR,
              midY + 2,
              logoR + 3,
              { borderColor: theme.glassBorder, borderWidth: 1.8 }
            );
          }

          if (layout.hasTeamAbbr && match.teamB.abbr) {
            const maxTeamW = Math.max(
              80,
              cardCenterX - offset - (cardX + padX) - (logoB ? logoR * 2 + logoGap : 0)
            );
            ctx.fillStyle = theme.primary;
            const fittedB = drawFittedText(
              ctx,
              match.teamB.abbr.toUpperCase(),
              cardCenterX + offset,
              midY + 4,
              maxTeamW,
              46,
              20,
              (s) => uiFont(s, 600),
              'left'
            );
            if (logoB) {
              drawOrgLogoCircle(
                ctx,
                logoB,
                match.teamB.abbr,
                cardCenterX + offset + fittedB.width + logoGap + logoR,
                midY + 2,
                logoR,
                { borderColor: theme.glassBorder, borderWidth: 1.8 }
              );
            }
          } else if (logoB) {
            drawOrgLogoCircle(
              ctx,
              logoB,
              match.teamB.abbr,
              cardCenterX + offset + logoR,
              midY + 2,
              logoR + 3,
              { borderColor: theme.glassBorder, borderWidth: 1.8 }
            );
          }
        }
      } else if (layout.hasTeamAbbr) {
        const logoR = 22;
        const logoGap = 12;
        const maxTeamW =
          cardCenterX - (cardX + padX) - 44 - (logoA || logoB ? logoR * 2 + logoGap : 0);
        ctx.fillStyle = theme.muted;
        ctx.font = uiFont(28, 400);
        ctx.textAlign = 'center';
        ctx.fillText('vs', cardCenterX, midY);

        ctx.fillStyle = theme.primary;
        const fittedA = drawFittedText(
          ctx,
          match.teamA.abbr.toUpperCase(),
          cardCenterX - 36,
          midY,
          maxTeamW,
          48,
          24,
          (s) => uiFont(s, 700),
          'right'
        );
        if (logoA) {
          drawOrgLogoCircle(
            ctx,
            logoA,
            match.teamA.abbr,
            cardCenterX - 36 - fittedA.width - logoGap - logoR,
            midY,
            logoR,
            { borderColor: theme.glassBorder, borderWidth: 1.6 }
          );
        }
        const fittedB = drawFittedText(
          ctx,
          match.teamB.abbr.toUpperCase(),
          cardCenterX + 36,
          midY,
          maxTeamW,
          48,
          24,
          (s) => uiFont(s, 700),
          'left'
        );
        if (logoB) {
          drawOrgLogoCircle(
            ctx,
            logoB,
            match.teamB.abbr,
            cardCenterX + 36 + fittedB.width + logoGap + logoR,
            midY,
            logoR,
            { borderColor: theme.glassBorder, borderWidth: 1.6 }
          );
        }
      }

      y += heroH;
      if (layout.hasPlayers || layout.hasGames) y += 14;
    }

    // 4. Player Names: P. BOONPIM (bold) vs (muted) K. WONG (bold)
    if (layout.hasPlayers) {
      const midY = y + 21;
      if (layout.pA && layout.pB) {
        const fullText = `${layout.pA.toUpperCase()}  vs  ${layout.pB.toUpperCase()}`;
        const fitted = fitText(ctx, fullText, innerW, 29, 14, (s) => uiFont(s, 600));
        const sz = fitted.size;

        ctx.font = uiFont(sz, 600);
        const wA = ctx.measureText(layout.pA.toUpperCase()).width;
        const wB = ctx.measureText(layout.pB.toUpperCase()).width;
        ctx.font = uiFont(Math.round(sz * 0.88), 400);
        const wVs = ctx.measureText('  vs  ').width;

        if (wA + wVs + wB <= innerW + 8) {
          const sx = cardCenterX - (wA + wVs + wB) / 2;
          ctx.textAlign = 'left';
          ctx.fillStyle = theme.primary;
          ctx.font = uiFont(sz, 600);
          ctx.fillText(layout.pA.toUpperCase(), sx, midY);

          ctx.fillStyle = theme.muted;
          ctx.font = uiFont(Math.round(sz * 0.88), 400);
          ctx.fillText('  vs  ', sx + wA, midY);

          ctx.fillStyle = theme.primary;
          ctx.font = uiFont(sz, 600);
          ctx.fillText(layout.pB.toUpperCase(), sx + wA + wVs, midY);
        } else {
          ctx.fillStyle = theme.primary;
          ctx.font = uiFont(sz, 600);
          ctx.textAlign = 'center';
          ctx.fillText(fitted.text, cardCenterX, midY);
        }
      } else {
        ctx.fillStyle = theme.primary;
        drawFittedText(
          ctx,
          (layout.pA || layout.pB).toUpperCase(),
          cardCenterX,
          midY,
          innerW,
          29,
          14,
          (s) => uiFont(s, 600),
          'center'
        );
      }
      y += 42;
      if (layout.hasGames) y += 20;
    }

    // 5. Game Score Translucent Capsule Pills: [ 21-18 ]  [ 19-21 ]  [ 21-15 ]
    if (layout.hasGames) {
      const pillH = 52;
      const gap = 18;
      const scores = match.gameScores;
      const pillW = Math.min(
        152,
        Math.floor((innerW - gap * (scores.length - 1)) / scores.length)
      );
      const totalPillsW = scores.length * pillW + (scores.length - 1) * gap;
      let px = cardCenterX - totalPillsW / 2;

      for (const g of scores) {
        const aWon = g.a > g.b;
        const bWon = g.b > g.a;
        const isAccentPill =
          style.themeMode === 'auto' &&
          ((winner === 'A' && aWon) || (winner === 'B' && bWon));

        drawPill(ctx, px, y, pillW, pillH, {
          fill: isAccentPill ? theme.accentSoft : theme.pillBg,
          stroke: isAccentPill ? hexToRgba(theme.accent, 0.50) : theme.pillBorder,
          lineWidth: 1.4,
        });

        ctx.fillStyle = theme.primary;
        drawFittedText(
          ctx,
          `${g.a}-${g.b}`,
          px + pillW / 2,
          y + pillH / 2 + 1,
          pillW - 20,
          28,
          16,
          (s) => uiFont(s, 500),
          'center'
        );
        px += pillW + gap;
      }

      y += 54;
    }

    // 6. Bottom Line: Vector Lightning Bolt + MAX SMASH 315 KM/H + optional extraStats
    if (layout.hasBottomLine) {
      if (layout.hasHeaderPill || layout.hasHero || layout.hasPlayers || layout.hasGames) {
        y += 28;
      }

      if (layout.maxSmash) {
        const midY = y + 18;
        ctx.font = uiFont(24, 400);
        const lblW = ctx.measureText('MAX SMASH  ').width;
        ctx.font = uiFont(26, 700);
        const valW = ctx.measureText(layout.maxSmash).width;
        const boltSpace = 32;
        const totalW = boltSpace + lblW + valW;

        let cx = cardCenterX - totalW / 2;
        drawLightningIcon(
          ctx,
          cx + 12,
          midY,
          24,
          style.themeMode === 'auto' ? theme.accent : theme.primary
        );
        cx += boltSpace;

        ctx.textAlign = 'left';
        ctx.fillStyle = theme.secondary;
        ctx.font = uiFont(24, 400);
        ctx.fillText('MAX SMASH  ', cx, midY + 1);
        cx += lblW;

        ctx.fillStyle =
          style.themeMode === 'auto' ? theme.accent : theme.primary;
        ctx.font = uiFont(26, 700);
        ctx.fillText(layout.maxSmash, cx, midY + 1);

        y += 36;
      }

      if (layout.extraStats.length > 0) {
        if (layout.maxSmash) y += 10;
        const statsLine = layout.extraStats.join('   •   ').toUpperCase();
        ctx.fillStyle = theme.muted;
        drawFittedText(
          ctx,
          statsLine,
          cardCenterX,
          y + 13,
          innerW,
          19,
          13,
          (s) => uiFont(s, 500),
          'center'
        );
      }
    }

    // 7. Top-Right 3D Metallic Medal Badge (ribbon anchored neatly from top edge of glass card!)
    if (layout.hasMedal) {
      drawMedalBadge(ctx, cardX + cardW - 76, cardY + 72, 42, match.medal, {
        showRibbon: true,
      });
    }

    ctx.restore();
    return { width, height: layout.totalHeight };
  },
};
