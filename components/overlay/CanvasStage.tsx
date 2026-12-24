'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, RotateCcw, RefreshCcw, X } from 'lucide-react';
import type {
  OverlayLayer,
  OverlayState,
  OverlayTransform,
} from '@/lib/overlay/types';
import { drawTemplate } from '@/lib/overlay/templates';
import {
  computeOverlayPlacement,
  drawEdgeScrim,
  layerToOverlayState,
  type OverlayPlacement,
} from '@/lib/overlay/exportEngine';

interface CanvasStageProps {
  photo: HTMLImageElement | HTMLCanvasElement | null;
  hasUserPhoto: boolean;
  state: OverlayState;
  layers: OverlayLayer[];
  activeLayerId: string;
  fontsReady: number;
  orgLogos?: Record<string, HTMLImageElement>;
  onSelectLayer: (id: string) => void;
  onAddWidgetClick: () => void;
  onDeleteLayer: (id: string) => void;
  onResetActiveLayer: () => void;
  onResetAllLayers: () => void;
  onChangeTransform: (patch: Partial<OverlayTransform>) => void;
  onUploadClick: () => void;
}

interface SnapGuides {
  x: number | null;
  y: number | null;
}

type InteractionMode =
  | { kind: 'none' }
  | {
      kind: 'drag';
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startNormX: number;
      startNormY: number;
    }
  | {
      kind: 'resize';
      pointerId: number;
      startDist: number;
      startScale: number;
      centerClientX: number;
      centerClientY: number;
    }
  | {
      kind: 'pinch';
      startDist: number;
      startScale: number;
      startMidX: number;
      startMidY: number;
      startNormX: number;
      startNormY: number;
    };

const SNAP_X_TARGETS = [
  { pos: 0.5, threshold: 0.025 },
  { pos: 0.18, threshold: 0.02 },
  { pos: 0.82, threshold: 0.02 },
];

const SNAP_Y_TARGETS = [
  { pos: 0.5, threshold: 0.025 },
  { pos: 0.16, threshold: 0.02 },
  { pos: 0.84, threshold: 0.02 },
];

