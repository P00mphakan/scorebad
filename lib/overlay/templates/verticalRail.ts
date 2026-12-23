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
  hexToRgba,
  resolveThemeColors,
  uiFont,
  withDropShadow,
} from './helpers';

const WIDTH = 340;
const AXIS_OFFSET = 32;
const CONTENT_INSET = 56;
const OUTER_PAD = 24;
const PAD_Y = 36;

interface VerticalRailLayout {
  width: number;
  height: number;
  titleText: string | null;
  metaText: string | null;
  showMedal: boolean;
  showScoresBlock: boolean;
  showGameScores: boolean;
  showPlayers: boolean;
  extraItems: string[];
  smashText: string | null;
}

function computeRailLayout(state: OverlayState): VerticalRailLayout {
  const { match, visibility } = state;
  const titleText = getEffectiveTournamentTitle(match, visibility);
  const metaText = getMatchMetaText(match, visibility);
  const showMedal = hasActiveMedal(match, visibility);
  const showScoresBlock = visibility.showTeamAbbr || visibility.showSetScore;
  const showGameScores = visibility.showGameScores && match.gameScores.length > 0;
  const pA = formatPlayerNames(match.teamA.players, 'amp');
  const pB = formatPlayerNames(match.teamB.players, 'amp');
  const showPlayers = visibility.showPlayerNames && Boolean(pA || pB);
  const extraItems = getExtraStatsItems(match, visibility);
  const smashText = getMaxSmashText(match, visibility);

  let h = PAD_Y;
  const addSection = (sectionH: number, gap: number = 28) => {
    if (h > PAD_Y) h += gap;
    h += sectionH;
  };

  if (titleText) addSection(210, 0);
  if (metaText) addSection(46, 32);
  if (showMedal) addSection(60, 26);
  if (showScoresBlock) addSection(166, 24);
  if (showGameScores) {
    addSection(match.gameScores.length * 36 + (match.gameScores.length - 1) * 4, 20);
  }
  if (showPlayers) addSection(76, 28);
  if (extraItems.length > 0) addSection(34, 18);
  if (smashText) addSection(74, 34);

  h += PAD_Y;
  const height = Math.max(150, Math.round(h));

  return {
    width: WIDTH,
    height,
    titleText,
    metaText,
    showMedal,
    showScoresBlock,
    showGameScores,
    showPlayers,
    extraItems,
    smashText,
  };
}

function drawAxisTick(
  ctx: CanvasRenderingContext2D,
  axisX: number,
  y: number,
  color: string
): void {
  drawHairline(ctx, axisX - 9, y, axisX + 9, y, color, 1.2);
}

