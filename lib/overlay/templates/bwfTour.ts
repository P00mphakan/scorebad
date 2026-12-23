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
  resolveThemeColors,
  roundRectPath,
  uiFont,
  withDropShadow,
  type DrawContextOptions,
  type TemplateDefinition,
} from './helpers';

interface BwfTourLayout {
  title: string | null;
  categoryText: string | null;
  roundOrMetaText: string | null;
  hasTitlePill: boolean;
  hasSubPill: boolean;
  hasTeamAbbr: boolean;
  hasPlayers: boolean;
  hasSetScore: boolean;
  hasGameScores: boolean;
  tileCount: number;
  hasMedal: boolean;
  maxSmash: string | null;
  extraStats: string[];
  hasFooter: boolean;
  totalHeight: number;
}

const ROW_H = 86;
const ROW_GAP = 8;

function computeLayout(state: OverlayState): BwfTourLayout {
  const { match, visibility } = state;

  const title = getEffectiveTournamentTitle(match, visibility);
  const meta = getMatchMetaText(match, visibility, ' • ');

  // Category & Round/Meta for the iconic split black/white BWF pill bar
  const categoryText = visibility.showMatchMeta
    ? (match.categoryLabel?.trim() || match.category?.trim() || null)
    : null;
  const roundOrMetaText = visibility.showMatchMeta
    ? (match.round?.trim() || meta || null)
    : null;

  const hasTitlePill = Boolean(title);
  const hasSubPill = Boolean(categoryText || roundOrMetaText);

  const hasTeamAbbr = visibility.showTeamAbbr;
  const hasPlayers = visibility.showPlayerNames;
  const hasSetScore = visibility.showSetScore;
  const hasGameScores = visibility.showGameScores && match.gameScores.length > 0;

  const tileCount = hasGameScores
    ? match.gameScores.length
    : hasSetScore
      ? 1
      : 0;

  const hasMedal = hasActiveMedal(match, visibility);
  const maxSmash = getMaxSmashText(match, visibility);
  const extraStats = getExtraStatsItems(match, visibility);
  const hasFooter = hasMedal || Boolean(maxSmash) || extraStats.length > 0;

  let h = 18; // top pad

  if (hasTitlePill) {
    h += 54 + 10;
  }

  if (hasSubPill) {
    h += 48 + 14;
  }

  // Two stacked team rows
  h += ROW_H * 2 + ROW_GAP;

  if (hasFooter) {
    h += 14 + (hasMedal ? 54 : 42);
  }

  h += 18; // bottom pad

  return {
    title,
    categoryText,
    roundOrMetaText,
    hasTitlePill,
    hasSubPill,
    hasTeamAbbr,
    hasPlayers,
    hasSetScore,
    hasGameScores,
    tileCount,
    hasMedal,
    maxSmash,
    extraStats,
    hasFooter,
    totalHeight: Math.round(h),
  };
}

