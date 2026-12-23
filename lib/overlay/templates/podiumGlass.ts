import type { OverlayState, PodiumWinnerEntry } from '../types';
import {
  DrawContextOptions,
  TemplateDefinition,
  displayFont,
  drawFittedText,
  drawFrostedRect,
  drawMedalBadge,
  drawOrgLogoCircle,
  drawPill,
  drawShuttlecockIcon,
  formatPlayerNames,
  getEffectiveTournamentTitle,
  getExtraStatsItems,
  getLogoImage,
  getMatchMetaText,
  getMaxSmashText,
  getTotalPoints,
  getWinningSide,
  hasActiveMedal,
  hexToRgba,
  resolveThemeColors,
  uiFont,
  withDropShadow,
} from './helpers';

const WIDTH = 980;
const CARD_GAP = 24;
const SIDE_CARD_W = 304;
const CENTER_CARD_W = WIDTH - SIDE_CARD_W * 2 - CARD_GAP * 2; // 324
const TOP_BANNER_H = 72;
const CROWN_CLEARANCE = 44;

interface PodiumLayout {
  width: number;
  height: number;
  titleText: string | null;
  categoryBadge: string | null;
  hasBanner: boolean;
  metaText: string | null;
  showPodiumMedals: boolean;
  smashText: string | null;
  extraItems: string[];
  centerCardH: number;
  sideCardH: number;
  bannerGap: number;
}

function computePodiumLayout(state: OverlayState): PodiumLayout {
  const { match, visibility, podium } = state;
  const titleText = getEffectiveTournamentTitle(match, visibility);

  const catPart =
    podium?.categoryLabel?.trim() ||
    match.categoryLabel?.trim() ||
    match.category?.trim() ||
    (visibility.showMatchMeta ? match.matchDay?.trim() : '') ||
    '';
  const categoryBadge = catPart.length > 0 ? catPart : null;
  const hasBanner = Boolean(titleText || categoryBadge);

  const metaText = getMatchMetaText(match, visibility);
  const showPodiumMedals = Boolean(podium) || hasActiveMedal(match, visibility);
  const smashText = getMaxSmashText(match, visibility);
  const extraItems = getExtraStatsItems(match, visibility);

  const centerCardH = showPodiumMedals ? 302 : 244;
  const sideCardH = showPodiumMedals ? 246 : 196;
  const bannerGap = hasBanner ? 24 : 0;

  const height = Math.round(
    (hasBanner ? TOP_BANNER_H + bannerGap : 0) + CROWN_CLEARANCE + centerCardH + 8
  );

  return {
    width: WIDTH,
    height,
    titleText,
    categoryBadge,
    hasBanner,
    metaText,
    showPodiumMedals,
    smashText,
    extraItems,
    centerCardH,
    sideCardH,
    bannerGap,
  };
}

/**
 * Draws a crisp 3D metallic golden crown perched on top of the 1ST podium card.
 */
