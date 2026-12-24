'use client';

import {
  ACCENT_PRESETS,
  type StyleConfig,
  type ThemeMode,
} from '@/lib/overlay/types';

interface StyleSheetProps {
  style: StyleConfig;
  onChangeStyle: (patch: Partial<StyleConfig>) => void;
  onChangeScale: (scale: number) => void;
}

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string }> = [
  { id: 'white', label: 'ขาว (ภาพมืด)' },
  { id: 'black', label: 'ดำ (ภาพสว่าง)' },
  { id: 'auto', label: 'อัตโนมัติ/สีทีม' },
];

export default function StyleSheet({
  style,
  onChangeStyle,
  onChangeScale,
}: StyleSheetProps) {
  const scalePercent = Math.round(style.scale * 100);

  return (
    <div className="space-y-3.5 pb-1 font-['Prompt',sans-serif]">
      {/* iOS Segmented Control: Theme Mode */}
      <div>
        <div className="mb-1.5 text-[11px] font-semibold text-slate-600">
          โทนสีข้อความ (Theme)
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1">
          {THEME_OPTIONS.map((opt) => {
            const active = style.themeMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeStyle({ themeMode: opt.id })}
                className={`min-h-[36px] rounded-lg px-2 text-[11px] font-semibold transition-all ${
                  active
                    ? 'bg-purple-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 7 Preset Athletic Accent Color Swatches */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-600">สีไฮไลต์ (Accent)</span>
          <span className="font-mono text-[10px] font-medium text-slate-400">
            {style.accentColor.toUpperCase()}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          {ACCENT_PRESETS.map((preset) => {
            const selected =
              style.accentColor.toLowerCase() === preset.hex.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.label}
                aria-label={preset.label}
                onClick={() => onChangeStyle({ accentColor: preset.hex })}
                className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-transform active:scale-90 ${
                  selected
                    ? 'ring-2 ring-purple-700 ring-offset-2 ring-offset-white'
                    : 'hover:scale-105'
                }`}
              >
                <span
                  className="h-7 w-7 rounded-full border border-slate-300 shadow-inner"
                  style={{ backgroundColor: preset.hex }}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Scale Slider (40% - 150%) */}
      <div>
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-600">ขนาดกราฟิก (Scale)</span>
          <button
            type="button"
            onClick={() => onChangeScale(1)}
            className="rounded-md bg-purple-50 px-2 py-0.5 font-mono text-[11px] font-bold text-purple-700 hover:bg-purple-100"
            title="แตะเพื่อรีเซ็ตเป็น 100%"
          >
            {scalePercent}%
          </button>
        </div>
        <input
          type="range"
          min={15}
          max={300}
          step={1}
          value={Math.min(300, Math.max(15, scalePercent))}
          onChange={(e) => onChangeScale(Number(e.target.value) / 100)}
          className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-purple-700"
        />
      </div>

      {/* Smart Legibility Controls: Drop Shadow + Edge Scrim */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {/* Drop Shadow iOS Toggle */}
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/90 px-3 py-2">
          <div>
            <div className="text-xs font-semibold text-slate-800">Drop Shadow</div>
            <div className="text-[10px] text-slate-500">
              เงาช่วยให้อ่านชัดบนพื้นหลังรก
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={style.dropShadow}
            onClick={() => onChangeStyle({ dropShadow: !style.dropShadow })}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
              style.dropShadow ? 'bg-emerald-500' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform ${
                style.dropShadow ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Edge Scrim Slider (0% - 60%) */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 px-3 py-2">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              Edge Scrim (ไล่เฉดขอบภาพ)
            </span>
            <span className="font-mono text-[11px] font-semibold text-purple-700">
              {Math.round(style.edgeScrim)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={60}
            step={1}
            value={Math.round(style.edgeScrim)}
            onChange={(e) =>
              onChangeStyle({ edgeScrim: Number(e.target.value) })
            }
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-purple-700"
          />
        </div>
      </div>
    </div>
  );
}
