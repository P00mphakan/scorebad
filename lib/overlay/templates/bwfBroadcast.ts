import type { OverlayState } from '../types';
import {
  LOGICAL_WIDTH,
  displayFont,
  drawFittedText,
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
  getWinningSide,
  hasActiveMedal,
  hexToRgba,
  resolveThemeColors,
  roundRectPath,
  uiFont,
  withDropShadow,
  type DrawContextOptions,
  type TemplateDefinition,
} from './helpers';

interface BroadcastLayout {
  title: string | null;
  meta: string | null;
  hasTopStrip: boolean;
  hasGames: boolean;
  hasSetScore: boolean;
  hasTeamAbbr: boolean;
  hasPlayers: boolean;
  hasMedal: boolean;
  maxSmash: string | null;
  extraStats: string[];
  hasBottomTicker: boolean;
  topStripH: number;
  mainBarH: number;
  bottomTickerH: number;
  totalHeight: number;
}

function computeLayout(state: OverlayState): BroadcastLayout {
  const { match, visibility } = state;
  const title = getEffectiveTournamentTitle(match, visibility);
  const meta = getMatchMetaText(match, visibility, ' • ');
  const hasTopStrip = Boolean(title || meta);
  const hasGames = visibility.showGameScores && match.gameScores.length > 0;
  const hasSetScore = visibility.showSetScore;
  const hasTeamAbbr = visibility.showTeamAbbr;
  const hasPlayers =
    visibility.showPlayerNames &&
    (match.teamA.players.some((p) => p.trim()) ||
      match.teamB.players.some((p) => p.trim()));
  const hasMedal = hasActiveMedal(match, visibility);
  const maxSmash = getMaxSmashText(match, visibility);
  const extraStats = getExtraStatsItems(match, visibility);

  const topStripH = hasTopStrip ? 42 : 0;

  // Main bar adapts cleanly when smash tag or game scores are toggled
  let mainBarH = 112;
  if (hasSetScore && hasGames) mainBarH = 138;
  else if (maxSmash) mainBarH = 132;
  else if (hasMedal) mainBarH = 122;

  const hasBottomTicker = extraStats.length > 0;
  const bottomTickerH = hasBottomTicker ? 34 : 0;

  const padY = 14;
  const totalHeight = padY * 2 + topStripH + mainBarH + bottomTickerH;

  return {
    title,
    meta,
    hasTopStrip,
    hasGames,
    hasSetScore,
    hasTeamAbbr,
    hasPlayers,
    hasMedal,
    maxSmash,
    extraStats,
    hasBottomTicker,
    topStripH,
    mainBarH,
    bottomTickerH,
    totalHeight,
  };
}

