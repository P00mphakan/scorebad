import {
  DEFAULT_FITNESS_DATA,
  type FitnessTelemetryData,
  type OverlayState,
} from '../types';
import {
  displayFont,
  drawFittedText,
  drawFrostedRect,
  drawHairline,
  drawPill,
  drawShuttlecockIcon,
  hexToRgba,
  resolveThemeColors,
  roundRectPath,
  uiFont,
  withDropShadow,
  type DrawContextOptions,
  type TemplateDefinition,
} from './helpers';

function getFitness(state: OverlayState): FitnessTelemetryData {
  const f = state.match.fitness;
  return {
    activityLabel: (f?.activityLabel || DEFAULT_FITNESS_DATA.activityLabel).trim() || 'BADMINTON',
    avgHrBpm: Number.isFinite(f?.avgHrBpm) ? Math.max(0, Math.round(f!.avgHrBpm)) : DEFAULT_FITNESS_DATA.avgHrBpm,
    maxHrBpm: Number.isFinite(f?.maxHrBpm) ? Math.max(0, Math.round(f!.maxHrBpm)) : DEFAULT_FITNESS_DATA.maxHrBpm,
    caloriesKcal: Number.isFinite(f?.caloriesKcal) ? Math.max(0, Math.round(f!.caloriesKcal)) : DEFAULT_FITNESS_DATA.caloriesKcal,
    calorieGoalKcal: Number.isFinite(f?.calorieGoalKcal) && (f?.calorieGoalKcal ?? 0) > 0
      ? Math.round(f!.calorieGoalKcal)
      : DEFAULT_FITNESS_DATA.calorieGoalKcal,
    durationMin: Number.isFinite(f?.durationMin)
      ? Math.max(0, Math.round(f!.durationMin))
      : state.match.durationMin ?? DEFAULT_FITNESS_DATA.durationMin,
    venueTag: (f?.venueTag ?? DEFAULT_FITNESS_DATA.venueTag).trim(),
  };
}

/** Crisp vector flame icon for Calories */
function drawFlameIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  colorTop = '#FFB347',
  colorBottom = '#FF5722'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 48;
  ctx.scale(s, s);

  const grad = ctx.createLinearGradient(0, -24, 0, 24);
  grad.addColorStop(0, colorTop);
  grad.addColorStop(1, colorBottom);

  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.bezierCurveTo(10, -14, 18, -4, 18, 7);
  ctx.bezierCurveTo(18, 17, 10, 24, 0, 24);
  ctx.bezierCurveTo(-10, 24, -18, 17, -18, 7);
  ctx.bezierCurveTo(-18, -1, -13, -7, -9, -11);
  ctx.bezierCurveTo(-9, -6, -6, -4, -4, -5);
  ctx.bezierCurveTo(-7, -12, -4, -19, 0, -24);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner bright core
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.bezierCurveTo(5, 5, 8, 10, 8, 14);
  ctx.bezierCurveTo(8, 19, 4.5, 22, 0, 22);
  ctx.bezierCurveTo(-4.5, 22, -8, 19, -8, 14);
  ctx.bezierCurveTo(-8, 10, -4, 6, 0, 1);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 245, 210, 0.72)';
  ctx.fill();

  ctx.restore();
}

/** Crisp vector heart icon for Heart Rate */
function drawHeartIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color = '#FF3B5C'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 36;
  ctx.scale(s, s);

  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.bezierCurveTo(-16, 4, -18, -10, -9, -14);
  ctx.bezierCurveTo(-4, -16, 0, -12, 0, -8);
  ctx.bezierCurveTo(0, -12, 4, -16, 9, -14);
  ctx.bezierCurveTo(18, -10, 16, 4, 0, 14);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** Crisp vector stopwatch icon for Duration */
function drawStopwatchIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color = '#34D399'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const r = size * 0.42;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.11);
  ctx.lineCap = 'round';

  // Top crown
  ctx.beginPath();
  ctx.moveTo(-r * 0.35, -r * 1.25);
  ctx.lineTo(r * 0.35, -r * 1.25);
  ctx.stroke();

  // Circle body
  ctx.beginPath();
  ctx.arc(0, r * 0.08, r, 0, Math.PI * 2);
  ctx.stroke();

  // Hand
  ctx.beginPath();
  ctx.moveTo(0, r * 0.08);
  ctx.lineTo(r * 0.42, -r * 0.25);
  ctx.stroke();
  ctx.restore();
}

/** Progress ring helper (Apple Fitness style) */
function drawProgressRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  lineWidth: number,
  progress: number,
  trackColor: string,
  ringColor: string
): void {
  const clamped = Math.max(0.06, Math.min(1, progress));
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = trackColor;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + clamped * Math.PI * 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, endAngle);
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

/** Dark Ambient-Glow Card background helper (matching Style 2 reference) */
function drawAmbientDarkCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  glowColor: string,
  glowX: number,
  glowY: number,
  glowRadius: number,
  radius = 44
): void {
  ctx.save();
  roundRectPath(ctx, 0, 0, w, h, radius);
  ctx.clip();

  // Deep obsidian base
  ctx.fillStyle = '#0D0E14';
  ctx.fillRect(0, 0, w, h);

  // Ambient radial color glow
  const grad = ctx.createRadialGradient(glowX, glowY, 10, glowX, glowY, glowRadius);
  grad.addColorStop(0, hexToRgba(glowColor, 0.72));
  grad.addColorStop(0.45, hexToRgba(glowColor, 0.26));
  grad.addColorStop(1, 'rgba(13, 14, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle inner sheen
  const topSheen = ctx.createLinearGradient(0, 0, 0, h * 0.35);
  topSheen.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  topSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topSheen;
  ctx.fillRect(0, 0, w, h * 0.35);

  ctx.restore();

  // Crisp luminous border
  ctx.save();
  roundRectPath(ctx, 1, 1, w - 2, h - 2, radius - 1);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// TEMPLATE 14: Rounded Fitness Card (Light Apple Health / Dark Liquid Glass)
// ============================================================================
const CARD_W = 680;
const CARD_H = 540;

export const fitnessCardTemplate: TemplateDefinition = {
  id: 'fitness-card',
  name: 'Fitness Card',
  thaiName: 'การ์ดสุขภาพ (Card)',
  description: 'Rounded Apple Health style Badminton card with Calories, HR & Activity rings',
  bestFor: 'Clean rounded card overlay',
  logicalWidth: CARD_W,
  logicalHeight: CARD_H,
  measureHeight(): number {
    return CARD_H;
  },
  draw(
    ctx: CanvasRenderingContext2D,
    state: OverlayState,
    opts?: DrawContextOptions
  ): { width: number; height: number } {
    const f = getFitness(state);
    const isLightCard = state.style.themeMode === 'black';

    ctx.save();

    // Frosted or clean white card
    drawFrostedRect(ctx, 0, 0, CARD_W, CARD_H, {
      radius: 44,
      fillColor: isLightCard ? 'rgba(255, 255, 255, 0.94)' : 'rgba(18, 22, 34, 0.78)',
      transparentFillColor: isLightCard ? 'rgba(255, 255, 255, 0.96)' : 'rgba(18, 22, 34, 0.88)',
      borderColor: isLightCard ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.24)',
      borderWidth: 2,
      highlightColor: isLightCard ? 'rgba(255, 255, 255, 0.8)' : 'rgba(255, 255, 255, 0.18)',
      blurPx: 20,
      drawOpts: opts,
      templateLogicalSize: { width: CARD_W, height: CARD_H },
    });

    const pad = 44;
    const primaryText = isLightCard ? '#0F172A' : '#FFFFFF';
    const mutedText = isLightCard ? '#64748B' : 'rgba(255, 255, 255, 0.65)';
    const dividerColor = isLightCard ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.14)';

    // Top Activity Pill
    const pillText = `ACTIVITY • ${f.activityLabel.toUpperCase()}`;
    ctx.font = uiFont(18, 700);
    const pillTextW = ctx.measureText(pillText).width;
    const pillW = Math.min(CARD_W - pad * 2, pillTextW + 58);
    const pillH = 38;
    drawPill(ctx, pad, 38, pillW, pillH, {
      fill: isLightCard ? 'rgba(124, 77, 255, 0.10)' : 'rgba(124, 77, 255, 0.30)',
      stroke: isLightCard ? 'rgba(124, 77, 255, 0.24)' : 'rgba(196, 181, 253, 0.45)',
      lineWidth: 1.5,
      radius: 19,
    });
    drawShuttlecockIcon(
      ctx,
      pad + 22,
      38 + pillH / 2,
      16,
      isLightCard ? '#6D28D9' : '#DDD6FE'
    );
    ctx.fillStyle = isLightCard ? '#5B21B6' : '#EDE9FE';
    ctx.font = uiFont(17, 700);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, pad + 38, 38 + pillH / 2 + 1);

    // Hero Calories Row
    const heroY = 148;
    const calStr = f.caloriesKcal.toLocaleString('en-US');
    ctx.fillStyle = primaryText;
    ctx.font = displayFont(96, 800);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(calStr, pad, heroY + 26);
    const calW = ctx.measureText(calStr).width;

    ctx.fillStyle = mutedText;
    ctx.font = uiFont(34, 600);
    ctx.fillText('kcal', pad + calW + 12, heroY + 22);

    // Glowing Flame Icon on right
    drawFlameIcon(ctx, CARD_W - pad - 44, heroY - 6, 86, '#FFB347', '#FF5722');

    // Subtitle
    const subParts = [
      `Duration: ${f.durationMin} min`,
      f.venueTag ? f.venueTag : '',
    ].filter(Boolean);
    ctx.fillStyle = mutedText;
    ctx.font = uiFont(22, 500);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(subParts.join(' • '), pad, heroY + 46);

    // Divider
    drawHairline(ctx, pad, 266, CARD_W - pad, 266, dividerColor, 1.5);

    // 3 Bottom Apple Fitness Progress Rings
    const colW = (CARD_W - pad * 2) / 3;
    const ringY = 342;
    const ringR = 42;
    const ringTrack = isLightCard ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.12)';

    const rings = [
      {
        label: 'Avg HR',
        value: `${f.avgHrBpm} bpm`,
        progress: Math.min(1, f.avgHrBpm / 200),
        color: '#FF3B5C',
        icon: 'heart' as const,
      },
      {
        label: 'Max HR',
        value: `${f.maxHrBpm} bpm`,
        progress: Math.min(1, f.maxHrBpm / 210),
        color: '#8B5CF6',
        icon: 'pulse' as const,
      },
      {
        label: 'Active',
        value: `${f.durationMin} min`,
        progress: Math.min(1, f.durationMin / 90),
        color: '#10B981',
        icon: 'watch' as const,
      },
    ];

    rings.forEach((item, idx) => {
      const cx = pad + colW * idx + colW / 2;
      drawProgressRing(ctx, cx, ringY, ringR, 11, item.progress, ringTrack, item.color);

      if (item.icon === 'heart') {
        drawHeartIcon(ctx, cx, ringY + 1, 24, item.color);
      } else if (item.icon === 'pulse') {
        drawFlameIcon(ctx, cx, ringY, 24, '#C4B5FD', '#7C3AED');
      } else {
        drawStopwatchIcon(ctx, cx, ringY, 24, item.color);
      }

      ctx.fillStyle = mutedText;
      ctx.font = uiFont(20, 600);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(item.label, cx, ringY + ringR + 22);

      ctx.fillStyle = primaryText;
      ctx.font = displayFont(32, 700);
      ctx.fillText(item.value, cx, ringY + ringR + 50);
    });

    ctx.restore();
    return { width: CARD_W, height: CARD_H };
  },
};

