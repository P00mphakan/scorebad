import type { MedalType, OverlayState, TemplateId } from '../types';
import {
  DrawContextOptions,
  TemplateDefinition,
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
  hexToRgba,
  resolveThemeColors,
  uiFont,
  withDropShadow,
} from './helpers';

const WIDTH = 520;
const PAD_X = 28;
const MEDAL_R = 84;

interface MedalStickerConfig {
  id: TemplateId;
  medal: Exclude<MedalType, 'none'>;
  name: string;
  thaiName: string;
  description: string;
  rankBadge: string;
  primaryHex: string;
  lightHex: string;
  darkHex: string;
  badgeTextHex: string;
}

const MEDAL_CONFIGS: Record<'gold' | 'silver' | 'bronze', MedalStickerConfig> = {
  gold: {
    id: 'medal-gold',
    medal: 'gold',
    name: 'Gold Medal',
    thaiName: 'สติกเกอร์เหรียญทอง',
    description: 'Standalone 3D metallic Gold Medal championship sticker',
    rankBadge: '1ST • CHAMPION',
    primaryHex: '#F5C542',
    lightHex: '#FFF3B0',
    darkHex: '#A67208',
    badgeTextHex: '#3B2500',
  },
  silver: {
    id: 'medal-silver',
    medal: 'silver',
    name: 'Silver Medal',
    thaiName: 'สติกเกอร์เหรียญเงิน',
    description: 'Standalone 3D metallic Silver Medal runner-up sticker',
    rankBadge: '2ND • RUNNER-UP',
    primaryHex: '#D1D5DB',
    lightHex: '#F8FAFC',
    darkHex: '#64748B',
    badgeTextHex: '#0F172A',
  },
  bronze: {
    id: 'medal-bronze',
    medal: 'bronze',
    name: 'Bronze Medal',
    thaiName: 'สติกเกอร์เหรียญทองแดง',
    description: 'Standalone 3D metallic Bronze Medal podium sticker',
    rankBadge: '3RD • BRONZE',
    primaryHex: '#CD7F32',
    lightHex: '#FDE1C6',
    darkHex: '#6E3810',
    badgeTextHex: '#2C1403',
  },
};

interface StickerLayout {
  width: number;
  height: number;
  medalCenterY: number;
  badgeY: number;
  titleText: string | null;
  teamLine: string | null;
  playersLine: string | null;
  metaLine: string | null;
  smashText: string | null;
}

function computeMedalStickerLayout(state: OverlayState): StickerLayout {
  const { match, visibility } = state;
  const winner = getWinningSide(match);
  const focusSide = winner === 'B' ? match.teamB : match.teamA;

  const titleText = getEffectiveTournamentTitle(match, visibility);

  let teamLine: string | null = null;
  if (visibility.showTeamAbbr && visibility.showSetScore) {
    teamLine = `${(match.teamA.abbr || 'TEAM A').toUpperCase()}  ${match.teamA.setsWon} - ${match.teamB.setsWon}  ${(match.teamB.abbr || 'TEAM B').toUpperCase()}`;
  } else if (visibility.showTeamAbbr) {
    teamLine = (focusSide.abbr || 'TEAM A').toUpperCase();
  } else if (visibility.showSetScore) {
    teamLine = `${match.teamA.setsWon} - ${match.teamB.setsWon}`;
  }

  let playersLine: string | null = null;
  if (visibility.showPlayerNames) {
    const pA = formatPlayerNames(focusSide.players, 'slash');
    playersLine = pA || null;
  }

  const metaParts: string[] = [];
  if (visibility.showMatchMeta) {
    const m = getMatchMetaText(match, visibility);
    if (m) metaParts.push(m);
  }
  if (visibility.showExtraStats) {
    metaParts.push(...getExtraStatsItems(match, visibility).slice(0, 2));
  } else if (visibility.showMatchMeta && (match.categoryLabel || match.category)) {
    metaParts.unshift(match.categoryLabel || match.category || '');
  }
  const metaLine = metaParts.filter(Boolean).length > 0
    ? metaParts.filter(Boolean).join(' • ')
    : null;

  const smashText = getMaxSmashText(match, visibility);

  // Top area: Ribbon extends ~1.55 * MEDAL_R above medal center
  const medalCenterY = 148;
  const badgeY = medalCenterY + MEDAL_R + 22;

  let curY = badgeY + 46; // after rank pill
  const addRow = (h: number, gap: number = 10) => {
    curY += gap + h;
  };

  if (titleText) addRow(24, 14);
  if (teamLine) addRow(38, 8);
  if (playersLine) addRow(24, 6);
  if (metaLine) addRow(32, 12);
  if (smashText) addRow(28, 10);

  const height = Math.round(curY + 20);

  return {
    width: WIDTH,
    height,
    medalCenterY,
    badgeY,
    titleText,
    teamLine,
    playersLine,
    metaLine,
    smashText,
  };
}

