'use client';

import { useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ImagePlus,
  Menu,
  Sparkles,
  Trophy,
  Upload,
} from 'lucide-react';
import type { MatchOverlayData } from '@/lib/overlay/types';

interface UploadPhotoStepProps {
  match: MatchOverlayData;
  isCustomMatch: boolean;
  isPodiumEligible: boolean;
  onOpenMenu?: () => void;
  onBackToMatch: () => void;
  onPickFile: (file: File) => void;
  onUseDemoPhoto: () => void;
}

export default function UploadPhotoStep({
  match,
  isCustomMatch,
  isPodiumEligible,
  onOpenMenu,
  onBackToMatch,
  onPickFile,
  onUseDemoPhoto,
}: UploadPhotoStepProps) {
  const [dragging, setDragging] = useState(false);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onPickFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onPickFile(file);
    }
  };

  const scoreLine = match.gameScores.map((g) => `${g.a}-${g.b}`).join(' • ');

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#f4f7fc] text-slate-900 font-['Prompt',sans-serif]">
      {/* Sticky ScoreBad Light Liquid Glass Header + 3-Step Indicator */}
      <header className="shrink-0 border-b border-slate-200/80 bg-white/85 pt-safe px-3 sm:px-5 pt-2.5 pb-2.5 backdrop-blur-xl shadow-sm">
        <div className="mx-auto max-w-2xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {onOpenMenu && (
                <button
                  type="button"
                  onClick={onOpenMenu}
                  aria-label="เปิดเมนู ScoreBad"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition active:scale-95 hover:bg-slate-50 lg:hidden"
                >
                  <Menu className="h-5 w-5" strokeWidth={2.2} />
                </button>
              )}
              <button
                type="button"
                onClick={onBackToMatch}
                className="flex h-11 items-center gap-1 rounded-full border border-slate-200 bg-white pl-2.5 pr-3.5 text-xs font-semibold text-slate-700 shadow-sm transition active:scale-95 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4 text-purple-700" strokeWidth={2.3} />
                <span>เปลี่ยนแมตช์</span>
              </button>
            </div>

            <span className="text-xs font-semibold text-purple-700">
              ขั้นตอนที่ 2 / 3
            </span>
          </div>

          {/* Compact 3-Step Progress Pill */}
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1">
            <button
              type="button"
              onClick={onBackToMatch}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:bg-purple-50"
            >
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-emerald-700">
                ✓
              </span>
              <span className="truncate">เลือกแมตช์</span>
            </button>
            <div className="flex items-center justify-center gap-1.5 rounded-xl bg-purple-700 px-2 py-1.5 text-[11px] font-semibold text-white shadow-sm">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/25 text-[10px]">
                2
              </span>
              <span className="truncate">อัปโหลดรูป</span>
            </div>
            <div className="flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-medium text-slate-500">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] text-slate-600">
                3
              </span>
              <span className="truncate">แต่ง & บันทึก</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-y-auto px-3 sm:px-5 py-4 pb-safe">
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4">
          {/* Selected Match Summary Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-3.5 shadow-sm backdrop-blur-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="rounded-lg bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700">
                  {isCustomMatch
                    ? 'กรอกข้อมูลเอง'
                    : match.categoryLabel ||
                      match.categoryId ||
                      match.category ||
                      'แมตช์ที่เลือก'}
                </span>
                <span className="truncate text-[11px] text-slate-500">
                  {[match.matchDay, match.matchOrder].filter(Boolean).join(' • ')}
                </span>
                {isPodiumEligible && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    <Trophy className="h-3 w-3 text-amber-600" />
                    ปลดล็อก Podium
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onBackToMatch}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-purple-50 hover:text-purple-700"
              >
                เปลี่ยนแมตช์
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    {match.teamA.abbr}
                  </span>
                  <span className="font-['Barlow_Condensed',sans-serif] text-xl font-extrabold text-purple-700">
                    {match.teamA.setsWon} - {match.teamB.setsWon}
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    {match.teamB.abbr}
                  </span>
                </div>
                <div className="truncate text-[11px] text-slate-500">
                  {match.teamA.players.join(' / ')} vs{' '}
                  {match.teamB.players.join(' / ')}
                </div>
              </div>
              {scoreLine && (
                <div className="shrink-0 rounded-xl bg-slate-100 px-2.5 py-1 font-mono text-[10px] font-medium text-slate-600">
                  {scoreLine}
                </div>
              )}
            </div>
          </div>

          {/* Large Touch-Friendly Light Liquid Glass Upload Zone */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`group relative flex flex-1 min-h-[260px] cursor-pointer flex-col items-center justify-center rounded-[28px] border-2 border-dashed p-6 text-center backdrop-blur-2xl transition-all active:scale-[0.99] shadow-sm ${
              dragging
                ? 'border-purple-600 bg-purple-50/90'
                : 'border-purple-300/75 bg-white/85 hover:border-purple-600 hover:bg-white'
            }`}
          >
            <input
              type="file"
              accept="image/*"
              onChange={handleFileInput}
              className="hidden"
            />

            <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-[24px] bg-gradient-to-br from-[#2c1a57] via-[#5c3b96] to-[#2e6f5e] text-white shadow-[0_12px_32px_rgba(92,59,150,0.28)] transition-transform group-hover:scale-105">
              <ImagePlus className="h-9 w-9 text-white" strokeWidth={1.8} />
            </div>

            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              เลือกรูปภาพจากเครื่อง / ถ่ายรูป
            </h2>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500">
              รองรับทุกสัดส่วนภาพ (แนวตั้ง 9:16, 4:5, จัตุรัส 1:1, แนวนอน 16:9)
              โดยคงความคมชัดและสัดส่วนต้นฉบับไม่ครอปภาพ
            </p>

            <div className="mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-purple-700 px-6 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(126,34,206,0.3)] transition group-hover:bg-purple-600">
              <Upload className="h-4 w-4" strokeWidth={2.3} />
              <span>เลือกรูปภาพ</span>
            </div>

            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
              <Camera className="h-3.5 w-3.5" />
              <span>แตะเพื่อเปิดคลังรูปภาพหรือกล้อง</span>
            </div>
          </label>

          {/* Subtle Secondary Demo Backdrop Option */}
          <div className="pb-2 text-center">
            <button
              type="button"
              onClick={onUseDemoPhoto}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-xs font-semibold text-slate-600 shadow-sm transition active:scale-95 hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700"
            >
              <Sparkles className="h-3.5 w-3.5 text-purple-600" />
              <span>ใช้ภาพตัวอย่างทดลองก่อน</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