// ============================================================================
// TEMPLATE 15: Dark Ambient Heart Rate Card (Modular)
// ============================================================================
const MOD_W = 440;
const MOD_H = 520;

export const fitnessHrTemplate: TemplateDefinition = {
  id: 'fitness-hr',
  name: 'Heart Rate Card',
  thaiName: 'การ์ด Heart Rate',
  description: 'Dark ambient crimson-glow Heart Rate widget with pulse wave',
  bestFor: 'Modular corner fitness card',
  logicalWidth: MOD_W,
  logicalHeight: MOD_H,
  measureHeight(): number {
    return MOD_H;
  },
  draw(ctx: CanvasRenderingContext2D, state: OverlayState): { width: number; height: number } {
    const f = getFitness(state);
    ctx.save();

    drawAmbientDarkCard(ctx, MOD_W, MOD_H, '#E11D48', MOD_W * 0.72, 40, MOD_W * 0.95);

    const pad = 36;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.font = uiFont(28, 600);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Heart Rate', pad, 38);

    // Big BPM number
    const bpmText = `${f.avgHrBpm}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = displayFont(104, 800);
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(bpmText, pad, 178);
    const bpmW = ctx.measureText(bpmText).width;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = uiFont(28, 500);
    ctx.fillText('bpm', pad + bpmW + 10, 174);

    // Intertwined glowing crimson pulse wave ribbons
    const waveMidY = 326;
    const waveLeft = pad - 4;
    const waveRight = MOD_W - pad + 4;
    const waveW = waveRight - waveLeft;
    const drawWave = (phase: number, amp: number, alpha: number, width: number) => {
      ctx.save();
      ctx.beginPath();
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = waveLeft + t * waveW;
        const env = Math.sin(t * Math.PI);
        const y = waveMidY + Math.sin(t * Math.PI * 4.5 + phase) * amp * (0.35 + 0.65 * env);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(255, 78, 108, ${alpha})`;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(255, 59, 92, 0.65)';
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.restore();
    };

    drawWave(0, 56, 0.88, 6.5);
    drawWave(Math.PI, 56, 0.55, 5.5);
    drawWave(Math.PI * 0.5, 38, 0.28, 4);

    // Bottom Max HR line
    drawHeartIcon(ctx, pad + 12, MOD_H - 52, 22, '#FF4D6D');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.font = uiFont(23, 500);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Max : ${f.maxHrBpm} bpm`, pad + 32, MOD_H - 51);

    ctx.restore();
    return { width: MOD_W, height: MOD_H };
  },
};

// ============================================================================
// TEMPLATE 16: Dark Ambient Calories Card (Modular)
// ============================================================================
export const fitnessCalTemplate: TemplateDefinition = {
  id: 'fitness-cal',
  name: 'Calories Card',
  thaiName: 'การ์ด Calories',
  description: 'Dark ambient amber-glow Calories widget with circular gauge',
  bestFor: 'Modular corner fitness card',
  logicalWidth: MOD_W,
  logicalHeight: MOD_H,
  measureHeight(): number {
    return MOD_H;
  },
  draw(ctx: CanvasRenderingContext2D, state: OverlayState): { width: number; height: number } {
    const f = getFitness(state);
    ctx.save();

    drawAmbientDarkCard(ctx, MOD_W, MOD_H, '#F97316', MOD_W * 0.28, MOD_H * 0.85, MOD_W * 0.95);

    const pad = 36;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.font = uiFont(28, 600);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Calories', pad, 38);

    // Glowing Circular Progress Ring
    const cx = MOD_W / 2;
    const cy = 246;
    const r = 112;
    const progress = Math.max(0.1, Math.min(1, f.caloriesKcal / Math.max(100, f.calorieGoalKcal)));

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 22;
    ctx.stroke();

    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + progress * Math.PI * 2;
    const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    ringGrad.addColorStop(0, '#FDBA74');
    ringGrad.addColorStop(1, '#EA580C');
    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle, endAngle);
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(249, 115, 22, 0.55)';
    ctx.shadowBlur = 16;
    ctx.stroke();

    // Glowing white dot indicator at arc tip
    const dotX = cx + Math.cos(endAngle) * r;
    const dotY = cy + Math.sin(endAngle) * r;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#EA580C';
    ctx.stroke();
    ctx.restore();

    // Center value
    ctx.fillStyle = '#FFFFFF';
    ctx.font = displayFont(76, 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f.caloriesKcal.toLocaleString('en-US'), cx, cy - 8);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.font = uiFont(22, 600);
    ctx.fillText('kcal', cx, cy + 40);

    // Bottom 2-column stats
    const botLabelY = MOD_H - 84;
    const botValY = MOD_H - 54;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = uiFont(17, 700);
    ctx.fillText('ACTIVE', pad, botLabelY);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = displayFont(32, 700);
    ctx.fillText(`${f.durationMin} MIN`, pad, botValY);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = uiFont(17, 700);
    ctx.fillText('GOAL', MOD_W - pad, botLabelY);
    ctx.fillStyle = '#FDBA74';
    ctx.font = displayFont(32, 700);
    ctx.fillText(`${f.calorieGoalKcal}`, MOD_W - pad, botValY);

    ctx.restore();
    return { width: MOD_W, height: MOD_H };
  },
};

// ============================================================================
// TEMPLATE 17: Dark Ambient Activity = Badminton Card (Modular)
// ============================================================================
export const fitnessActivityTemplate: TemplateDefinition = {
  id: 'fitness-activity',
  name: 'Activity Card',
  thaiName: 'การ์ด Activity',
  description: 'Dark ambient CMU purple-glow Activity = Badminton widget',
  bestFor: 'Modular corner fitness card',
  logicalWidth: MOD_W,
  logicalHeight: MOD_H,
  measureHeight(): number {
    return MOD_H;
  },
  draw(ctx: CanvasRenderingContext2D, state: OverlayState): { width: number; height: number } {
    const f = getFitness(state);
    ctx.save();

    drawAmbientDarkCard(ctx, MOD_W, MOD_H, '#7C3AED', MOD_W * 0.5, 30, MOD_W * 0.98);

    const cx = MOD_W / 2;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.font = uiFont(28, 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('Activity', cx, 42);

    // Big crisp white shuttlecock emblem
    drawShuttlecockIcon(ctx, cx, 198, 92, '#FFFFFF');

    // Bold BADMINTON title
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'top';
    drawFittedText(
      ctx,
      f.activityLabel.toUpperCase(),
      cx,
      274,
      MOD_W - 56,
      62,
      34,
      (s) => displayFont(s, 800),
      'center'
    );

    // Sub-stats line (HR • KCAL)
    ctx.fillStyle = 'rgba(233, 213, 255, 0.82)';
    ctx.font = uiFont(22, 600);
    ctx.fillText(`${f.avgHrBpm} BPM  •  ${f.caloriesKcal} KCAL`, cx, 352);

    // Sleek white pill badge at bottom (like Hiking reference's white pill)
    const pillW = MOD_W - 72;
    const pillH = 62;
    const pillX = 36;
    const pillY = MOD_H - 94;
    drawPill(ctx, pillX, pillY, pillW, pillH, {
      fill: '#FFFFFF',
      radius: 31,
    });

    const pillLabel = f.venueTag
      ? `${f.venueTag.toUpperCase()} • ${f.durationMin} MIN`
      : `${f.durationMin} MIN`;
    ctx.fillStyle = '#1E1640';
    ctx.textBaseline = 'middle';
    drawFittedText(
      ctx,
      pillLabel,
      cx,
      pillY + pillH / 2 + 1,
      pillW - 36,
      24,
      16,
      (s) => uiFont(s, 700),
      'center'
    );

    ctx.restore();
    return { width: MOD_W, height: MOD_H };
  },
};

// ============================================================================
// TEMPLATE 18: Frameless Text-Only Fitness Overlay (Zero Card Box)
// ============================================================================
const TEXT_W = 860;
const TEXT_H = 196;

export const fitnessTextTemplate: TemplateDefinition = {
  id: 'fitness-text',
  name: 'Fitness Text',
  thaiName: 'สถิติลอย (ไม่มีการ์ด)',
  description: 'Frameless Strava-style floating Heart Rate, Calories & Badminton text',
  bestFor: 'Minimal transparent layer with scoreboard',
  logicalWidth: TEXT_W,
  logicalHeight: TEXT_H,
  measureHeight(): number {
    return TEXT_H;
  },
  draw(ctx: CanvasRenderingContext2D, state: OverlayState): { width: number; height: number } {
    const f = getFitness(state);
    const colors = resolveThemeColors(state.style, state.match);

    ctx.save();

    withDropShadow(
      ctx,
      state.style.dropShadow,
      () => {
        // Top row: Shuttlecock + ACTIVITY • BADMINTON
        drawShuttlecockIcon(ctx, 22, 24, 24, colors.accent);
        ctx.fillStyle = colors.secondary;
        ctx.font = uiFont(22, 700);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`ACTIVITY • ${f.activityLabel.toUpperCase()}`, 48, 25);

        // Subtle horizontal rule
        drawHairline(ctx, 6, 52, TEXT_W - 6, 52, colors.hairline, 1.5);

        // 3-column frameless telemetry row
        const cols = [
          {
            value: `${f.avgHrBpm}`,
            unit: 'BPM',
            label: 'AVG HR',
            icon: 'heart' as const,
            color: '#FF3B5C',
          },
          {
            value: `${f.caloriesKcal}`,
            unit: 'KCAL',
            label: 'CALORIES',
            icon: 'flame' as const,
            color: '#FF7A18',
          },
          {
            value: `${f.durationMin}`,
            unit: 'MIN',
            label: 'DURATION',
            icon: 'watch' as const,
            color: '#34D399',
          },
        ];

        const colW = TEXT_W / 3;
        cols.forEach((col, idx) => {
          const x0 = idx * colW + 18;
          if (idx > 0) {
            drawHairline(ctx, idx * colW, 74, idx * colW, 174, colors.hairline, 1.5);
          }

          // Icon
          if (col.icon === 'heart') {
            drawHeartIcon(ctx, x0 + 18, 110, 30, col.color);
          } else if (col.icon === 'flame') {
            drawFlameIcon(ctx, x0 + 18, 108, 34, '#FFB347', '#FF5722');
          } else {
            drawStopwatchIcon(ctx, x0 + 18, 110, 30, col.color);
          }

          // Value + Unit
          ctx.fillStyle = colors.primary;
          ctx.font = displayFont(72, 800);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(col.value, x0 + 46, 134);
          const valW = ctx.measureText(col.value).width;

          ctx.fillStyle = colors.secondary;
          ctx.font = uiFont(22, 700);
          ctx.fillText(col.unit, x0 + 54 + valW, 130);

          // Sub-label
          ctx.fillStyle = colors.muted;
          ctx.font = uiFont(18, 600);
          ctx.textBaseline = 'top';
          ctx.fillText(col.label, x0 + 46, 146);
        });
      },
      { color: colors.shadowColor, blur: 12, offsetY: 3 }
    );

    ctx.restore();
    return { width: TEXT_W, height: TEXT_H };
  },
};