/**
 * Draws a subtle metallic sunburst + symmetrical laurel crest behind the 3D medal.
 */
function drawMedalCrestAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  cfg: MedalStickerConfig
): void {
  ctx.save();

  // 1. Soft radial metallic glow behind medal
  const glow = ctx.createRadialGradient(cx, cy, radius * 0.4, cx, cy, radius * 1.65);
  glow.addColorStop(0, hexToRgba(cfg.lightHex, 0.34));
  glow.addColorStop(0.55, hexToRgba(cfg.primaryHex, 0.14));
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.65, 0, Math.PI * 2);
  ctx.fill();

  // 2. Delicate outer metallic concentric crest ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 16, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.strokeStyle = hexToRgba(cfg.lightHex, 0.65);
  ctx.lineWidth = 2;
  ctx.stroke();

  // 3. Symmetrical stylized laurel leaves flanking left & right of medal
  const drawLaurelSide = (dir: -1 | 1) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(dir, 1);

    const leafCount = 6;
    for (let i = 0; i < leafCount; i++) {
      const t = i / (leafCount - 1);
      // Arc from lower-side (0.38*PI) up to upper-side (-0.16*PI)
      const angle = 0.36 * Math.PI - t * (0.52 * Math.PI);
      const r = radius + 24;
      const lx = Math.cos(angle) * r;
      const ly = Math.sin(angle) * r;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(angle + Math.PI / 2 - 0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 14, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? hexToRgba(cfg.lightHex, 0.85) : hexToRgba(cfg.primaryHex, 0.85);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  };

  drawLaurelSide(-1);
  drawLaurelSide(1);

  ctx.restore();
}