function drawGoldenCrown(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number = 1
): void {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(scale, scale);

  ctx.shadowColor = 'rgba(245, 197, 66, 0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 2;

  const grad = ctx.createLinearGradient(-34, -36, 34, 4);
  grad.addColorStop(0, '#FFF4B8');
  grad.addColorStop(0.42, '#F5C542');
  grad.addColorStop(0.85, '#C88D12');
  grad.addColorStop(1, '#9A6507');

  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.lineTo(-32, -26);
  ctx.lineTo(-14, -12);
  ctx.lineTo(0, -34);
  ctx.lineTo(14, -12);
  ctx.lineTo(32, -26);
  ctx.lineTo(26, 0);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#FFF6C8';
  ctx.stroke();

  ctx.fillStyle = '#B87D0B';
  ctx.fillRect(-26, -5, 52, 6);
  ctx.fillStyle = '#FFE484';
  ctx.fillRect(-25, -4, 50, 2);

  const tips: Array<[number, number, number]> = [
    [-32, -28, 3.6],
    [0, -37, 4.4],
    [32, -28, 3.6],
  ];
  for (const [tx, ty, tr] of tips) {
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF8D6';
    ctx.fill();
    ctx.strokeStyle = '#D99B16';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.restore();
}

function getEntryDisplayName(entry: PodiumWinnerEntry | undefined, fallback: string): string {
  if (!entry) return fallback;
  return (entry.abbr || entry.orgName || fallback).toUpperCase();
}

function getEntryPlayersLine(entry: PodiumWinnerEntry | undefined): string {
  if (!entry?.players || entry.players.length === 0) return '';
  return formatPlayerNames(entry.players, 'slash');
}

/**
 * Draws a centered team abbreviation with an optional circular org logo right beside it,
 * matching the CMU Glass Podium reference (`MED [logo]`, `SCI_1 [logo]`, `PHARX_1 [logo]`).
 */
function drawNameWithOrgLogo(
  ctx: CanvasRenderingContext2D,
  name: string,
  logoImg: HTMLImageElement | null,
  cx: number,
  topY: number,
  maxWidth: number,
  baseFontSize: number,
  minFontSize: number,
  logoRadius: number,
  textColor: string,
  borderColor: string
): void {
  const gap = logoImg ? 10 : 0;
  const logoSpace = logoImg ? logoRadius * 2 + gap : 0;
  const availTextW = Math.max(40, maxWidth - logoSpace);

  let size = baseFontSize;
  ctx.font = uiFont(size, 800);
  let textW = ctx.measureText(name).width;
  while (textW > availTextW && size > minFontSize) {
    size -= 1;
    ctx.font = uiFont(size, 800);
    textW = ctx.measureText(name).width;
  }

  let output = name;
  if (textW > availTextW && output.length > 2) {
    while (output.length > 1 && ctx.measureText(output + '…').width > availTextW) {
      output = output.slice(0, -1);
    }
    output = output.trimEnd() + '…';
    textW = ctx.measureText(output).width;
  }

  const totalW = textW + logoSpace;
  const startX = cx - totalW / 2;
  const midY = topY + size * 0.54;

  ctx.fillStyle = textColor;
  ctx.font = uiFont(size, 800);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(output, startX, midY);

  if (logoImg) {
    drawOrgLogoCircle(
      ctx,
      logoImg,
      name,
      startX + textW + gap + logoRadius,
      midY,
      logoRadius,
      {
        bg: '#FFFFFF',
        borderColor,
        borderWidth: 1.6,
        paddingRatio: 0.14,
      }
    );
  }
}

export const podiumGlassTemplate: TemplateDefinition = {
  id: 'podium-glass',
  name: 'Glass Podium',
  thaiName: 'โพเดียมแชมป์ Glass',
  description: 'Official CMU frosted glass championship podium with golden crown & medals',
  bestFor: 'Official Podium winners & awards',
  logicalWidth: WIDTH,
  logicalHeight: 440,
  measureHeight(state: OverlayState): number {
    return computePodiumLayout(state).height;
  },
  draw(
    ctx: CanvasRenderingContext2D,
    state: OverlayState,
    opts?: DrawContextOptions
  ): { width: number; height: number } {
    const layout = computePodiumLayout(state);
    const colors = resolveThemeColors(state.style, state.match);
    const { match, visibility, style, podium } = state;
    const winner = getWinningSide(match);
    const fallbackChampion = winner === 'B' ? match.teamB : match.teamA;
    const fallbackRunnerUp = winner === 'B' ? match.teamA : match.teamB;

    const firstEntry = podium?.first?.[0];
    const secondEntry = podium?.second?.[0];
    const thirdEntries = podium?.third ?? [];

    const textPrimary = colors.isDarkText ? '#111111' : '#FFFFFF';
    const textSecondary = colors.isDarkText
      ? 'rgba(17, 17, 17, 0.78)'
      : 'rgba(255, 255, 255, 0.86)';

    ctx.save();

    let curY = 0;

    // -----------------------------------------------------------------------
    // 1. TOP FLOATING FROSTED GLASS BANNER PILL
    // -----------------------------------------------------------------------
    if (layout.hasBanner) {
      drawFrostedRect(ctx, 0, curY, WIDTH, TOP_BANNER_H, {
        radius: 22,
        fillColor: colors.isDarkText
          ? 'rgba(255, 255, 255, 0.66)'
          : 'rgba(18, 26, 36, 0.42)',
        transparentFillColor: colors.isDarkText
          ? 'rgba(255, 255, 255, 0.82)'
          : 'rgba(18, 26, 36, 0.68)',
        borderColor: colors.isDarkText
          ? 'rgba(17, 17, 17, 0.18)'
          : 'rgba(255, 255, 255, 0.42)',
        borderWidth: 1.5,
        highlightColor: 'rgba(255, 255, 255, 0.22)',
        blurPx: 18,
        drawOpts: opts,
        templateLogicalSize: { width: WIDTH, height: layout.height },
      });

      const bannerMidY = curY + TOP_BANNER_H / 2;
      let pillWidth = 0;

      // Right dark gold-bordered Category Pill
      if (layout.categoryBadge) {
        const badgeText = layout.categoryBadge.toUpperCase();
        ctx.font = uiFont(20, 700);
        const measuredW = ctx.measureText(badgeText).width;
        pillWidth = Math.min(360, Math.max(176, measuredW + 64));
        const pillH = 44;
        const pillX = WIDTH - pillWidth - 16;
        const pillY = bannerMidY - pillH / 2;

        drawPill(ctx, pillX, pillY, pillWidth, pillH, {
          fill: 'rgba(15, 20, 32, 0.88)',
          stroke: '#F5C542',
          lineWidth: 1.8,
          radius: 22,
        });

        drawShuttlecockIcon(
          ctx,
          pillX + 24,
          bannerMidY,
          19,
          '#FFE082',
          '#F5C542'
        );

        ctx.fillStyle = '#FFE082';
        ctx.textBaseline = 'middle';
        drawFittedText(
          ctx,
          badgeText,
          pillX + 42,
          bannerMidY + 1,
          pillWidth - 56,
          20,
          13,
          (s) => uiFont(s, 700),
          'left'
        );
      }

      // Left Tournament Title
      if (layout.titleText) {
        const titleMaxW = WIDTH - 48 - (pillWidth > 0 ? pillWidth + 24 : 0);
        withDropShadow(
          ctx,
          style.dropShadow,
          () => {
            ctx.fillStyle = textPrimary;
            ctx.textBaseline = 'middle';
            drawFittedText(
              ctx,
              layout.titleText!.toUpperCase(),
              28,
              bannerMidY + 1,
              titleMaxW,
              27,
              15,
              (s) => uiFont(s, 700),
              'left'
            );
          },
          { color: colors.shadowColor, blur: 10, offsetY: 2 }
        );
      }

      curY += TOP_BANNER_H + layout.bannerGap;
    }

    // -----------------------------------------------------------------------
    // 2. 3-COLUMN FROSTED GLASS PODIUM CARDS (Bottom-Aligned)
    // -----------------------------------------------------------------------
    const centerCardX = SIDE_CARD_W + CARD_GAP;
    const centerCardY = curY + CROWN_CLEARANCE;
    const bottomBaseline = centerCardY + layout.centerCardH;
    const sideCardY = bottomBaseline - layout.sideCardH;
    const rightCardX = centerCardX + CENTER_CARD_W + CARD_GAP;

    // --- LEFT CARD: 2ND (Silver-Tinted Glass) ---
    drawFrostedRect(ctx, 0, sideCardY, SIDE_CARD_W, layout.sideCardH, {
      radius: 26,
      fillColor: colors.isDarkText
        ? 'rgba(226, 232, 240, 0.62)'
        : 'rgba(138, 154, 174, 0.34)',
      transparentFillColor: colors.isDarkText
        ? 'rgba(226, 232, 240, 0.80)'
        : 'rgba(120, 136, 156, 0.58)',
      borderColor: colors.isDarkText
        ? 'rgba(100, 116, 139, 0.45)'
        : 'rgba(226, 232, 240, 0.62)',
      borderWidth: 1.8,
      highlightColor: 'rgba(255, 255, 255, 0.24)',
      blurPx: 18,
      drawOpts: opts,
      templateLogicalSize: { width: WIDTH, height: layout.height },
    });

    {
      const cx = SIDE_CARD_W / 2;
      const padW = SIDE_CARD_W - 36;
      let ly = sideCardY + 26;

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = colors.isDarkText ? '#475569' : '#E2E8F0';
          ctx.font = uiFont(24, 700);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText('2ND', cx, ly);
          ly += 34;

          if (visibility.showTeamAbbr || secondEntry) {
            const name = getEntryDisplayName(
              secondEntry,
              (fallbackRunnerUp.abbr || 'TEAM B').toUpperCase()
            );
            const logoImg = visibility.showOrgLogo
              ? getLogoImage(
                  opts,
                  secondEntry?.logoUrl ?? fallbackRunnerUp.logoUrl,
                  secondEntry?.abbr ?? fallbackRunnerUp.abbr
                )
              : null;
            drawNameWithOrgLogo(
              ctx,
              name,
              logoImg,
              cx,
              ly,
              padW,
              40,
              20,
              18,
              textPrimary,
              'rgba(226, 232, 240, 0.85)'
            );
            ly += 48;
          }

          if (visibility.showPlayerNames) {
            const pText = secondEntry
              ? getEntryPlayersLine(secondEntry) || secondEntry.orgName || ''
              : formatPlayerNames(fallbackRunnerUp.players, 'slash');
            if (pText) {
              ctx.fillStyle = textSecondary;
              drawFittedText(
                ctx,
                pText,
                cx,
                ly,
                padW,
                16,
                11,
                (s) => uiFont(s, 500),
                'center'
              );
              ly += 24;
            }
          }
        },
        { color: colors.shadowColor, blur: 8, offsetY: 2 }
      );

      if (layout.showPodiumMedals) {
        drawMedalBadge(ctx, cx, sideCardY + layout.sideCardH - 38, 22, 'silver', {
          showRibbon: true,
        });
      }
    }

    // --- CENTER CARD: 1ST (Elevated Gold-Tinted Glass + Crown + CHAMPION Pill) ---
    ctx.save();
    ctx.shadowColor = 'rgba(245, 197, 66, 0.35)';
    ctx.shadowBlur = 24;
    drawFrostedRect(ctx, centerCardX, centerCardY, CENTER_CARD_W, layout.centerCardH, {
      radius: 28,
      fillColor: colors.isDarkText
        ? 'rgba(254, 243, 199, 0.72)'
        : 'rgba(186, 152, 48, 0.36)',
      transparentFillColor: colors.isDarkText
        ? 'rgba(254, 243, 199, 0.88)'
        : 'rgba(176, 140, 42, 0.64)',
      borderColor: '#F5C542',
      borderWidth: 2.2,
      highlightColor: 'rgba(255, 244, 184, 0.32)',
      blurPx: 18,
      drawOpts: opts,
      templateLogicalSize: { width: WIDTH, height: layout.height },
    });
    ctx.restore();

    // Crisp Golden Crown perched on top edge of 1ST card
    drawGoldenCrown(ctx, centerCardX + CENTER_CARD_W / 2, centerCardY + 4, 1.05);

    {
      const cx = centerCardX + CENTER_CARD_W / 2;
      const padW = CENTER_CARD_W - 36;
      let cy = centerCardY + 26;

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = colors.isDarkText ? '#92400E' : '#FFE082';
          ctx.font = uiFont(28, 700);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText('1ST', cx, cy);
          cy += 38;

          if (visibility.showTeamAbbr || firstEntry) {
            const champName = getEntryDisplayName(
              firstEntry,
              (fallbackChampion.abbr || 'TEAM A').toUpperCase()
            );
            const logoImg = visibility.showOrgLogo
              ? getLogoImage(
                  opts,
                  firstEntry?.logoUrl ?? fallbackChampion.logoUrl,
                  firstEntry?.abbr ?? fallbackChampion.abbr
                )
              : null;
            drawNameWithOrgLogo(
              ctx,
              champName,
              logoImg,
              cx,
              cy,
              padW,
              46,
              22,
              21,
              textPrimary,
              '#F5C542'
            );
            cy += 52;
          }

          const scoreLabel = firstEntry?.scoreText
            ? firstEntry.scoreText
            : visibility.showSetScore
              ? (() => {
                  const totals = getTotalPoints(match.gameScores);
                  return match.showTotalPoints && (totals.a > 0 || totals.b > 0)
                    ? `(${Math.max(totals.a, totals.b)}-${Math.min(totals.a, totals.b)})`
                    : `(${fallbackChampion.setsWon}-${fallbackRunnerUp.setsWon})`;
                })()
              : null;

          if (scoreLabel) {
            ctx.fillStyle = textSecondary;
            drawFittedText(
              ctx,
              scoreLabel,
              cx,
              cy,
              padW,
              24,
              14,
              (s) => uiFont(s, 600),
              'center'
            );
            cy += 32;
          }

          if (visibility.showPlayerNames) {
            const pText = firstEntry
              ? getEntryPlayersLine(firstEntry)
              : formatPlayerNames(fallbackChampion.players, 'slash');
            if (pText) {
              ctx.fillStyle = textSecondary;
              drawFittedText(
                ctx,
                pText,
                cx,
                cy,
                padW,
                15,
                11,
                (s) => uiFont(s, 500),
                'center'
              );
              cy += 22;
            }
          }
        },
        { color: colors.shadowColor, blur: 10, offsetY: 2 }
      );

      if (layout.showPodiumMedals) {
        drawMedalBadge(ctx, cx, bottomBaseline - 92, 23, 'gold', {
          showRibbon: true,
        });
      }

      // Bottom Luminous CHAMPION Pill
      const pillW = 198;
      const pillH = 40;
      const pillX = cx - pillW / 2;
      const pillY = bottomBaseline - pillH - 18;
      const pillLabel =
        podium ||
        match.round?.toUpperCase().includes('FINAL') ||
        match.medal === 'gold'
          ? 'CHAMPION'
          : 'WINNER';

      ctx.save();
      ctx.shadowColor = 'rgba(245, 197, 66, 0.55)';
      ctx.shadowBlur = 12;
      drawPill(ctx, pillX, pillY, pillW, pillH, {
        fill: hexToRgba('#D4A017', 0.48),
        stroke: '#FFE082',
        lineWidth: 1.8,
        radius: 20,
      });
      ctx.restore();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = uiFont(20, 700);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillLabel, cx, pillY + pillH / 2 + 1);
    }

    // --- RIGHT CARD: 3RD & 4TH (Bronze-Tinted Glass) ---
    drawFrostedRect(ctx, rightCardX, sideCardY, SIDE_CARD_W, layout.sideCardH, {
      radius: 26,
      fillColor: colors.isDarkText
        ? 'rgba(254, 215, 170, 0.56)'
        : 'rgba(156, 112, 74, 0.34)',
      transparentFillColor: colors.isDarkText
        ? 'rgba(254, 215, 170, 0.78)'
        : 'rgba(142, 98, 62, 0.58)',
      borderColor: colors.isDarkText
        ? 'rgba(180, 83, 9, 0.42)'
        : 'rgba(230, 172, 118, 0.65)',
      borderWidth: 1.8,
      highlightColor: 'rgba(255, 235, 205, 0.22)',
      blurPx: 18,
      drawOpts: opts,
      templateLogicalSize: { width: WIDTH, height: layout.height },
    });

    {
      const cx = rightCardX + SIDE_CARD_W / 2;
      const padW = SIDE_CARD_W - 36;
      let ry = sideCardY + 24;

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          if (thirdEntries.length > 0) {
            const rightHeader = thirdEntries.length >= 2 ? '3RD & 4TH' : '3RD';
            ctx.fillStyle = colors.isDarkText ? '#9A3412' : '#F3B982';
            ctx.font = uiFont(22, 700);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(rightHeader, cx, ry);
            ry += 32;

            // Render up to 2 joint 3rd/4th place entries cleanly (e.g. PHARX_1 & OOU_1)
            const shown = thirdEntries.slice(0, 2);
            const nameSize = shown.length >= 2 ? 30 : 38;
            const rowStep = shown.length >= 2 ? 38 : 48;

            for (const entry of shown) {
              const entryName = getEntryDisplayName(entry, '3RD');
              const logoImg = visibility.showOrgLogo
                ? getLogoImage(opts, entry.logoUrl, entry.abbr)
                : null;
              drawNameWithOrgLogo(
                ctx,
                entryName,
                logoImg,
                cx,
                ry,
                padW,
                nameSize,
                18,
                shown.length >= 2 ? 14 : 17,
                textPrimary,
                'rgba(230, 172, 118, 0.85)'
              );
              ry += rowStep;
            }

            // If single 3rd place entry and players enabled, show player names
            if (shown.length === 1 && visibility.showPlayerNames) {
              const pText = getEntryPlayersLine(shown[0]) || shown[0].orgName || '';
              if (pText) {
                ctx.fillStyle = textSecondary;
                drawFittedText(
                  ctx,
                  pText,
                  cx,
                  ry,
                  padW,
                  15,
                  11,
                  (s) => uiFont(s, 500),
                  'center'
                );
              }
            }
          } else {
            // Fallback when no official podium data is loaded (e.g. locked thumbnail)
            const rightHeader = layout.metaText
              ? layout.metaText.toUpperCase()
              : '3RD & 4TH';
            ctx.fillStyle = colors.isDarkText ? '#9A3412' : '#F3B982';
            ctx.textBaseline = 'top';
            drawFittedText(
              ctx,
              rightHeader,
              cx,
              ry,
              padW,
              21,
              13,
              (s) => uiFont(s, 700),
              'center'
            );
            ry += 34;

            if (visibility.showGameScores && match.gameScores.length > 0) {
              const gameStr = match.gameScores
                .map((g) => `${g.a}-${g.b}`)
                .join(' • ');
              ctx.fillStyle = textPrimary;
              drawFittedText(
                ctx,
                gameStr,
                cx,
                ry,
                padW,
                26,
                15,
                (s) => displayFont(s, 700),
                'center'
              );
              ry += 34;
            }

            if (layout.smashText) {
              ctx.fillStyle = colors.accent;
              drawFittedText(
                ctx,
                `⚡ ${layout.smashText}`,
                cx,
                ry,
                padW,
                20,
                13,
                (s) => displayFont(s, 700),
                'center'
              );
            } else if (layout.extraItems.length > 0) {
              ctx.fillStyle = textSecondary;
              drawFittedText(
                ctx,
                layout.extraItems.slice(0, 2).join(' • '),
                cx,
                ry,
                padW,
                16,
                11,
                (s) => uiFont(s, 500),
                'center'
              );
            }
          }
        },
        { color: colors.shadowColor, blur: 8, offsetY: 2 }
      );

      if (layout.showPodiumMedals) {
        drawMedalBadge(ctx, cx, sideCardY + layout.sideCardH - 38, 22, 'bronze', {
          showRibbon: true,
        });
      }
    }

    ctx.restore();
    return { width: WIDTH, height: layout.height };
  },
};