export const bwfTourTemplate: TemplateDefinition = {
  id: 'bwf-tour',
  name: 'BWF World Tour',
  thaiName: 'สกอร์บอร์ด BWF Tour',
  description: 'Iconic BWF World Tour stacked white score bars with green/black game tiles',
  bestFor: 'Action match photos, doubles & tournament highlights',
  logicalWidth: LOGICAL_WIDTH,
  logicalHeight: 330,
  measureHeight(state: OverlayState): number {
    return computeLayout(state).totalHeight;
  },
  draw(
    ctx: CanvasRenderingContext2D,
    state: OverlayState,
    opts?: DrawContextOptions
  ): { width: number; height: number } {
    const { match, style } = state;
    const theme = resolveThemeColors(style, match);
    const layout = computeLayout(state);
    const winner = getWinningSide(match);

    const width = LOGICAL_WIDTH;
    const padX = 24;
    const contentW = width - padX * 2;
    let y = 18;

    // Color palette matching iconic BWF World Tour TV graphic
    const isDarkBars = style.themeMode === 'black';
    const barFill = isDarkBars ? '#141923' : '#FFFFFF';
    const barText = isDarkBars ? '#FFFFFF' : '#0E1117';
    const winTileFill = style.themeMode === 'auto' ? theme.accent : '#00B800';
    const winTileText = style.themeMode === 'auto' ? theme.accentText : '#FFFFFF';
    const loseTileFill = isDarkBars ? '#242B38' : '#0D0D0D';
    const loseTileText = '#FFFFFF';
    const darkPillFill = '#0D0D0D';
    const lightPillFill = '#FFFFFF';

    const shadowOpts = {
      color: 'rgba(0, 0, 0, 0.45)',
      blur: 18,
      offsetX: 0,
      offsetY: 6,
    };

    ctx.save();
    ctx.textBaseline = 'middle';

    // 1. Top Tournament Title Pill
    if (layout.hasTitlePill && layout.title) {
      const pillH = 54;
      const logoCapW = 64;

      ctx.font = uiFont(22, 700);
      const rawTextW = ctx.measureText(layout.title.toUpperCase()).width;
      const pillW = Math.min(contentW, Math.max(260, logoCapW + rawTextW + 52));

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          // Outer matte-black pill
          roundRectPath(ctx, padX, y, pillW, pillH, pillH / 2);
          ctx.fillStyle = darkPillFill;
          ctx.fill();

          // Left crisp white shuttle badge cap
          roundRectPath(ctx, padX, y, logoCapW, pillH, [pillH / 2, pillH / 2, pillH / 2, pillH / 2]);
          ctx.fillStyle = lightPillFill;
          ctx.fill();
        },
        shadowOpts
      );

      drawShuttlecockIcon(
        ctx,
        padX + logoCapW / 2,
        y + pillH / 2,
        28,
        '#0D0D0D',
        winTileFill
      );

      ctx.fillStyle = '#FFFFFF';
      drawFittedText(
        ctx,
        layout.title.toUpperCase(),
        padX + logoCapW + 20,
        y + pillH / 2 + 1,
        pillW - logoCapW - 42,
        22,
        14,
        (s) => uiFont(s, 700),
        'left'
      );

      y += pillH + 10;
    }

    // 2. Split Category (Black Pill) + Round/Meta (White Pill) Bar
    if (layout.hasSubPill) {
      const subH = 48;
      const catUpper = layout.categoryText?.toUpperCase() || '';
      const roundUpper = layout.roundOrMetaText?.toUpperCase() || '';

      ctx.font = displayFont(32, 800);
      const catW = catUpper
        ? Math.min(contentW * 0.62, ctx.measureText(catUpper).width + 48)
        : 0;
      const roundW = roundUpper
        ? Math.min(contentW * 0.42, ctx.measureText(roundUpper).width + 48)
        : 0;

      const totalSubW = Math.min(contentW, catW + roundW);

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          if (catUpper && roundUpper) {
            // Outer white pill spans full width (rounded right cap)
            roundRectPath(ctx, padX, y, totalSubW, subH, [subH / 2, subH / 2, subH / 2, subH / 2]);
            ctx.fillStyle = lightPillFill;
            ctx.fill();

            // Left dark pill overlays category portion
            const actualCatW = Math.min(catW, totalSubW - 90);
            roundRectPath(ctx, padX, y, actualCatW, subH, [subH / 2, subH / 2, subH / 2, subH / 2]);
            ctx.fillStyle = darkPillFill;
            ctx.fill();
          } else if (catUpper) {
            roundRectPath(ctx, padX, y, catW, subH, subH / 2);
            ctx.fillStyle = darkPillFill;
            ctx.fill();
          } else if (roundUpper) {
            roundRectPath(ctx, padX, y, roundW, subH, subH / 2);
            ctx.fillStyle = lightPillFill;
            ctx.fill();
          }
        },
        shadowOpts
      );

      if (catUpper && roundUpper) {
        const actualCatW = Math.min(catW, totalSubW - 90);
        const actualRoundW = totalSubW - actualCatW;

        ctx.fillStyle = '#FFFFFF';
        drawFittedText(
          ctx,
          catUpper,
          padX + actualCatW / 2,
          y + subH / 2 + 1,
          actualCatW - 28,
          31,
          17,
          (s) => displayFont(s, 800),
          'center'
        );

        ctx.fillStyle = '#0D0D0D';
        drawFittedText(
          ctx,
          roundUpper,
          padX + actualCatW + actualRoundW / 2,
          y + subH / 2 + 1,
          actualRoundW - 24,
          31,
          17,
          (s) => displayFont(s, 800),
          'center'
        );
      } else if (catUpper) {
        ctx.fillStyle = '#FFFFFF';
        drawFittedText(
          ctx,
          catUpper,
          padX + catW / 2,
          y + subH / 2 + 1,
          catW - 28,
          31,
          17,
          (s) => displayFont(s, 800),
          'center'
        );
      } else if (roundUpper) {
        ctx.fillStyle = '#0D0D0D';
        drawFittedText(
          ctx,
          roundUpper,
          padX + roundW / 2,
          y + subH / 2 + 1,
          roundW - 28,
          31,
          17,
          (s) => displayFont(s, 800),
          'center'
        );
      }

      y += subH + 14;
    }

    // 3. Two Stacked Crisp Score Bars (Team A & Team B)
    const tileGap = 5;
    const tileW = layout.tileCount > 3 ? 72 : ROW_H;
    const tilesTotalW =
      layout.tileCount > 0
        ? layout.tileCount * tileW + (layout.tileCount - 1) * tileGap
        : 0;
    const nameBarGap = tilesTotalW > 0 ? 6 : 0;
    const nameBarW = contentW - tilesTotalW - nameBarGap;

    const rows: Array<{
      side: 'A' | 'B';
      abbr: string;
      orgName?: string;
      logoUrl?: string;
      players: string[];
      setsWon: number;
      isWinner: boolean;
      badgeBg: string;
      badgeText: string;
    }> = [
      {
        side: 'A',
        abbr: match.teamA.abbr,
        orgName: match.teamA.orgName,
        logoUrl: match.teamA.logoUrl,
        players: match.teamA.players,
        setsWon: match.teamA.setsWon,
        isWinner: winner === 'A',
        badgeBg: style.themeMode === 'auto' ? theme.accent : '#DC2626',
        badgeText: style.themeMode === 'auto' ? theme.accentText : '#FFFFFF',
      },
      {
        side: 'B',
        abbr: match.teamB.abbr,
        orgName: match.teamB.orgName,
        logoUrl: match.teamB.logoUrl,
        players: match.teamB.players,
        setsWon: match.teamB.setsWon,
        isWinner: winner === 'B',
        badgeBg: '#1D4ED8',
        badgeText: '#FFFFFF',
      },
    ];

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const rowY = y + rIdx * (ROW_H + ROW_GAP);
      const rowMidY = rowY + ROW_H / 2;
      const rightRadius = tilesTotalW > 0 ? 0 : 12;

      // Main white (or dark) horizontal bar with rounded left cap
      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          roundRectPath(ctx, padX, rowY, nameBarW, ROW_H, [
            ROW_H / 2,
            rightRadius,
            rightRadius,
            ROW_H / 2,
          ]);
          ctx.fillStyle = barFill;
          ctx.fill();
        },
        shadowOpts
      );

      let textStartX = padX + 32;
      const logoImg = state.visibility.showOrgLogo
        ? getLogoImage(opts, row.logoUrl, row.abbr)
        : null;

      // Circular Team/Faculty Badge on Left (real logo when showOrgLogo is ON & loaded)
      if (logoImg || layout.hasTeamAbbr) {
        const badgeR = 34;
        const badgeCx = padX + ROW_H / 2;
        const badgeCy = rowMidY;

        if (logoImg) {
          drawOrgLogoCircle(ctx, logoImg, row.abbr || row.side, badgeCx, badgeCy, badgeR, {
            bg: '#FFFFFF',
            borderColor: isDarkBars ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.14)',
            borderWidth: 2,
            paddingRatio: 0.14,
          });
        } else {
          ctx.save();
          // Outer subtle ring
          ctx.beginPath();
          ctx.arc(badgeCx, badgeCy, badgeR + 2, 0, Math.PI * 2);
          ctx.fillStyle = isDarkBars ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)';
          ctx.fill();

          // Inner circular team badge
          ctx.beginPath();
          ctx.arc(badgeCx, badgeCy, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = row.badgeBg;
          ctx.fill();

          ctx.fillStyle = row.badgeText;
          drawFittedText(
            ctx,
            (row.abbr || row.side).toUpperCase(),
            badgeCx,
            badgeCy + 1,
            badgeR * 1.65,
            25,
            13,
            (s) => displayFont(s, 800),
            'center'
          );
          ctx.restore();
        }

        textStartX = padX + ROW_H + 16;
      }

      // Player Name(s) (or fallback to orgName/abbr when players toggled off)
      const formattedPlayers = layout.hasPlayers
        ? formatPlayerNames(row.players, 'slash').toUpperCase()
        : '';
      const displayName =
        formattedPlayers ||
        (layout.hasTeamAbbr ? (row.orgName || '').toUpperCase() : row.abbr.toUpperCase());

      if (displayName) {
        const maxNameW = Math.max(80, padX + nameBarW - textStartX - 20);
        ctx.fillStyle = barText;
        drawFittedText(
          ctx,
          displayName,
          textStartX,
          rowMidY + 1,
          maxNameW,
          31,
          16,
          (s) => uiFont(s, 700),
          'left'
        );
      }

      // Right-Aligned Square Score Tiles
      if (layout.tileCount > 0) {
        const tilesStartX = padX + nameBarW + nameBarGap;

        if (layout.hasGameScores) {
          for (let gIdx = 0; gIdx < match.gameScores.length; gIdx++) {
            const g = match.gameScores[gIdx];
            const scoreVal = row.side === 'A' ? g.a : g.b;
            const oppVal = row.side === 'A' ? g.b : g.a;
            const wonGame = scoreVal > oppVal;
            const tx = tilesStartX + gIdx * (tileW + tileGap);

            withDropShadow(
              ctx,
              style.dropShadow,
              () => {
                ctx.fillStyle = wonGame ? winTileFill : loseTileFill;
                ctx.fillRect(tx, rowY, tileW, ROW_H);
              },
              { color: 'rgba(0,0,0,0.35)', blur: 10, offsetY: 4 }
            );

            ctx.fillStyle = wonGame ? winTileText : loseTileText;
            ctx.font = displayFont(tileW < 80 ? 48 : 56, 800);
            ctx.textAlign = 'center';
            ctx.fillText(String(scoreVal), tx + tileW / 2, rowMidY + 3);
          }
        } else if (layout.hasSetScore) {
          // Single large Set Score tile when game scores are OFF
          const tx = tilesStartX;
          withDropShadow(
            ctx,
            style.dropShadow,
            () => {
              ctx.fillStyle = row.isWinner ? winTileFill : loseTileFill;
              ctx.fillRect(tx, rowY, tileW, ROW_H);
            },
            { color: 'rgba(0,0,0,0.35)', blur: 10, offsetY: 4 }
          );

          ctx.fillStyle = row.isWinner ? winTileText : loseTileText;
          ctx.font = displayFont(58, 800);
          ctx.textAlign = 'center';
          ctx.fillText(String(row.setsWon), tx + tileW / 2, rowMidY + 3);
        }
      }
    }

    y += ROW_H * 2 + ROW_GAP;

    // 4. Optional Compact Bottom Footer (Medal / Max Smash / Extra Stats)
    if (layout.hasFooter) {
      y += 14;
      const footerH = layout.hasMedal ? 54 : 42;
      const midY = y + footerH / 2;

      const textParts: string[] = [];
      if (layout.maxSmash) textParts.push(`MAX SMASH ${layout.maxSmash}`);
      for (const s of layout.extraStats) {
        textParts.push(s.toUpperCase());
      }
      const footerText = textParts.join('   •   ');

      const medalSpace = layout.hasMedal ? 50 : 0;
      const shuttleSpace = layout.maxSmash ? 30 : 0;
      ctx.font = uiFont(19, 600);
      const rawTextW = footerText ? ctx.measureText(footerText).width : 0;
      const pillW = Math.min(
        contentW,
        Math.max(180, medalSpace + shuttleSpace + rawTextW + 52)
      );
      const pillX = padX;

      drawPill(ctx, pillX, y, pillW, footerH, {
        fill: 'rgba(13, 13, 13, 0.86)',
        stroke: 'rgba(255, 255, 255, 0.22)',
        lineWidth: 1.2,
      });

      let curX = pillX + 22;

      if (layout.hasMedal) {
        drawMedalBadge(ctx, curX + 18, midY + 5, 19, match.medal, {
          showRibbon: true,
        });
        curX += medalSpace;
      }

      if (layout.maxSmash) {
        drawShuttlecockIcon(ctx, curX + 12, midY, 22, '#FFFFFF', winTileFill);
        curX += shuttleSpace;
      }

      if (footerText) {
        ctx.fillStyle = '#FFFFFF';
        drawFittedText(
          ctx,
          footerText,
          curX,
          midY + 1,
          pillX + pillW - curX - 20,
          19,
          13,
          (s) => uiFont(s, 600),
          'left'
        );
      }
    }

    ctx.restore();
    return { width, height: layout.totalHeight };
  },
};
