'use client';

import { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import {
  TEMPLATES,
  drawTemplate,
  measureTemplate,
  type TemplateDefinition,
} from '@/lib/overlay/templates';
import {
  isFitnessTemplate,
  type OverlayState,
  type RailSide,
  type SnapPosition,
  type TemplateId,
} from '@/lib/overlay/types';

interface TemplateSheetProps {
  state: OverlayState;
  fontsReady: number;
  orgLogos?: Record<string, HTMLImageElement>;
  podiumEligible: boolean;
  addingWidgetMode?: boolean;
  highlightGlow?: boolean;
  onCancelAddWidget?: () => void;
  onSelectTemplate: (id: TemplateId) => void;
  onSnapPosition: (snap: SnapPosition) => void;
  onChangeRailSide: (side: RailSide) => void;
}

const QUICK_SNAPS: Array<{ id: SnapPosition; label: string }> = [
  { id: 'top', label: 'บน' },
  { id: 'center', label: 'กลาง' },
  { id: 'bottom', label: 'ล่าง' },
  { id: 'bottom-left', label: 'มุมซ้าย' },
  { id: 'bottom-right', label: 'มุมขวา' },
];

function TemplateThumb({
  template,
  state,
  fontsReady,
  orgLogos,
  selected,
  locked,
  onSelect,
}: {
  template: TemplateDefinition;
  state: OverlayState;
  fontsReady: number;
  orgLogos?: Record<string, HTMLImageElement>;
  selected: boolean;
  locked: boolean;
  onSelect: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 132;
    const h = 76;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Subtle dark or light preview backdrop depending on themeMode
    const isLight = state.style.themeMode === 'black';
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    if (isLight) {
      bgGrad.addColorStop(0, '#eef2f9');
      bgGrad.addColorStop(1, '#dce3f0');
    } else {
      bgGrad.addColorStop(0, '#231942');
      bgGrad.addColorStop(1, '#111626');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const previewState: OverlayState = {
      ...state,
      templateId: template.id,
    };

    const measured = measureTemplate(template.id, previewState);
    const pad = 8;
    const scale = Math.min(
      (w - pad * 2) / Math.max(1, measured.width),
      (h - pad * 2) / Math.max(1, measured.height)
    );
    const drawW = measured.width * scale;
    const drawH = measured.height * scale;
    const ox = (w - drawW) / 2;
    const oy = (h - drawH) / 2;

    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    drawTemplate(ctx, template.id, previewState, {
      isTransparentExport: true,
      backgroundCanvas: null,
      orgLogos,
    });
    ctx.restore();
  }, [template, state, fontsReady, orgLogos]);

  return (
    <button
      type="button"
      disabled={locked}
      aria-disabled={locked}
      onClick={() => {
        if (!locked) onSelect();
      }}
      title={locked ? 'เฉพาะผู้ได้รางวัล Podium' : template.name}
      className={`group relative flex w-[138px] shrink-0 flex-col overflow-hidden rounded-2xl border p-1 text-left transition-all ${
        locked
          ? 'cursor-not-allowed border-slate-200 bg-slate-100/80 opacity-75'
          : selected
          ? 'border-purple-700 bg-purple-50/90 ring-2 ring-purple-600/25 active:scale-95'
          : 'border-slate-200/90 bg-white hover:border-purple-300 active:scale-95'
      }`}
    >
      <div className="relative h-[76px] w-[130px] overflow-hidden rounded-xl">
        <canvas
          ref={canvasRef}
          className={`h-full w-full ${locked ? 'grayscale-[45%] opacity-60' : ''}`}
          style={{ width: 130, height: 76 }}
        />

        {locked && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-slate-900/55 px-1.5 text-center backdrop-blur-[1.5px]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-400/95 text-slate-900 shadow">
              <Lock className="h-3.5 w-3.5" strokeWidth={2.4} />
            </span>
            <span className="rounded-full bg-black/65 px-2 py-0.5 text-[9px] font-semibold leading-tight text-amber-200">
              เฉพาะผู้ได้รางวัล Podium
            </span>
          </div>
        )}
      </div>

      <div className="mt-1 px-1 pb-0.5">
        <div
          className={`truncate text-[11px] font-bold leading-tight ${
            locked
              ? 'text-slate-500'
              : selected
              ? 'text-purple-800'
              : 'text-slate-800'
          }`}
        >
          {template.name}
        </div>
        <div className="truncate text-[9px] text-slate-500 font-['Prompt',sans-serif]">
          {locked ? 'เฉพาะผู้ได้รางวัล Podium' : template.thaiName}
        </div>
      </div>
    </button>
  );
}