function drawTrapezoidTab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  slant: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + slant, y);
  ctx.lineTo(x + w - slant, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

export const bwfBroadcastTemplate: TemplateDefinition = {
  id: 'bwf-broadcast',
  name: 'BWF Broadcast',
  thaiName: 'แถบถ่ายทอดสด BWF',
  description: 'TV broadcast lower-third bar with slanted top tab and center score box',
  bestFor: 'Landscape 16:9, 4:3 court photos',
  logicalWidth: LOGICAL_WIDTH,
  logicalHeight: 210,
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
    const padX = 20;
    const barW = width - padX * 2;
    const centerX = width / 2;
    let curY = 14;

    ctx.save();
    ctx.textBaseline = 'middle';

    // 1. Centered Slanted Top Broadcast Tab (like real BWF World Tour)
    if (layout.hasTopStrip) {
      const tabH = layout.topStripH;
      const slant = 16;

      ctx.font = uiFont(20, 700);
      const titleW = layout.title ? ctx.measureText(layout.title.toUpperCase()).width + 58 : 0;
      ctx.font = uiFont(19, 600);
      const metaW = layout.meta ? ctx.measureText(layout.meta.toUpperCase()).width + 44 : 0;

      const rawTabW = titleW + metaW + slant * 2;
      const tabW = Math.min(barW - 80, Math.max(280, rawTabW));
      const tabX = centerX - tabW / 2;

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          // Base dark trapezoid
          drawTrapezoidTab(ctx, tabX, curY, tabW, tabH, slant);
          ctx.fillStyle = theme.cardBgStrong;
          ctx.fill();

          // Right accent-tinted section for match meta
          if (layout.title && layout.meta) {
            const splitRatio = Math.max(0.45, Math.min(0.68, titleW / Math.max(1, titleW + metaW)));
            const splitX = tabX + tabW * splitRatio;
            ctx.save();
            drawTrapezoidTab(ctx, tabX, curY, tabW, tabH, slant);
            ctx.clip();
            ctx.beginPath();
            ctx.moveTo(splitX + 8, curY);
            ctx.lineTo(tabX + tabW, curY);
            ctx.lineTo(tabX + tabW, curY + tabH);
            ctx.lineTo(splitX - 6, curY + tabH);
            ctx.closePath();
            ctx.fillStyle = hexToRgba(theme.accent, theme.isDarkText ? 0.16 : 0.22);
            ctx.fill();
            ctx.restore();
          }

          drawTrapezoidTab(ctx, tabX, curY, tabW, tabH, slant);
          ctx.strokeStyle = theme.glassBorder;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        },
        { color: 'rgba(0,0,0,0.35)', blur: 10, offsetY: 2 }
      );

      const tabMidY = curY + tabH / 2 + 1;

      if (layout.title && layout.meta) {
        const splitRatio = Math.max(0.45, Math.min(0.68, titleW / Math.max(1, titleW + metaW)));
        const splitX = tabX + tabW * splitRatio;

        drawShuttlecockIcon(ctx, tabX + slant + 18, tabMidY, 20, theme.primary, theme.accent);
        ctx.fillStyle = theme.primary;
        drawFittedText(
          ctx,
          layout.title.toUpperCase(),
          tabX + slant + 36,
          tabMidY,
          splitX - (tabX + slant + 44),
          20,
          13,
          (s) => uiFont(s, 700),
          'left'
        );

        ctx.fillStyle = theme.accent;
        drawFittedText(
          ctx,
          layout.meta.toUpperCase(),
          splitX + 16,
          tabMidY,
          tabX + tabW - slant - splitX - 24,
          19,
          13,
          (s) => uiFont(s, 600),
          'left'
        );
      } else if (layout.title) {
        ctx.fillStyle = theme.primary;
        drawFittedText(
          ctx,
          layout.title.toUpperCase(),
          centerX,
          tabMidY,
          tabW - slant * 2 - 24,
          20,
          13,
          (s) => uiFont(s, 700),
          'center'
        );
      } else if (layout.meta) {
        ctx.fillStyle = theme.accent;
        drawFittedText(
          ctx,
          layout.meta.toUpperCase(),
          centerX,
          tabMidY,
          tabW - slant * 2 - 24,
          20,
          13,
          (s) => uiFont(s, 600),
          'center'
        );
      }

      curY += tabH;
    }

    // 2. Main Horizontal Broadcast Bar
    const barY = curY;
    const barH = layout.mainBarH;
    const bottomR = layout.hasBottomTicker ? 0 : 16;

    withDropShadow(
      ctx,
      style.dropShadow,
      () => {
        roundRectPath(ctx, padX, barY, barW, barH, [16, 16, bottomR, bottomR]);
        const bgGrad = ctx.createLinearGradient(padX, barY, padX, barY + barH);
        if (theme.isDarkText) {
          bgGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
          bgGrad.addColorStop(1, 'rgba(241, 245, 249, 0.90)');
        } else {
          bgGrad.addColorStop(0, 'rgba(22, 34, 48, 0.88)');
          bgGrad.addColorStop(1, 'rgba(11, 18, 28, 0.92)');
        }
        ctx.fillStyle = bgGrad;
        ctx.fill();

        // Crisp luminous outer border
        roundRectPath(ctx, padX + 0.75, barY + 0.75, barW - 1.5, barH - 1.5, [
          16,
          16,
          bottomR,
          bottomR,
        ]);
        ctx.strokeStyle = theme.glassBorder;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      },
      { color: 'rgba(0,0,0,0.50)', blur: 20, offsetY: 6 }
    );

    // Reserve far-right medal anchor
    const medalZoneW = layout.hasMedal ? 96 : 0;
    const usableW = barW - medalZoneW;
    const usableCenterX = padX + usableW / 2;

    // Inner recessed broadcast team strip (like BWF TV overlay)
    const stripY = barY + 18;
    const stripH = layout.maxSmash ? 64 : barH - 36;
    const stripLeft = padX + 26;
    const stripRight = padX + usableW - 22;

    roundRectPath(ctx, stripLeft, stripY, stripRight - stripLeft, stripH, 10);
    ctx.fillStyle = theme.isDarkText
      ? 'rgba(15, 23, 42, 0.06)'
      : 'rgba(6, 11, 18, 0.56)';
    ctx.fill();
    ctx.strokeStyle = theme.isDarkText
      ? 'rgba(15, 23, 42, 0.14)'
      : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Center Score Box (taller than inner strip, overlapping cleanly!)
    const hasCenterBox = layout.hasSetScore || layout.hasGames;
    const centerBoxW = hasCenterBox ? 196 : 64;
    const centerBoxX = usableCenterX - centerBoxW / 2;
    const centerBoxY = barY + 10;
    const centerBoxH = barH - 20;

    if (hasCenterBox) {
      roundRectPath(ctx, centerBoxX, centerBoxY, centerBoxW, centerBoxH, 12);
      ctx.fillStyle = theme.isDarkText
        ? 'rgba(255, 255, 255, 0.96)'
        : 'rgba(18, 28, 42, 0.96)';
      ctx.fill();
      ctx.strokeStyle = theme.isDarkText
        ? 'rgba(15, 23, 42, 0.22)'
        : 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (layout.hasSetScore) {
        const scoreY = layout.hasGames
          ? centerBoxY + centerBoxH * 0.40
          : centerBoxY + centerBoxH * 0.52;

        ctx.font = displayFont(72, 800);
        ctx.textAlign = 'center';

        // Winning side highlighted in Accent Color
        ctx.fillStyle = winner === 'A' ? theme.accent : theme.primary;
        ctx.fillText(String(match.teamA.setsWon), usableCenterX - 44, scoreY);

        ctx.fillStyle = theme.accent;
        ctx.fillRect(usableCenterX - 10, scoreY - 4, 20, 6);

        ctx.fillStyle = winner === 'B' ? theme.accent : theme.primary;
        ctx.fillText(String(match.teamB.setsWon), usableCenterX + 44, scoreY);
      }

      if (layout.hasGames) {
        const gamesY = layout.hasSetScore
          ? centerBoxY + centerBoxH * 0.82
          : centerBoxY + centerBoxH * 0.52;
        const gamesText = match.gameScores.map((g) => `${g.a}-${g.b}`).join('   ');
        ctx.fillStyle = theme.secondary;
        drawFittedText(
          ctx,
          gamesText,
          usableCenterX,
          gamesY,
          centerBoxW - 18,
          layout.hasSetScore ? 23 : 30,
          14,
          (s) => displayFont(s, 600),
          'center'
        );
      }
    } else {
      ctx.fillStyle = theme.accent;
      ctx.font = displayFont(32, 800);
      ctx.textAlign = 'center';
      ctx.fillText('VS', usableCenterX, stripY + stripH / 2);
    }

    const stripMidY = stripY + stripH / 2;

    // Left Block (Team A — crisp white/solid badge on far left, player names aligned right toward center + glowing winner dot)
    drawBroadcastSide(ctx, {
      side: 'left',
      xStart: stripLeft + 12,
      xEnd: centerBoxX - 14,
      midY: stripMidY,
      abbr: layout.hasTeamAbbr ? match.teamA.abbr : '',
      logoImg: logoA,
      players: layout.hasPlayers ? match.teamA.players : [],
      isWinner: winner === 'A',
      theme,
    });

    // Right Block (Team B — player names aligned left, crisp badge on far right)
    drawBroadcastSide(ctx, {
      side: 'right',
      xStart: centerBoxX + centerBoxW + 14,
      xEnd: stripRight - 12,
      midY: stripMidY,
      abbr: layout.hasTeamAbbr ? match.teamB.abbr : '',
      logoImg: logoB,
      players: layout.hasPlayers ? match.teamB.players : [],
      isWinner: winner === 'B',
      theme,
    });

    // Optional Max Smash tag tucked cleanly below Team B strip (matching BWF reference!)
    if (layout.maxSmash) {
      const smashY = stripY + stripH + (barY + barH - (stripY + stripH)) / 2;
      const smashRightX = stripRight - 12;

      drawShuttlecockIcon(ctx, smashRightX - 14, smashY, 24, theme.primary, theme.accent);

      const parts = layout.maxSmash.split(' ');
      const speedNum = parts[0] || layout.maxSmash;
      const speedUnit = parts.slice(1).join(' ');

      ctx.textAlign = 'right';
      let cursorX = smashRightX - 36;
      if (speedUnit) {
        ctx.fillStyle = theme.accent;
        ctx.font = displayFont(21, 700);
        ctx.fillText(speedUnit, cursorX, smashY + 2);
        cursorX -= ctx.measureText(speedUnit).width + 6;
      }
      ctx.fillStyle = theme.accent;
      ctx.font = displayFont(30, 800);
      ctx.fillText(speedNum, cursorX, smashY + 1);
    }

    // Far Right 3D Metallic Medal Anchor
    if (layout.hasMedal) {
      const medalX = padX + usableW + medalZoneW / 2 - 4;
      const medalY = barY + barH / 2 + 4;
      drawMedalBadge(ctx, medalX, medalY, 31, match.medal, {
        showRibbon: true,
      });
    }

    curY += barH;

    // 3. Bottom Extra Stats Ticker Strip (if enabled)
    if (layout.hasBottomTicker) {
      const tickerH = layout.bottomTickerH;
      roundRectPath(ctx, padX, curY, barW, tickerH, [0, 0, 14, 14]);
      ctx.fillStyle = theme.cardBgStrong;
      ctx.fill();
      ctx.strokeStyle = theme.glassBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      const statsLine = layout.extraStats.join('   •   ').toUpperCase();
      ctx.fillStyle = theme.secondary;
      drawFittedText(
        ctx,
        statsLine,
        centerX,
        curY + tickerH / 2 + 1,
        barW - 40,
        17,
        12,
        (s) => uiFont(s, 500),
        'center'
      );
    }

    ctx.restore();
    return { width, height: layout.totalHeight };
  },
};