export const verticalRailTemplate: TemplateDefinition = {
  id: 'vertical-rail',
  name: 'Vertical Rail',
  thaiName: 'แถบข้างแนวตั้ง',
  description: 'Sleek vertical telemetry rail keeping athletes unobstructed',
  bestFor: 'Portrait 9:16 & 4:5',
  logicalWidth: WIDTH,
  logicalHeight: 920,
  measureHeight(state: OverlayState): number {
    return computeRailLayout(state).height;
  },
  draw(
    ctx: CanvasRenderingContext2D,
    state: OverlayState,
    opts?: DrawContextOptions
  ): { width: number; height: number } {
    const layout = computeRailLayout(state);
    const colors = resolveThemeColors(state.style, state.match);
    const { match, visibility, style } = state;
    const winner = getWinningSide(match);
    const isRight = style.railSide === 'right';

    const axisX = isRight ? WIDTH - AXIS_OFFSET : AXIS_OFFSET;
    const contentStart = isRight ? OUTER_PAD : CONTENT_INSET;
    const contentEnd = isRight ? WIDTH - CONTENT_INSET : WIDTH - OUTER_PAD;
    const contentW = contentEnd - contentStart;
    const textAlign: CanvasTextAlign = isRight ? 'right' : 'left';
    const anchorX = isRight ? contentEnd : contentStart;

    ctx.save();

    // 1. Sleek Full-Edge Translucent Vertical Strip (minimal editorial radius)
    drawFrostedRect(ctx, 0, 0, WIDTH, layout.height, {
      radius: 6,
      fillColor: colors.isDarkText
        ? 'rgba(255, 255, 255, 0.52)'
        : 'rgba(10, 14, 20, 0.44)',
      transparentFillColor: colors.isDarkText
        ? 'rgba(255, 255, 255, 0.72)'
        : 'rgba(10, 14, 20, 0.66)',
      borderColor: hexToRgba(colors.primary, 0.14),
      borderWidth: 1,
      highlightColor: 'rgba(255, 255, 255, 0.08)',
      blurPx: 14,
      drawOpts: opts,
      templateLogicalSize: { width: WIDTH, height: layout.height },
    });

    // Continuous delicate vertical telemetry hairline along docked edge
    drawHairline(
      ctx,
      axisX,
      14,
      axisX,
      layout.height - 14,
      hexToRgba(colors.primary, 0.34),
      1
    );

    let curY = PAD_Y;
    const advance = (gap: number) => {
      if (curY > PAD_Y) curY += gap;
    };

    // 2. Rotated Vertical Tournament Title (reading bottom-to-top alongside axis)
    if (layout.titleText) {
      const boxH = 210;
      const titleX = isRight ? axisX - 24 : axisX + 24;

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.save();
          ctx.translate(titleX, curY + boxH / 2);
          ctx.rotate(-Math.PI / 2);
          ctx.fillStyle = colors.secondary;
          ctx.textBaseline = 'middle';
          drawFittedText(
            ctx,
            layout.titleText!.toUpperCase(),
            0,
            0,
            boxH,
            19,
            12,
            (s) => uiFont(s, 500),
            'center'
          );
          ctx.restore();
        },
        { color: colors.shadowColor, blur: 8, offsetY: 1 }
      );

      curY += boxH;
    }

    // 3. DAY X • #XX Framed by Axis Tick Marks
    if (layout.metaText) {
      advance(32);
      drawAxisTick(ctx, axisX, curY, hexToRgba(colors.primary, 0.55));
      drawAxisTick(ctx, axisX, curY + 46, hexToRgba(colors.primary, 0.55));

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = colors.secondary;
          ctx.textBaseline = 'middle';
          drawFittedText(
            ctx,
            layout.metaText!.toUpperCase(),
            anchorX,
            curY + 23,
            contentW,
            21,
            13,
            (s) => uiFont(s, 500),
            textAlign
          );
        },
        { color: colors.shadowColor, blur: 8, offsetY: 1 }
      );

      curY += 46;
    }

    // 4. Clean Metallic Medal Icon aligned with content column
    if (layout.showMedal) {
      advance(26);
      const medalR = 20;
      const medalCx = isRight ? contentEnd - medalR - 4 : contentStart + medalR + 4;
      drawMedalBadge(ctx, medalCx, curY + 34, medalR, match.medal, {
        showRibbon: true,
      });
      curY += 60;
    }

    // 5. Huge Stacked Editorial Bold Scores (DENT 2 / ENG 1 — zero boxy pills)
    if (layout.showScoresBlock) {
      advance(24);
      const drawEditorialScoreRow = (
        rowY: number,
        abbr: string,
        logoUrl: string | undefined,
        sets: number,
        isWinner: boolean
      ) => {
        const logoImg = visibility.showOrgLogo
          ? getLogoImage(opts, logoUrl, abbr)
          : null;
        const logoR = 16;
        const logoSpace = logoImg ? logoR * 2 + 8 : 0;

        if (logoImg && visibility.showTeamAbbr) {
          const logoCx = isRight ? contentEnd - logoR : contentStart + logoR;
          drawOrgLogoCircle(ctx, logoImg, abbr, logoCx, rowY + 40, logoR, {
            bg: '#FFFFFF',
            borderColor: hexToRgba(colors.primary, 0.35),
            borderWidth: 1.5,
            paddingRatio: 0.14,
          });
        }

        withDropShadow(
          ctx,
          style.dropShadow,
          () => {
            if (visibility.showTeamAbbr && visibility.showSetScore) {
              const teamX = isRight ? contentEnd - logoSpace : contentStart + logoSpace;
              const numX = isRight ? contentStart : contentEnd;
              const numAlign: CanvasTextAlign = isRight ? 'left' : 'right';

              ctx.fillStyle = colors.primary;
              ctx.textBaseline = 'middle';
              drawFittedText(
                ctx,
                abbr.toUpperCase(),
                teamX,
                rowY + 40,
                Math.max(48, contentW - 68 - logoSpace),
                82,
                28,
                (s) => displayFont(s, 800),
                textAlign
              );

              ctx.fillStyle =
                isWinner && style.themeMode === 'auto'
                  ? colors.accent
                  : colors.primary;
              ctx.font = displayFont(86, 800);
              ctx.textAlign = numAlign;
              ctx.textBaseline = 'middle';
              ctx.fillText(String(sets), numX, rowY + 40);
            } else if (visibility.showSetScore) {
              ctx.fillStyle =
                isWinner && style.themeMode === 'auto'
                  ? colors.accent
                  : colors.primary;
              ctx.font = displayFont(86, 800);
              ctx.textAlign = textAlign;
              ctx.textBaseline = 'middle';
              ctx.fillText(String(sets), anchorX, rowY + 40);
            } else {
              const teamX = isRight ? contentEnd - logoSpace : contentStart + logoSpace;
              ctx.fillStyle = colors.primary;
              ctx.textBaseline = 'middle';
              drawFittedText(
                ctx,
                abbr.toUpperCase(),
                teamX,
                rowY + 40,
                Math.max(60, contentW - logoSpace),
                76,
                28,
                (s) => displayFont(s, 800),
                textAlign
              );
            }
          },
          { color: colors.shadowColor, blur: 14, offsetY: 3 }
        );
      };

      drawEditorialScoreRow(
        curY,
        match.teamA.abbr || 'TEAM A',
        match.teamA.logoUrl,
        match.teamA.setsWon,
        winner === 'A'
      );
      drawEditorialScoreRow(
        curY + 84,
        match.teamB.abbr || 'TEAM B',
        match.teamB.logoUrl,
        match.teamB.setsWon,
        winner === 'B'
      );

      curY += 166;
    }

    // 6. Clean Vertical Column of Game Scores (21-18 / 19-21 / 21-15)
    if (layout.showGameScores) {
      advance(20);
      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = colors.primary;
          ctx.font = uiFont(28, 500);
          ctx.textAlign = textAlign;
          ctx.textBaseline = 'top';
          for (let i = 0; i < match.gameScores.length; i++) {
            const g = match.gameScores[i];
            ctx.fillText(`${g.a}-${g.b}`, anchorX, curY + i * 40);
          }
        },
        { color: colors.shadowColor, blur: 8, offsetY: 2 }
      );
      curY += match.gameScores.length * 36 + (match.gameScores.length - 1) * 4;
    }

    // 7. Player Names Framed by Axis Tick Marks
    if (layout.showPlayers) {
      advance(28);
      drawAxisTick(ctx, axisX, curY, hexToRgba(colors.primary, 0.55));
      drawAxisTick(ctx, axisX, curY + 76, hexToRgba(colors.primary, 0.55));

      const pA = formatPlayerNames(match.teamA.players, 'amp');
      const pB = formatPlayerNames(match.teamB.players, 'amp');

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = colors.primary;
          ctx.textBaseline = 'middle';
          if (pA && pB) {
            drawFittedText(
              ctx,
              `${pA.toUpperCase()} /`,
              anchorX,
              curY + 24,
              contentW,
              21,
              13,
              (s) => uiFont(s, 600),
              textAlign
            );
            drawFittedText(
              ctx,
              pB.toUpperCase(),
              anchorX,
              curY + 54,
              contentW,
              21,
              13,
              (s) => uiFont(s, 500),
              textAlign
            );
          } else {
            drawFittedText(
              ctx,
              (pA || pB).toUpperCase(),
              anchorX,
              curY + 38,
              contentW,
              21,
              13,
              (s) => uiFont(s, 600),
              textAlign
            );
          }
        },
        { color: colors.shadowColor, blur: 8, offsetY: 2 }
      );

      curY += 76;
    }

    // 8. Optional Extra Stats
    if (layout.extraItems.length > 0) {
      advance(18);
      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = colors.muted;
          ctx.textBaseline = 'middle';
          drawFittedText(
            ctx,
            layout.extraItems.join(' • ').toUpperCase(),
            anchorX,
            curY + 17,
            contentW,
            16,
            11,
            (s) => uiFont(s, 500),
            textAlign
          );
        },
        { color: colors.shadowColor, blur: 6, offsetY: 1 }
      );
      curY += 34;
    }

    // 9. Shuttlecock + Max Smash at Bottom
    if (layout.smashText) {
      advance(34);
      const iconCx = isRight ? contentEnd - 16 : contentStart + 16;
      drawShuttlecockIcon(
        ctx,
        iconCx,
        curY + 16,
        28,
        colors.primary,
        colors.accent
      );

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          ctx.fillStyle = colors.primary;
          ctx.textBaseline = 'top';
          drawFittedText(
            ctx,
            layout.smashText!,
            anchorX,
            curY + 42,
            contentW,
            26,
            16,
            (s) => uiFont(s, 600),
            textAlign
          );
        },
        { color: colors.shadowColor, blur: 8, offsetY: 2 }
      );
      curY += 74;
    }

    ctx.restore();
    return { width: WIDTH, height: layout.height };
  },
};
