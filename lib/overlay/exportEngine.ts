import type {
  CategoryPodium,
  MatchOverlayData,
  OverlayLayer,
  OverlayState,
  ThemeMode,
} from './types';
import { drawTemplate, measureTemplate } from './templates';

export interface OverlayPlacement {
  scale: number;
  logicalWidth: number;
  logicalHeight: number;
  drawWidth: number;
  drawHeight: number;
  originX: number;
  originY: number;
  centerX: number;
  centerY: number;
}

const LOGICAL_REFERENCE_SIZE = 1080;
const STICKER_LOGICAL_PADDING = 36;
const MAX_STICKER_CANVAS_EDGE = 2048;
const MOBILE_MAX_PIXELS = 16_000_000;
const DESKTOP_MAX_PIXELS = 64_000_000;

export interface CompositeExportOptions {
  maxPixels?: number;
  maxEdge?: number;
  orgLogos?: Record<string, HTMLImageElement>;
}

export interface StickerExportOptions {
  targetWidth?: number;
  orgLogos?: Record<string, HTMLImageElement>;
}

/**
 * Computes the aspect-ratio-locked placement of an overlay on a target canvas.
 * Shared between live preview (CanvasStage) and full-resolution export so
 * WYSIWYG positioning and scaling match 1:1.
 */
export function computeOverlayPlacement(
  canvasWidth: number,
  canvasHeight: number,
  state: OverlayState
): OverlayPlacement {
  const measured = measureTemplate(state.templateId, state);
  const rawScale =
    typeof state.transform?.scale === 'number' && state.transform.scale > 0
      ? state.transform.scale
      : state.style.scale || 1;
  const clampedUserScale = Math.max(0.4, Math.min(1.5, rawScale));

  const baseScale = Math.min(canvasWidth, canvasHeight) / LOGICAL_REFERENCE_SIZE;
  const scale = baseScale * clampedUserScale;

  const drawWidth = measured.width * scale;
  const drawHeight = measured.height * scale;

  const normX = typeof state.transform?.x === 'number' ? state.transform.x : 0.5;
  const normY = typeof state.transform?.y === 'number' ? state.transform.y : 0.78;

  const centerX = normX * canvasWidth;
  const centerY = normY * canvasHeight;

  return {
    scale,
    logicalWidth: measured.width,
    logicalHeight: measured.height,
    drawWidth,
    drawHeight,
    originX: centerX - drawWidth / 2,
    originY: centerY - drawHeight / 2,
    centerX,
    centerY,
  };
}

/**
 * Draws a smooth, non-boxy edge gradient scrim behind the graphic overlay
 * to boost text legibility over busy court photos.
 *
 * @param scrimOpacity Percentage from 0 to 60 (or up to 100)
 * @param anchorY Normalized vertical position of the overlay (0 = top, 1 = bottom)
 */
