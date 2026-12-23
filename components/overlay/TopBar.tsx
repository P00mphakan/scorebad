'use client';

import { ChevronLeft, Download, ImagePlus, Menu, Search } from 'lucide-react';
import type { MatchOverlayData } from '@/lib/overlay/types';

interface TopBarProps {
  match: MatchOverlayData;
  isCustomMatch: boolean;
  hasUserPhoto: boolean;
  onOpenMenu?: () => void;
  onChangeMatchStep: () => void;
  onChangePhotoStep: () => void;
  onOpenExport: () => void;
}

export default function TopBar({
  match,
  isCustomMatch,
  hasUserPhoto,
  onOpenMenu,
  onChangeMatchStep,
  onChangePhotoStep,
  onOpenExport,
}: TopBarProps) {
  const compactOrder = match.matchOrder
    ? match.matchOrder.replace(/^MATCH\s*/i, '')
    : '';
  const matchPillLabel = isCustomMatch
    ? 'กรอกข้อมูลเอง'
    : [match.matchDay, compactOrder].filter(Boolean).join(' • ') || 'เปลี่ยนแมตช์';

  return (
    <header className="relative z-30 w-full pt-safe px-2.5 sm:px-4">
      <div className="mx-auto flex h-[54px] max-w-3xl items-center justify-between gap-1.5 rounded-full border border-slate-200/90 bg-white/85 px-1.5 shadow-[0_8px_28px_rgba(30,22,64,0.08)] backdrop-blur-xl">
        {/* Left: Mobile Hamburger Menu + Back to Step 2 / Change Photo */}
        <div className="flex items-center gap-0.5">
          {onOpenMenu && (
            <button
              type="button"
              onClick={onOpenMenu}
              aria-label="เปิดเมนู ScoreBad"
              className="flex h-11 w-11 items-center justify-center rounded-full text-slate-700 transition active:scale-95 hover:bg-purple-50 hover:text-purple-700 lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={2.2} />
            </button>
          )}
          <button
            type="button"
            onClick={onChangePhotoStep}
            aria-label="เปลี่ยนรูปภาพ"
            title="เปลี่ยนรูปภาพ (ขั้นตอนที่ 2)"
            className="flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-full px-2 sm:px-2.5 text-xs font-semibold text-slate-700 transition active:scale-95 hover:bg-purple-50 hover:text-purple-700"
          >
            <ChevronLeft className="h-4 w-4 shrink-0" strokeWidth={2.3} />
            <ImagePlus className="h-[17px] w-[17px] shrink-0 text-purple-700" strokeWidth={2} />
            <span className="hidden sm:inline font-['Prompt',sans-serif]">
              {hasUserPhoto ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}
            </span>
          </button>
        </div>

        {/* Center: Compact Match Pill (jumps to Step 1 to switch match) */}
        <button
          type="button"
          onClick={onChangeMatchStep}
          title="เปลี่ยนแมตช์ (ขั้นตอนที่ 1)"
          className="flex h-11 min-w-0 max-w-[44vw] sm:max-w-[260px] items-center justify-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-100/80 px-3 text-xs font-semibold text-slate-800 transition active:scale-[0.97] hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-purple-600" strokeWidth={2.2} />
          <span className="truncate font-['Prompt',sans-serif]">
            {matchPillLabel}
          </span>
        </button>

        {/* Right: Primary CMU Purple Download Pill */}
        <button
          type="button"
          onClick={onOpenExport}
          className="flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-full bg-purple-700 px-3.5 sm:px-4 text-xs sm:text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(126,34,206,0.3)] transition active:scale-95 hover:bg-purple-600 font-['Prompt',sans-serif]"
        >
          <Download className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
          <span>Download</span>
        </button>
      </div>
    </header>
  );
}
