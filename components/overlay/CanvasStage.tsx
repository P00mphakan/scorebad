'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import type { OverlayState, OverlayTransform } from '@/lib/overlay/types';
import { drawTemplate } from '@/lib/overlay/templates';
import {
  computeOverlayPlacement,
  drawEdgeScrim,
  type OverlayPlacement,
} from '@/lib/overlay/exportEngine';

interface CanvasStageProps {
  photo: HTMLImageElement | HTMLCanvasElement | null;
  hasUserPhoto: boolean;
  state: OverlayState;
  fontsReady: number;
  orgLogos?: Record<string, HTMLImageElement>;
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
  fontsReady,
  orgLogos,
  onChangeTransform,
  onUploadClick,
}: CanvasStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const placementRef = useRef<OverlayPlacement | null>(null);

  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [selected, setSelected] = useState(true);
  const [guides, setGuides] = useState<SnapGuides>({ x: null, y: null });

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

    drawEdgeScrim(
      ctx,
      backingW,
      backingH,
      state.style.edgeScrim,
      state.style.themeMode,
      state.transform.y
    );

    const placement = computeOverlayPlacement(backingW, backingH, state);
    placementRef.current = {
      ...placement,
      originX: placement.originX / dpr,
      originY: placement.originY / dpr,
      drawWidth: placement.drawWidth / dpr,
      drawHeight: placement.drawHeight / dpr,
      centerX: placement.centerX / dpr,
      centerY: placement.centerY / dpr,
    };

    ctx.save();
    ctx.translate(placement.originX, placement.originY);
    ctx.scale(placement.scale, placement.scale);
    drawTemplate(ctx, state.templateId, state, {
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

    if (selected) {
      const pad = 6 * dpr;
      const bx = placement.originX - pad;
      const by = placement.originY - pad;
      const bw = placement.drawWidth + pad * 2;
      const bh = placement.drawHeight + pad * 2;

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.25 * dpr;
      ctx.setLineDash([5 * dpr, 4 * dpr]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.setLineDash([]);

      const r = 5.5 * dpr;
      const corners = [
        [bx, by],
        [bx + bw, by],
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
  }, [photo, state, displayW, displayH, fontsReady, orgLogos, selected, guides]);

  const hitTest = (
    localX: number,
    localY: number
  ): 'corner' | 'body' | 'outside' => {
    const p = placementRef.current;
    if (!p) return 'outside';

    const pad = 6;
    const bx = p.originX - pad;
    const by = p.originY - pad;
    const bw = p.drawWidth + pad * 2;
    const bh = p.drawHeight + pad * 2;

    if (selected) {
      const corners = [
        [bx, by],
        [bx + bw, by],
        [bx, by + bh],
        [bx + bw, by + bh],
      ];
      for (const [cx, cy] of corners) {
        if (Math.hypot(localX - cx, localY - cy) <= 18) {
          return 'corner';
        }
      }
    }

    const touchSlop = 16;
    if (
      localX >= p.originX - touchSlop &&
      localX <= p.originX + p.drawWidth + touchSlop &&
      localY >= p.originY - touchSlop &&
      localY <= p.originY + p.drawHeight + touchSlop
    ) {
      return 'body';
    }

    return 'outside';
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
      const hit = hitTest(localX, localY);

      if (hit === 'corner' && placementRef.current) {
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
      } else if (hit === 'body') {
        setSelected(true);
        modeRef.current = {
          kind: 'drag',
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startNormX: state.transform.x,
          startNormY: state.transform.y,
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

      const nextScale = clamp(mode.startScale * (dist / mode.startDist), 0.4, 1.5);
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
        0.4,
        1.5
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
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    const nextScale = clamp(state.transform.scale + delta, 0.4, 1.5);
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
      </div>
    </div>
  );
}
