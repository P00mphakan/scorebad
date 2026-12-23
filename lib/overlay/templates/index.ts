import type { OverlayState, TemplateId } from '../types';
import type { DrawContextOptions, TemplateDefinition } from './helpers';

import { stravaMinimalTemplate } from './stravaMinimal';
import { bwfBroadcastTemplate } from './bwfBroadcast';
import { editorialInkTemplate } from './editorialInk';
import { liquidGlassTemplate } from './liquidGlass';
import { kineticPosterTemplate } from './kineticPoster';
import { verticalRailTemplate } from './verticalRail';
import { matchTicketTemplate } from './matchTicket';
import { cornerStampTemplate } from './cornerStamp';
import { bwfTourTemplate } from './bwfTour';
import { podiumGlassTemplate } from './podiumGlass';
import {
  medalGoldTemplate,
  medalSilverTemplate,
  medalBronzeTemplate,
} from './medalStickers';

export type { DrawContextOptions, TemplateDefinition } from './helpers';

export const TEMPLATES: TemplateDefinition[] = [
  stravaMinimalTemplate,
  bwfBroadcastTemplate,
  editorialInkTemplate,
  liquidGlassTemplate,
  kineticPosterTemplate,
  verticalRailTemplate,
  matchTicketTemplate,
  cornerStampTemplate,
  bwfTourTemplate,
  podiumGlassTemplate,
  medalGoldTemplate,
  medalSilverTemplate,
  medalBronzeTemplate,
];

export const TEMPLATE_MAP: Record<TemplateId, TemplateDefinition> = {
  'strava-minimal': stravaMinimalTemplate,
  'bwf-broadcast': bwfBroadcastTemplate,
  'editorial-ink': editorialInkTemplate,
  'liquid-glass': liquidGlassTemplate,
  'kinetic-poster': kineticPosterTemplate,
  'vertical-rail': verticalRailTemplate,
  'match-ticket': matchTicketTemplate,
  'corner-stamp': cornerStampTemplate,
  'bwf-tour': bwfTourTemplate,
  'podium-glass': podiumGlassTemplate,
  'medal-gold': medalGoldTemplate,
  'medal-silver': medalSilverTemplate,
  'medal-bronze': medalBronzeTemplate,
};

export function getTemplate(id: TemplateId): TemplateDefinition {
  return TEMPLATE_MAP[id] ?? stravaMinimalTemplate;
}

export function measureTemplate(
  id: TemplateId,
  state: OverlayState
): { width: number; height: number } {
  const tpl = getTemplate(id);
  const height = tpl.measureHeight ? tpl.measureHeight(state) : tpl.logicalHeight;
  return {
    width: tpl.logicalWidth,
    height: Math.max(40, Math.round(height)),
  };
}

export function drawTemplate(
  ctx: CanvasRenderingContext2D,
  id: TemplateId,
  state: OverlayState,
  opts?: DrawContextOptions
): { width: number; height: number } {
  const tpl = getTemplate(id);
  return tpl.draw(ctx, state, opts);
}