function createMedalStickerTemplate(cfg: MedalStickerConfig): TemplateDefinition {
  return {
    id: cfg.id,
    name: cfg.name,
    thaiName: cfg.thaiName,
    description: cfg.description,
    bestFor: 'Transparent IG Stories & Reels stickers',
    logicalWidth: WIDTH,
    logicalHeight: 440,
    measureHeight(state: OverlayState): number {
      return computeMedalStickerLayout(state).height;
    },
    draw(
      ctx: CanvasRenderingContext2D,
      state: OverlayState,
      opts?: DrawContextOptions
    ): { width: number; height: number } {
      const layout = computeMedalStickerLayout(state);
      const colors = resolveThemeColors(state.style, state.match);
      const { match, visibility, style } = state;
      const logoA = visibility.showOrgLogo
        ? getLogoImage(opts, match.teamA.logoUrl, match.teamA.abbr)
        : null;
      const logoB = visibility.showOrgLogo
        ? getLogoImage(opts, match.teamB.logoUrl, match.teamB.abbr)
        : null;
      const cx = WIDTH / 2;
      const maxW = WIDTH - PAD_X * 2;

      ctx.save();

      // 1. Radiating metallic aura & laurel crest
      drawMedalCrestAura(ctx, cx, layout.medalCenterY, MEDAL_R, cfg);

      // 2. Large 3D Metallic Ribbon Medal
      drawMedalBadge(ctx, cx, layout.medalCenterY, MEDAL_R, cfg.medal, {
        showRibbon: true,
      });

      // 3. Bold Metallic Rank Pill (1ST • CHAMPION / 2ND • RUNNER-UP / 3RD • BRONZE)
      const pillW = 286;
      const pillH = 44;
      const pillX = cx - pillW / 2;
      const pillY = layout.badgeY;

      ctx.save();
      if (style.dropShadow) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 4;
      }
      const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
      pillGrad.addColorStop(0, cfg.lightHex);
      pillGrad.addColorStop(0.5, cfg.primaryHex);
      pillGrad.addColorStop(1, cfg.darkHex);

      drawPill(ctx, pillX, pillY, pillW, pillH, {
        fill: pillGrad as unknown as string,
        stroke: cfg.lightHex,
        lineWidth: 2,
        radius: 22,
      });
      ctx.restore();

      ctx.fillStyle = cfg.badgeTextHex;
      ctx.font = displayFont(24, 800);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg.rankBadge, cx, pillY + pillH / 2 + 1);

      // 4. Toggleable Athletic Info Stack below (clean floating typography)
      let curY = pillY + pillH;

      withDropShadow(
        ctx,
        style.dropShadow,
        () => {
          if (layout.titleText) {
            curY += 14;
            ctx.fillStyle = cfg.lightHex;
            ctx.textBaseline = 'top';
            drawFittedText(
              ctx,
              layout.titleText.toUpperCase(),
              cx,
              curY,
              maxW,
              20,
              13,
              (s) => uiFont(s, 700),
              'center'
            );
            curY += 24;
          }

          if (layout.teamLine) {
            curY += 8;
            const hasBothTeams = visibility.showTeamAbbr && Boolean(match.teamA.abbr && match.teamB.abbr);
            const leftLogo = hasBothTeams ? logoA : (logoA ?? logoB);
            const rightLogo = hasBothTeams ? logoB : null;
            if (leftLogo || rightLogo) {
              const logoR = 17;
              const gap = 10;
              const leftSpace = leftLogo ? logoR * 2 + gap : 0;
              const rightSpace = rightLogo ? logoR * 2 + gap : 0;
              const availW = Math.max(80, maxW - leftSpace - rightSpace);
              let size = 36;
              ctx.font = displayFont(size, 800);
              let textW = ctx.measureText(layout.teamLine).width;
              while (textW > availW && size > 20) {
                size -= 1;
                ctx.font = displayFont(size, 800);
                textW = ctx.measureText(layout.teamLine).width;
              }
              const totalW = leftSpace + textW + rightSpace;
              const startX = cx - totalW / 2;
              const midY = curY + 19;

              if (leftLogo) {
                drawOrgLogoCircle(ctx, leftLogo, match.teamA.abbr, startX + logoR, midY, logoR, {
                  bg: '#FFFFFF',
                  borderColor: cfg.lightHex,
                  borderWidth: 1.6,
                  paddingRatio: 0.14,
                });
              }

              ctx.fillStyle = colors.primary;
              ctx.font = displayFont(size, 800);
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(layout.teamLine, startX + leftSpace, midY + 1);

              if (rightLogo) {
                drawOrgLogoCircle(
                  ctx,
                  rightLogo,
                  match.teamB.abbr,
                  startX + leftSpace + textW + gap + logoR,
                  midY,
                  logoR,
                  {
                    bg: '#FFFFFF',
                    borderColor: cfg.lightHex,
                    borderWidth: 1.6,
                    paddingRatio: 0.14,
                  }
                );
              }
            } else {
              ctx.fillStyle = colors.primary;
              ctx.textBaseline = 'top';
              drawFittedText(
                ctx,
                layout.teamLine,
                cx,
                curY,
                maxW,
                36,
                20,
                (s) => displayFont(s, 800),
                'center'
              );
            }
            curY += 38;
          }

          if (layout.playersLine) {
            curY += 6;
            ctx.fillStyle = colors.secondary;
            ctx.textBaseline = 'top';
            drawFittedText(
              ctx,
              layout.playersLine,
              cx,
              curY,
              maxW,
              19,
              13,
              (s) => uiFont(s, 600),
              'center'
            );
            curY += 24;
          }
        },
        { color: colors.shadowColor, blur: 12, offsetY: 3 }
      );

      // Category / Match Meta translucent pill
      if (layout.metaLine) {
        curY += 12;
        const metaUpper = layout.metaLine.toUpperCase();
        ctx.font = uiFont(15, 600);
        const mW = Math.min(maxW, ctx.measureText(metaUpper).width + 34);
        const mH = 30;
        drawPill(ctx, cx - mW / 2, curY, mW, mH, {
          fill: colors.isDarkText
            ? 'rgba(255, 255, 255, 0.78)'
            : 'rgba(15, 20, 32, 0.72)',
          stroke: hexToRgba(cfg.primaryHex, 0.7),
          lineWidth: 1.4,
          radius: 15,
        });

        ctx.fillStyle = colors.primary;
        ctx.textBaseline = 'middle';
        drawFittedText(
          ctx,
          metaUpper,
          cx,
          curY + mH / 2 + 1,
          mW - 24,
          15,
          11,
          (s) => uiFont(s, 600),
          'center'
        );
        curY += mH;
      }

      // Optional Max Smash line
      if (layout.smashText) {
        curY += 10;
        const smY = curY + 13;
        ctx.font = displayFont(21, 700);
        const tw = ctx.measureText(layout.smashText).width;
        const totalW = 24 + tw;
        const startX = cx - totalW / 2;

        drawShuttlecockIcon(
          ctx,
          startX + 9,
          smY,
          18,
          cfg.lightHex,
          cfg.primaryHex
        );

        withDropShadow(
          ctx,
          style.dropShadow,
          () => {
            ctx.fillStyle = cfg.lightHex;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(layout.smashText!, startX + 24, smY + 1);
          },
          { color: colors.shadowColor, blur: 8, offsetY: 2 }
        );
      }

      ctx.restore();
      return { width: layout.width, height: layout.height };
    },
  };
}

export const medalGoldTemplate: TemplateDefinition = createMedalStickerTemplate(
  MEDAL_CONFIGS.gold
);

export const medalSilverTemplate: TemplateDefinition = createMedalStickerTemplate(
  MEDAL_CONFIGS.silver
);

export const medalBronzeTemplate: TemplateDefinition = createMedalStickerTemplate(
  MEDAL_CONFIGS.bronze
);
