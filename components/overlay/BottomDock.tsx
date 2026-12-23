'use client';

import type { ReactNode } from 'react';
import { LayoutGrid, Palette, SlidersHorizontal, Trophy, X } from 'lucide-react';

export type OverlayTab = 'template' | 'style' | 'fields' | 'match';

interface BottomDockProps {
  activeTab: OverlayTab | null;
  onSelectTab: (tab: OverlayTab | null) => void;
  children?: ReactNode;
}

const TABS: Array<{
  id: OverlayTab;
  label: string;
  thaiLabel: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'template', label: 'Template', thaiLabel: 'รูปแบบ', icon: LayoutGrid },
  { id: 'style', label: 'Style', thaiLabel: 'โทนสี/ขนาด', icon: Palette },
  { id: 'fields', label: 'Fields', thaiLabel: 'ข้อมูล', icon: SlidersHorizontal },
  { id: 'match', label: 'Match', thaiLabel: 'สกอร์', icon: Trophy },
];

export default function BottomDock({
  activeTab,
  onSelectTab,
  children,
}: BottomDockProps) {
  const activeTabInfo = TABS.find((t) => t.id === activeTab);

  return (
    <div className="relative z-30 w-full shrink-0">
      {/* Compact Light Liquid Glass Bottom Sheet (max 38dvh so live preview stays visible) */}
      {activeTab && (
        <div className="mx-auto w-full max-w-3xl px-2.5 sm:px-4 pb-2">
          <div className="flex max-h-[38dvh] flex-col overflow-hidden rounded-[24px] border border-slate-200/90 bg-white/90 shadow-[0_-10px_36px_rgba(30,22,64,0.12)] backdrop-blur-2xl">
            {/* Compact Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200/70 px-4 py-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold tracking-wide text-slate-900">
                  {activeTabInfo?.label}
                </span>
                <span className="text-[11px] font-medium text-purple-700 font-['Prompt',sans-serif]">
                  {activeTabInfo?.thaiLabel}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onSelectTab(null)}
                aria-label="ปิดแผงเครื่องมือ"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition active:scale-95 hover:bg-slate-200 hover:text-slate-900"
              >
                <X className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </div>

            {/* Scrollable Sheet Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 py-2.5">
              {children}
            </div>
          </div>
        </div>
      )}

      {/* Floating 4-Tab Light iOS Liquid Glass Dock */}
      <nav
        aria-label="แถบเครื่องมือแต่งรูป"
        className="w-full px-2.5 sm:px-4 pb-safe"
      >
        <div className="mx-auto mb-2 grid max-w-md grid-cols-4 gap-1 rounded-[24px] border border-slate-200/90 bg-white/88 p-1.5 shadow-[0_8px_28px_rgba(30,22,64,0.1)] backdrop-blur-2xl">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(isActive ? null : tab.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[18px] px-1 py-1.5 transition-all active:scale-95 ${
                  isActive
                    ? 'bg-purple-700 text-white shadow-sm'
                    : 'text-slate-500 hover:bg-purple-50 hover:text-purple-700'
                }`}
              >
                <Icon
                  className="h-[19px] w-[19px] transition-colors"
                  strokeWidth={isActive ? 2.3 : 1.9}
                />
                <span className="text-[10px] font-semibold leading-tight tracking-tight">
                  {tab.label}
                </span>
                <span className="text-[9px] leading-none opacity-80 font-['Prompt',sans-serif]">
                  {tab.thaiLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