function drawBroadcastSide(
  ctx: CanvasRenderingContext2D,
  cfg: {
    side: 'left' | 'right';
    xStart: number;
    xEnd: number;
    midY: number;
    abbr: string;
    logoImg: HTMLImageElement | null;
    players: string[];
    isWinner: boolean;
    theme: ReturnType<typeof resolveThemeColors>;
  }
): void {
  const { side, xStart, xEnd, midY, abbr, logoImg, players, isWinner, theme } = cfg;
  const totalW = Math.max(40, xEnd - xStart);
  const formattedPlayers = formatPlayerNames(players, 'slash').toUpperCase();
  const hasAbbr = Boolean(abbr.trim());
  const hasLogo = Boolean(logoImg);
  const hasPlayers = formattedPlayers.length > 0;

  if (!hasAbbr && !hasPlayers && !hasLogo) return;

  const badgeH = 38;
  const logoR = 19;
  const logoDia = logoR * 2;
  const logoGap = hasLogo && hasAbbr ? 8 : 0;

  let badgeW = 0;
  if (hasAbbr) {
    ctx.font = displayFont(26, 800);
    badgeW = Math.max(62, Math.min(96, ctx.measureText(abbr.toUpperCase()).width + 20));
  }

  const teamClusterW = (hasLogo ? logoDia : 0) + logoGap + badgeW;

  // Draw Organization Logo Circle + Solid Broadcast Team Badge
  if (hasLogo || hasAbbr) {
    const clusterX =
      side === 'left'
        ? hasPlayers
          ? xStart
          : xEnd - teamClusterW
        : hasPlayers
          ? xEnd - teamClusterW
          : xStart;

    if (side === 'left') {
      let curX = clusterX;
      if (hasLogo) {
        drawOrgLogoCircle(ctx, logoImg, abbr, curX + logoR, midY, logoR, {
          borderColor: theme.glassBorder,
          borderWidth: 1.4,
        });
        curX += logoDia + logoGap;
      }
      if (hasAbbr) {
        const badgeY = midY - badgeH / 2;
        drawPill(ctx, curX, badgeY, badgeW, badgeH, {
          fill: theme.isDarkText ? '#111111' : '#FFFFFF',
          radius: 7,
        });
        ctx.fillStyle = theme.isDarkText ? '#FFFFFF' : '#0F172A';
        drawFittedText(
          ctx,
          abbr.toUpperCase(),
          curX + badgeW / 2,
          midY + 1,
          badgeW - 12,
          25,
          14,
          (s) => displayFont(s, 800),
          'center'
        );
      }
    } else {
      let curX = clusterX;
      if (hasAbbr) {
        const badgeY = midY - badgeH / 2;
        drawPill(ctx, curX, badgeY, badgeW, badgeH, {
          fill: theme.isDarkText ? '#111111' : '#FFFFFF',
          radius: 7,
        });
        ctx.fillStyle = theme.isDarkText ? '#FFFFFF' : '#0F172A';
        drawFittedText(
          ctx,
          abbr.toUpperCase(),
          curX + badgeW / 2,
          midY + 1,
          badgeW - 12,
          25,
          14,
          (s) => displayFont(s, 800),
          'center'
        );
        curX += badgeW + logoGap;
      }
      if (hasLogo) {
        drawOrgLogoCircle(ctx, logoImg, abbr, curX + logoR, midY, logoR, {
          borderColor: theme.glassBorder,
          borderWidth: 1.4,
        });
      }
    }
  }

  // Draw Player Name(s) + glowing Accent Winner Dot
  if (hasPlayers) {
    const dotSpace = isWinner ? 20 : 0;
    const gap = teamClusterW > 0 ? 12 : 0;
    const maxPlayerW = Math.max(40, totalW - teamClusterW - gap - dotSpace);

    if (side === 'left') {
      let textRightX = xEnd;
      if (isWinner) {
        ctx.beginPath();
        ctx.arc(xEnd - 6, midY, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = theme.accent;
        ctx.fill();
        textRightX = xEnd - 20;
      }

      ctx.fillStyle = theme.primary;
      drawFittedText(
        ctx,
        formattedPlayers,
        textRightX,
        midY + 1,
        maxPlayerW,
        24,
        14,
        (s) => uiFont(s, 700),
        'right'
      );
    } else {
      let textLeftX = xStart;
      if (isWinner) {
        ctx.beginPath();
        ctx.arc(xStart + 6, midY, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = theme.accent;
        ctx.fill();
        textLeftX = xStart + 20;
      }

      ctx.fillStyle = theme.primary;
      drawFittedText(
        ctx,
        formattedPlayers,
        textLeftX,
        midY + 1,
        maxPlayerW,
        24,
        14,
        (s) => uiFont(s, 700),
        'left'
      );
    }
  }
}