export function drawEdgeScrim(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scrimOpacity: number,
  themeMode: ThemeMode,
  anchorY: number
): void {
  if (!scrimOpacity || scrimOpacity <= 0) return;

  const alpha = Math.max(0, Math.min(0.85, scrimOpacity / 100));
  const rgb = themeMode === 'black' ? '255, 255, 255' : '10, 14, 22';
  const y = Math.max(0, Math.min(1, anchorY));

  ctx.save();

  if (y <= 0.35) {
    // Top-anchored soft scrim
    const endY = height * 0.6;
    const grad = ctx.createLinearGradient(0, 0, 0, endY);
    grad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(${rgb}, ${(alpha * 0.45).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, endY);
  } else if (y >= 0.65) {
    // Bottom-anchored soft scrim
    const startY = height * 0.4;
    const grad = ctx.createLinearGradient(0, height, 0, startY);
    grad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(${rgb}, ${(alpha * 0.45).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, startY, width, height - startY);
  } else {
    // Center-anchored soft vertical feather band
    const bandCenterY = y * height;
    const bandHalf = height * 0.42;
    const topY = Math.max(0, bandCenterY - bandHalf);
    const botY = Math.min(height, bandCenterY + bandHalf);
    const grad = ctx.createLinearGradient(0, topY, 0, botY);
    grad.addColorStop(0, `rgba(${rgb}, 0)`);
    grad.addColorStop(0.5, `rgba(${rgb}, ${(alpha * 0.85).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, topY, width, botY - topY);
  }

  ctx.restore();
}

function getSourceDimensions(photo: HTMLImageElement | HTMLCanvasElement): {
  width: number;
  height: number;
} {
  if ('naturalWidth' in photo) {
    return {
      width: photo.naturalWidth || photo.width || 1080,
      height: photo.naturalHeight || photo.height || 1350,
    };
  }
  return {
    width: photo.width || 1080,
    height: photo.height || 1350,
  };
}

export function layerToOverlayState(
  layer: OverlayLayer,
  match: MatchOverlayData,
  podium?: CategoryPodium | null
): OverlayState {
  return {
    templateId: layer.templateId,
    match,
    visibility: layer.visibility,
    style: layer.style,
    transform: layer.transform,
    podium: podium ?? null,
  };
}

/**
 * Multi-layer full-resolution composite export: renders original photo + edge scrim
 * + EVERY visible layer in Z-order at its exact normalized (x, y, scale).
 */
export function renderMultiLayerCompositeCanvas(
  photo: HTMLImageElement | HTMLCanvasElement,
  match: MatchOverlayData,
  podium: CategoryPodium | null | undefined,
  layers: OverlayLayer[],
  optionsOrMaxEdge?: number | CompositeExportOptions
): HTMLCanvasElement {
  const { width: srcW, height: srcH } = getSourceDimensions(photo);

  let orgLogos: Record<string, HTMLImageElement> | undefined;
  let explicitMaxEdge: number | undefined;
  let maxPixels: number;

  if (typeof optionsOrMaxEdge === 'number') {
    explicitMaxEdge = Math.max(256, optionsOrMaxEdge);
    maxPixels = isMobileOrTabletDevice() ? MOBILE_MAX_PIXELS : DESKTOP_MAX_PIXELS;
  } else {
    orgLogos = optionsOrMaxEdge?.orgLogos;
    explicitMaxEdge = optionsOrMaxEdge?.maxEdge;
    maxPixels =
      optionsOrMaxEdge?.maxPixels ??
      (isMobileOrTabletDevice() ? MOBILE_MAX_PIXELS : DESKTOP_MAX_PIXELS);
  }

  let scale = 1;
  if (explicitMaxEdge && Math.max(srcW, srcH) > explicitMaxEdge) {
    scale = Math.min(scale, explicitMaxEdge / Math.max(srcW, srcH, 1));
  }
  const totalPixels = srcW * srcH;
  if (totalPixels > maxPixels && totalPixels > 0) {
    scale = Math.min(scale, Math.sqrt(maxPixels / totalPixels));
  }

  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, outW, outH);

  const visibleLayers = layers.filter((l) => l.visible);
  for (const layer of visibleLayers) {
    if (layer.style.edgeScrim > 0) {
      drawEdgeScrim(
        ctx,
        outW,
        outH,
        layer.style.edgeScrim,
        layer.style.themeMode,
        layer.transform.y
      );
    }
  }

  for (const layer of visibleLayers) {
    const layerState = layerToOverlayState(layer, match, podium);
    const placement = computeOverlayPlacement(outW, outH, layerState);
    ctx.save();
    ctx.translate(placement.originX, placement.originY);
    ctx.scale(placement.scale, placement.scale);
    drawTemplate(ctx, layerState.templateId, layerState, {
      isTransparentExport: false,
      backgroundCanvas: canvas,
      overlayRectInBg: {
        x: placement.originX,
        y: placement.originY,
        w: placement.drawWidth,
        h: placement.drawHeight,
      },
      orgLogos,
    });
    ctx.restore();
  }

  return canvas;
}

/**
 * Renders the full-resolution combined photo + edge scrim + vector overlay
 * preserving 100% original photo dimensions by default, with only a mobile
 * Safari memory-safety pixel-area guard (~16MP on mobile/tablet, 64MP on desktop).
 */
export function renderCompositeCanvas(
  photo: HTMLImageElement | HTMLCanvasElement,
  state: OverlayState,
  optionsOrMaxEdge?: number | CompositeExportOptions
): HTMLCanvasElement {
  const { width: srcW, height: srcH } = getSourceDimensions(photo);

  let orgLogos: Record<string, HTMLImageElement> | undefined;
  let explicitMaxEdge: number | undefined;
  let maxPixels: number;

  if (typeof optionsOrMaxEdge === 'number') {
    explicitMaxEdge = Math.max(256, optionsOrMaxEdge);
    maxPixels = isMobileOrTabletDevice() ? MOBILE_MAX_PIXELS : DESKTOP_MAX_PIXELS;
  } else {
    orgLogos = optionsOrMaxEdge?.orgLogos;
    explicitMaxEdge = optionsOrMaxEdge?.maxEdge;
    maxPixels =
      optionsOrMaxEdge?.maxPixels ??
      (isMobileOrTabletDevice() ? MOBILE_MAX_PIXELS : DESKTOP_MAX_PIXELS);
  }

  let scale = 1;
  if (explicitMaxEdge && Math.max(srcW, srcH) > explicitMaxEdge) {
    scale = Math.min(scale, explicitMaxEdge / Math.max(srcW, srcH, 1));
  }
  const totalPixels = srcW * srcH;
  if (totalPixels > maxPixels && totalPixels > 0) {
    scale = Math.min(scale, Math.sqrt(maxPixels / totalPixels));
  }

  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Draw original photo at full aspect-ratio-preserved dimensions
  ctx.drawImage(photo, 0, 0, outW, outH);

  // 2. Draw subtle edge scrim behind graphic
  drawEdgeScrim(
    ctx,
    outW,
    outH,
    state.style.edgeScrim,
    state.style.themeMode,
    state.transform.y
  );

  // 3. Draw vector graphic overlay at exact uniform scale (scaleX === scaleY)
  const placement = computeOverlayPlacement(outW, outH, state);

  ctx.save();
  ctx.translate(placement.originX, placement.originY);
  ctx.scale(placement.scale, placement.scale);
  drawTemplate(ctx, state.templateId, state, {
    isTransparentExport: false,
    backgroundCanvas: canvas,
    overlayRectInBg: {
      x: placement.originX,
      y: placement.originY,
      w: placement.drawWidth,
      h: placement.drawHeight,
    },
    orgLogos,
  });
  ctx.restore();

  return canvas;
}

/**
 * Renders ONLY the graphic overlay onto a 100% transparent alpha canvas,
 * cropped tightly to its dynamic bounding box + 36px logical safe padding
 * at high resolution for IG Stories, TikTok, or Reels stickers.
 */
export function renderTransparentStickerCanvas(
  state: OverlayState,
  targetWidthOrOpts: number | StickerExportOptions = 1600,
  orgLogosArg?: Record<string, HTMLImageElement>
): HTMLCanvasElement {
  const targetWidth =
    typeof targetWidthOrOpts === 'number'
      ? targetWidthOrOpts
      : targetWidthOrOpts.targetWidth ?? 1600;
  const orgLogos =
    typeof targetWidthOrOpts === 'number'
      ? orgLogosArg
      : targetWidthOrOpts.orgLogos ?? orgLogosArg;

  const measured = measureTemplate(state.templateId, state);
  const pad = STICKER_LOGICAL_PADDING;
  const logicalW = Math.max(64, measured.width + pad * 2);
  const logicalH = Math.max(64, measured.height + pad * 2);

  const safeTarget = Math.max(512, Math.min(MAX_STICKER_CANVAS_EDGE, targetWidth));
  const maxLogical = Math.max(logicalW, logicalH, 1);
  const pixelScale = Math.min(2.25, Math.max(1, safeTarget / maxLogical));

  const outW = Math.min(MAX_STICKER_CANVAS_EDGE, Math.max(1, Math.ceil(logicalW * pixelScale)));
  const outH = Math.min(MAX_STICKER_CANVAS_EDGE, Math.max(1, Math.ceil(logicalH * pixelScale)));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.save();
  ctx.scale(pixelScale, pixelScale);
  ctx.translate(pad, pad);
  drawTemplate(ctx, state.templateId, state, {
    isTransparentExport: true,
    backgroundCanvas: null,
    orgLogos,
  });
  ctx.restore();

  return canvas;
}

/**
 * Converts a Canvas element to a Blob with a safe dataURL fallback.
 */
export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: 'image/png' | 'image/jpeg' = 'image/png',
  quality: number = 0.94
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
            return;
          }
          try {
            resolve(dataUrlToBlob(canvas.toDataURL(type, quality)));
          } catch (err) {
            reject(err);
          }
        },
        type,
        quality
      );
      return;
    }

    try {
      resolve(dataUrlToBlob(canvas.toDataURL(type, quality)));
    } catch (err) {
      reject(err);
    }
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function isMobileOrTabletDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
  if (
    /Macintosh/i.test(ua) &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1
  ) {
    return true;
  }
  return false;
}

export function canUseMobileShare(file: File): boolean {
  if (!isMobileOrTabletDevice()) return false;
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare === 'function') {
    try {
      return navigator.canShare({ files: [file] });
    } catch {
      return false;
    }
  }
  return true;
}

export function triggerDirectDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10000);
}

/**
 * - On Mobile/Tablet (iOS Safari / Android Chrome / iPadOS):
 *   Uses native Web Share API (`navigator.share({ files: [file] })`) directly on user tap
 *   so iOS shows "Save Image" to Apple Photos. If `navigator.share` is unavailable
 *   (e.g. LAN HTTP) or fails, returns `'longpress-required'` so the UI can present
 *   a full-resolution `<img>` long-press Save-to-Photos sheet instead of saving to Files.
 * - On Desktop (macOS/Windows/Linux):
 *   Always triggers a direct browser `<a download>` file download.
 */
export async function shareOrDownloadImage(
  blobOrFile: Blob | File,
  filename: string,
  _title: string = 'Badminton Match Result'
): Promise<'shared' | 'downloaded' | 'longpress-required' | 'cancelled'> {
  if (isMobileOrTabletDevice()) {
    const mimeType =
      blobOrFile.type ||
      (filename.endsWith('.jpg') || filename.endsWith('.jpeg')
        ? 'image/jpeg'
        : 'image/png');

    const file =
      typeof File !== 'undefined' && blobOrFile instanceof File
        ? blobOrFile
        : typeof File !== 'undefined'
          ? new File([blobOrFile], filename, { type: mimeType })
          : null;

    if (file && canUseMobileShare(file)) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return 'cancelled';
        }
        return 'longpress-required';
      }
    }

    return 'longpress-required';
  }

  triggerDirectDownload(blobOrFile, filename);
  return 'downloaded';
}