function getPhotoSize(photo: HTMLImageElement | HTMLCanvasElement | null): {
  w: number;
  h: number;
} {
  if (!photo) return { w: 1080, h: 1350 };
  if ('naturalWidth' in photo) {
    return {
      w: photo.naturalWidth || photo.width || 1080,
      h: photo.naturalHeight || photo.height || 1350,
    };
  }
  return { w: photo.width || 1080, h: photo.height || 1350 };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export default function CanvasStage({
  photo,
  hasUserPhoto,
  state,
  layers,
  activeLayerId,
  fontsReady,
  orgLogos,
  onSelectLayer,
  onAddWidgetClick,
  onDeleteLayer,
  onResetActiveLayer,
  onResetAllLayers,
  onChangeTransform,
  onUploadClick,
}: CanvasStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const placementRef = useRef<OverlayPlacement | null>(null);
  const layerPlacementsRef = useRef<Map<string, OverlayPlacement>>(new Map());

  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [selected, setSelected] = useState(true);
  const [guides, setGuides] = useState<SnapGuides>({ x: null, y: null });
  const [deleteBtnPos, setDeleteBtnPos] = useState<{ x: number; y: number } | null>(null);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const modeRef = useRef<InteractionMode>({ kind: 'none' });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({
        w: Math.max(0, rect.width - 20),
        h: Math.max(0, rect.height - 16),
      });
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const photoDims = getPhotoSize(photo);
  const photoAspect = photoDims.w / Math.max(1, photoDims.h);

  let displayW = 0;
  let displayH = 0;
  if (stageSize.w > 0 && stageSize.h > 0) {
    if (stageSize.w / stageSize.h > photoAspect) {
      displayH = Math.floor(stageSize.h);
      displayW = Math.floor(displayH * photoAspect);
    } else {
      displayW = Math.floor(stageSize.w);
      displayH = Math.floor(displayW / photoAspect);
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !photo || displayW <= 0 || displayH <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const backingW = Math.max(1, Math.round(displayW * dpr));
    const backingH = Math.max(1, Math.round(displayH * dpr));

    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, backingW, backingH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.drawImage(photo, 0, 0, backingW, backingH);

    const visibleLayers = layers.filter((l) => l.visible);
    for (const layer of visibleLayers) {
      if (layer.style.edgeScrim > 0) {
        drawEdgeScrim(
          ctx,
          backingW,
          backingH,
          layer.style.edgeScrim,
          layer.style.themeMode,
          layer.transform.y
        );
      }
    }

    const nextPlacements = new Map<string, OverlayPlacement>();
    let activeBackingPlacement: OverlayPlacement | null = null;

    for (const layer of visibleLayers) {
      const layerState = layerToOverlayState(layer, state.match, state.podium);
      const placement = computeOverlayPlacement(backingW, backingH, layerState);
      nextPlacements.set(layer.id, {
        ...placement,
        originX: placement.originX / dpr,
        originY: placement.originY / dpr,
        drawWidth: placement.drawWidth / dpr,
        drawHeight: placement.drawHeight / dpr,
        centerX: placement.centerX / dpr,
        centerY: placement.centerY / dpr,
      });

      if (layer.id === activeLayerId) {
        activeBackingPlacement = placement;
      }

      ctx.save();
      ctx.translate(placement.originX, placement.originY);
      ctx.scale(placement.scale, placement.scale);
      drawTemplate(ctx, layerState.templateId, layerState, {
        isTransparentExport: false,
        backgroundCanvas: canvas,
        orgLogos,
        overlayRectInBg: {
          x: placement.originX,
          y: placement.originY,
          w: placement.drawWidth,
          h: placement.drawHeight,
        },
      });
      ctx.restore();
    }

    layerPlacementsRef.current = nextPlacements;
    const activeCssPlacement = nextPlacements.get(activeLayerId) ?? null;
    placementRef.current = activeCssPlacement;

    if (selected && activeCssPlacement) {
      const padCss = 6;
      const dx = Math.min(
        displayW - 14,
        Math.max(14, activeCssPlacement.originX + activeCssPlacement.drawWidth + padCss)
      );
      const dy = Math.min(
        displayH - 14,
        Math.max(14, activeCssPlacement.originY - padCss)
      );
      setDeleteBtnPos({ x: dx, y: dy });
    } else {
      setDeleteBtnPos(null);
    }

    if (guides.x !== null || guides.y !== null) {
      ctx.save();
      ctx.strokeStyle = 'rgba(200, 255, 0, 0.9)';
      ctx.lineWidth = Math.max(1, Math.round(dpr));
      ctx.setLineDash([6 * dpr, 4 * dpr]);
      if (guides.x !== null) {
        const gx = Math.round(guides.x * backingW) + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, backingH);
        ctx.stroke();
      }
      if (guides.y !== null) {
        const gy = Math.round(guides.y * backingH) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(backingW, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (selected && activeBackingPlacement) {
      const pad = 6 * dpr;
      const bx = activeBackingPlacement.originX - pad;
      const by = activeBackingPlacement.originY - pad;
      const bw = activeBackingPlacement.drawWidth + pad * 2;
      const bh = activeBackingPlacement.drawHeight + pad * 2;

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.25 * dpr;
      ctx.setLineDash([5 * dpr, 4 * dpr]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.setLineDash([]);

      const r = 5.5 * dpr;
      // Top-Left, Bottom-Left, Bottom-Right resize dots (Top-Right has × delete button)
      const corners = [
        [bx, by],
        [bx, by + bh],
        [bx + bw, by + bh],
      ];
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 1.5 * dpr;
        ctx.strokeStyle = '#7E22CE';
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [photo, state, layers, activeLayerId, displayW, displayH, fontsReady, orgLogos, selected, guides]);

  const hitTestAnyLayer = (
    localX: number,
    localY: number
  ): { kind: 'corner' | 'body' | 'outside'; layerId?: string } => {
    // 1. Check active layer corner handles first
    const activeP = placementRef.current;
    if (selected && activeP) {
      const pad = 6;
      const bx = activeP.originX - pad;
      const by = activeP.originY - pad;
      const bw = activeP.drawWidth + pad * 2;
      const bh = activeP.drawHeight + pad * 2;
      const corners = [
        [bx, by],
        [bx, by + bh],
        [bx + bw, by + bh],
      ];
      for (const [cx, cy] of corners) {
        if (Math.hypot(localX - cx, localY - cy) <= 18) {
          return { kind: 'corner', layerId: activeLayerId };
        }
      }
    }

    // 2. Check all visible layers from top Z-order down
    const touchSlop = 14;
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      if (!layer.visible) continue;
      const p = layerPlacementsRef.current.get(layer.id);
      if (!p) continue;
      if (
        localX >= p.originX - touchSlop &&
        localX <= p.originX + p.drawWidth + touchSlop &&
        localY >= p.originY - touchSlop &&
        localY <= p.originY + p.drawHeight + touchSlop
      ) {
        return { kind: 'body', layerId: layer.id };
      }
    }

    return { kind: 'outside' };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(
        10,
        Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      );
      setSelected(true);
      modeRef.current = {
        kind: 'pinch',
        startDist: dist,
        startScale: state.transform.scale,
        startMidX: (pts[0].x + pts[1].x) / 2,
        startMidY: (pts[0].y + pts[1].y) / 2,
        startNormX: state.transform.x,
        startNormY: state.transform.y,
      };
      return;
    }

    if (pointersRef.current.size === 1) {
      const rect = canvas.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;
      const hit = hitTestAnyLayer(localX, localY);

      if (hit.kind === 'corner' && placementRef.current) {
        const centerClientX = rect.left + placementRef.current.centerX;
        const centerClientY = rect.top + placementRef.current.centerY;
        const startDist = Math.max(
          16,
          Math.hypot(e.clientX - centerClientX, e.clientY - centerClientY)
        );
        modeRef.current = {
          kind: 'resize',
          pointerId: e.pointerId,
          startDist,
          startScale: state.transform.scale,
          centerClientX,
          centerClientY,
        };
      } else if (hit.kind === 'body' && hit.layerId) {
        setSelected(true);
        const targetLayer =
          layers.find((l) => l.id === hit.layerId) ?? null;
        if (hit.layerId !== activeLayerId) {
          onSelectLayer(hit.layerId);
        }
        modeRef.current = {
          kind: 'drag',
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startNormX: targetLayer ? targetLayer.transform.x : state.transform.x,
          startNormY: targetLayer ? targetLayer.transform.y : state.transform.y,
        };
      } else {
        setSelected(false);
        modeRef.current = { kind: 'none' };
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const mode = modeRef.current;

    if (mode.kind === 'pinch' && pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(
        10,
        Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      );
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      const nextScale = clamp(mode.startScale * (dist / mode.startDist), 0.15, 3.5);
      const nextX = clamp(
        mode.startNormX + (midX - mode.startMidX) / rect.width,
        0.06,
        0.94
      );
      const nextY = clamp(
        mode.startNormY + (midY - mode.startMidY) / rect.height,
        0.06,
        0.94
      );

      onChangeTransform({
        x: nextX,
        y: nextY,
        scale: Number(nextScale.toFixed(3)),
      });
      return;
    }

    if (mode.kind === 'resize' && mode.pointerId === e.pointerId) {
      const currDist = Math.max(
        12,
        Math.hypot(
          e.clientX - mode.centerClientX,
          e.clientY - mode.centerClientY
        )
      );
      const nextScale = clamp(
        mode.startScale * (currDist / mode.startDist),
        0.15,
        3.5
      );
      onChangeTransform({ scale: Number(nextScale.toFixed(3)) });
      return;
    }

    if (mode.kind === 'drag' && mode.pointerId === e.pointerId) {
      const dx = (e.clientX - mode.startClientX) / rect.width;
      const dy = (e.clientY - mode.startClientY) / rect.height;

      let nextX = clamp(mode.startNormX + dx, 0.06, 0.94);
      let nextY = clamp(mode.startNormY + dy, 0.06, 0.94);

      let snappedX: number | null = null;
      let snappedY: number | null = null;

      for (const t of SNAP_X_TARGETS) {
        if (Math.abs(nextX - t.pos) <= t.threshold) {
          nextX = t.pos;
          snappedX = t.pos;
          break;
        }
      }
      for (const t of SNAP_Y_TARGETS) {
        if (Math.abs(nextY - t.pos) <= t.threshold) {
          nextY = t.pos;
          snappedY = t.pos;
          break;
        }
      }

      setGuides({ x: snappedX, y: snappedY });
      onChangeTransform({ x: nextX, y: nextY });
    }
  };

  const endPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2 && modeRef.current.kind === 'pinch') {
      modeRef.current = { kind: 'none' };
    }
    if (pointersRef.current.size === 0) {
      modeRef.current = { kind: 'none' };
      setGuides({ x: null, y: null });
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.06 : -0.06;
    const nextScale = clamp(state.transform.scale + delta, 0.15, 3.5);
    setSelected(true);
    onChangeTransform({ scale: Number(nextScale.toFixed(3)) });
  };

  return (
    <div
      ref={containerRef}
      onClick={(e) => {
        if (e.target === containerRef.current) setSelected(false);
      }}
      className="relative flex flex-1 min-h-0 w-full items-center justify-center overflow-hidden px-2.5 py-2"
    >
      <div
        className="relative overflow-hidden rounded-[22px] shadow-[0_18px_48px_rgba(30,22,64,0.18)] ring-1 ring-slate-300/80"
        style={{
          width: displayW > 0 ? `${displayW}px` : undefined,
          height: displayH > 0 ? `${displayH}px` : undefined,
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onWheel={handleWheel}
          className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
          style={{
            width: displayW > 0 ? `${displayW}px` : undefined,
            height: displayH > 0 ? `${displayH}px` : undefined,
          }}
        />

        {/* Top-Right Corner × Delete Button on Active Selected Widget */}
        {selected && deleteBtnPos && layers.length > 0 && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteLayer(activeLayerId);
            }}
            aria-label="ลบ Widget นี้"
            title="ลบ Widget นี้"
            style={{
              left: `${deleteBtnPos.x}px`,
              top: `${deleteBtnPos.y}px`,
            }}
            className="absolute z-20 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-rose-600 text-white shadow-[0_4px_12px_rgba(225,29,72,0.45)] transition active:scale-90 hover:bg-rose-700"
          >
            <X className="h-3.5 w-3.5" strokeWidth={3} />
          </button>
        )}

        {/* Subtle Upload CTA pill when viewing the built-in demo court */}
        {!hasUserPhoto && (
          <button
            type="button"
            onClick={onUploadClick}
            className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-white/30 bg-white/85 px-3 py-1.5 text-[11px] font-semibold text-purple-800 shadow-md backdrop-blur-md transition active:scale-95 hover:bg-white font-['Prompt',sans-serif]"
          >
            <ImagePlus className="h-3.5 w-3.5 text-purple-700" />
            <span>อัปโหลดรูปของคุณ</span>
          </button>
        )}

        {/* Top-Right Floating Widget Controls: Reset, Reset All, เพิ่ม widget */}
        <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1.5 font-['Prompt',sans-serif]">
          {layers.length > 0 && (
            <button
              type="button"
              onClick={onResetActiveLayer}
              title="รีเซ็ต Widget ที่เลือก"
              aria-label="รีเซ็ต Widget ที่เลือก"
              className="flex h-8 items-center gap-1 rounded-full border border-white/40 bg-white/90 px-2.5 text-[11px] font-semibold text-slate-700 shadow-[0_4px_14px_rgba(30,22,64,0.16)] backdrop-blur-md transition active:scale-95 hover:bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-700" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={onResetAllLayers}
            title="รีเซ็ตทั้งหมด (Reset All)"
            aria-label="รีเซ็ตทั้งหมด"
            className="flex h-8 items-center gap-1 rounded-full border border-white/40 bg-white/90 px-2.5 text-[11px] font-semibold text-rose-600 shadow-[0_4px_14px_rgba(30,22,64,0.16)] backdrop-blur-md transition active:scale-95 hover:bg-rose-50"
          >
            <RefreshCcw className="h-3.5 w-3.5 text-rose-600" />
            <span className="hidden sm:inline">Reset All</span>
          </button>

          <button
            type="button"
            onClick={onAddWidgetClick}
            aria-label="เพิ่ม widget"
            className="flex h-8 items-center gap-1.5 rounded-full border border-emerald-300/60 bg-white/95 px-3 text-[11px] font-bold text-slate-800 shadow-[0_6px_18px_rgba(30,22,64,0.2)] backdrop-blur-md transition active:scale-95 hover:bg-emerald-50"
          >
            <span>เพิ่ม widget</span>
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white">
              <Plus className="h-2.5 w-2.5" strokeWidth={3} />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