type TemplateGroup = 'all' | 'score' | 'fitness' | 'medal';

const TEMPLATE_GROUPS: Array<{ id: TemplateGroup; label: string }> = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'score', label: 'สกอร์บอร์ด' },
  { id: 'fitness', label: 'Fitness / HR' },
  { id: 'medal', label: 'เหรียญ / Podium' },
];

export default function TemplateSheet({
  state,
  fontsReady,
  orgLogos,
  podiumEligible,
  addingWidgetMode = false,
  highlightGlow = false,
  onCancelAddWidget,
  onSelectTemplate,
  onSnapPosition,
  onChangeRailSide,
}: TemplateSheetProps) {
  const [group, setGroup] = useState<TemplateGroup>('all');

  const visibleTemplates = TEMPLATES.filter((tpl) => {
    if (group === 'all') return true;
    if (group === 'fitness') return isFitnessTemplate(tpl.id);
    if (group === 'medal') {
      return (
        tpl.id === 'podium-glass' ||
        tpl.id === 'medal-gold' ||
        tpl.id === 'medal-silver' ||
        tpl.id === 'medal-bronze'
      );
    }
    return (
      !isFitnessTemplate(tpl.id) &&
      tpl.id !== 'podium-glass' &&
      tpl.id !== 'medal-gold' &&
      tpl.id !== 'medal-silver' &&
      tpl.id !== 'medal-bronze'
    );
  });

  return (
    <div className="space-y-2.5 pb-1 font-['Prompt',sans-serif]">
      {/* Add-Widget Mode Indicator */}
      {addingWidgetMode && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300/90 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800">
          <span>✨ แตะเลือกสติกเกอร์ด้านล่างเพื่อเพิ่มเป็น Widget ใหม่</span>
          {onCancelAddWidget && (
            <button
              type="button"
              onClick={onCancelAddWidget}
              className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 shadow-xs hover:bg-slate-100"
            >
              ยกเลิก
            </button>
          )}
        </div>
      )}

      {/* Template Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {TEMPLATE_GROUPS.map((g) => {
          const active = group === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroup(g.id)}
              className={`min-h-[30px] shrink-0 rounded-full border px-3 text-[11px] font-semibold transition ${
                active
                  ? 'border-purple-700 bg-purple-700 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-purple-50 hover:text-purple-700'
              }`}
            >
              {g.label}
            </button>
          );
        })}
      </div>

      {/* Horizontal Scrollable Thumbnail Strip with soft pulsing emerald glow when เพิ่ม widget is clicked */}
      <div
        className={`flex gap-2.5 overflow-x-auto rounded-2xl p-1 pb-1.5 transition-all duration-500 no-scrollbar ${
          highlightGlow
            ? 'animate-pulse bg-emerald-50/60 ring-2 ring-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.45)]'
            : ''
        }`}
      >
        {visibleTemplates.map((tpl) => {
          const isLocked = tpl.id === 'podium-glass' && !podiumEligible;
          return (
            <TemplateThumb
              key={tpl.id}
              template={tpl}
              state={state}
              fontsReady={fontsReady}
              orgLogos={orgLogos}
              selected={state.templateId === tpl.id}
              locked={isLocked}
              onSelect={() => onSelectTemplate(tpl.id)}
            />
          );
        })}
      </div>

      {/* Quick Position Snap Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="shrink-0 text-[10px] font-semibold text-slate-500">
            จัดตำแหน่ง:
          </span>
          {QUICK_SNAPS.map((snap) => (
            <button
              key={snap.id}
              type="button"
              onClick={() => onSnapPosition(snap.id)}
              className="min-h-[34px] shrink-0 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-700 shadow-sm transition active:scale-95 hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700"
            >
              {snap.label}
            </button>
          ))}
        </div>

        {/* Left/Right Dock Toggle when Vertical Rail is selected */}
        {state.templateId === 'vertical-rail' && (
          <div className="flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => onChangeRailSide('left')}
              className={`min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold transition ${
                state.style.railSide === 'left'
                  ? 'bg-purple-700 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              แถบซ้าย
            </button>
            <button
              type="button"
              onClick={() => onChangeRailSide('right')}
              className={`min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold transition ${
                state.style.railSide === 'right'
                  ? 'bg-purple-700 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              แถบขวา
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
