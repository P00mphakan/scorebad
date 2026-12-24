'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  Download,
  FolderDown,
  Image as ImageIcon,
  Layers,
  Loader2,
  Smartphone,
  X,
} from 'lucide-react';
import type { OverlayLayer, OverlayState } from '@/lib/overlay/types';
import {
  canvasToBlob,
  renderCompositeCanvas,
  renderMultiLayerCompositeCanvas,
  renderTransparentStickerCanvas,
  shareOrDownloadImage,
  triggerDirectDownload,
} from '@/lib/overlay/exportEngine';

interface ExportModalProps {
  open: boolean;
  photo: HTMLImageElement | HTMLCanvasElement | null;
  state: OverlayState;
  layers?: OverlayLayer[];
  orgLogos?: Record<string, HTMLImageElement>;
  onDownloadSuccess?: () => void;
  onClose: () => void;
}

interface PreparedAsset {
  file: File;
  url: string;
  width: number;
  height: number;
  filename: string;
}

export default function ExportModal({
  open,
  photo,
  state,
  layers,
  orgLogos,
  onDownloadSuccess,
  onClose,
}: ExportModalProps) {
  const [photoAsset, setPhotoAsset] = useState<PreparedAsset | null>(null);
  const [stickerAsset, setStickerAsset] = useState<PreparedAsset | null>(null);
  const [exporting, setExporting] = useState<'photo' | 'sticker' | null>(null);
  const [longPressTarget, setLongPressTarget] = useState<'photo' | 'sticker' | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  const baseFilename = `scorebad-${state.match.teamA.abbr || 'A'}-vs-${
    state.match.teamB.abbr || 'B'
  }-${state.templateId}`
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-');

  // Pre-generate full-res File objects & object URLs when ExportModal opens
  // so tapping Download calls navigator.share({ files: [file] }) synchronously
  // without losing iOS Safari's user-gesture token.
  useEffect(() => {
    if (!open || !photo) {
      setLongPressTarget(null);
      return;
    }

    let cancelled = false;
    const createdUrls: string[] = [];

    setPhotoAsset(null);
    setStickerAsset(null);
    setLongPressTarget(null);

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      try {
        const compCanvas =
          layers && layers.length > 0
            ? renderMultiLayerCompositeCanvas(
                photo,
                state.match,
                state.podium,
                layers,
                { orgLogos }
              )
            : renderCompositeCanvas(photo, state, { orgLogos });
        const compBlob = await canvasToBlob(compCanvas, 'image/jpeg', 0.94);
        if (cancelled) return;
        const compFilename = `${baseFilename}.jpg`;
        const compFile = new File([compBlob], compFilename, {
          type: 'image/jpeg',
        });
        const compUrl = URL.createObjectURL(compFile);
        createdUrls.push(compUrl);
        setPhotoAsset({
          file: compFile,
          url: compUrl,
          width: compCanvas.width,
          height: compCanvas.height,
          filename: compFilename,
        });

        const stickerCanvas = renderTransparentStickerCanvas(state, {
          targetWidth: 1600,
          orgLogos,
        });
        const stickerBlob = await canvasToBlob(stickerCanvas, 'image/png');
        if (cancelled) return;
        const stickerFilename = `${baseFilename}-sticker.png`;
        const stickerFile = new File([stickerBlob], stickerFilename, {
          type: 'image/png',
        });
        const stickerUrl = URL.createObjectURL(stickerFile);
        createdUrls.push(stickerUrl);
        setStickerAsset({
          file: stickerFile,
          url: stickerUrl,
          width: stickerCanvas.width,
          height: stickerCanvas.height,
          filename: stickerFilename,
        });
      } catch {
        // Ignore generation error
      }
    }, 20);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      for (const u of createdUrls) {
        URL.revokeObjectURL(u);
      }
    };
  }, [open, photo, state, orgLogos, baseFilename]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  if (!open) return null;

  const handleSavePhoto = async () => {
    if (!photoAsset || exporting) return;
    setExporting('photo');
    try {
      // Synchronous call with pre-generated File preserves iOS Safari user gesture
      const res = await shareOrDownloadImage(
        photoAsset.file,
        photoAsset.filename,
        'ScoreBad Match Result'
      );
      if (res === 'shared') {
        setToast('แชร์ / บันทึกลงแอป Photos เรียบร้อยแล้ว!');
        onDownloadSuccess?.();
      } else if (res === 'downloaded') {
        setToast('ดาวน์โหลดรูปพร้อมสกอร์เรียบร้อยแล้ว!');
        onDownloadSuccess?.();
      } else if (res === 'longpress-required') {
        setLongPressTarget('photo');
        onDownloadSuccess?.();
      }
    } catch {
      setLongPressTarget('photo');
    } finally {
      setExporting(null);
    }
  };

  const handleSaveSticker = async () => {
    if (!stickerAsset || exporting) return;
    setExporting('sticker');
    try {
      // Synchronous call with pre-generated File preserves iOS Safari user gesture
      const res = await shareOrDownloadImage(
        stickerAsset.file,
        stickerAsset.filename,
        'ScoreBad Transparent Sticker'
      );
      if (res === 'shared') {
        setToast('แชร์ / บันทึกสติกเกอร์ PNG พื้นใสเรียบร้อยแล้ว!');
        onDownloadSuccess?.();
      } else if (res === 'downloaded') {
        setToast('ดาวน์โหลดสติกเกอร์ PNG พื้นใสเรียบร้อยแล้ว!');
        onDownloadSuccess?.();
      } else if (res === 'longpress-required') {
        setLongPressTarget('sticker');
        onDownloadSuccess?.();
      }
    } catch {
      setLongPressTarget('sticker');
    } finally {
      setExporting(null);
    }
  };

  const activeLongPressAsset =
    longPressTarget === 'photo'
      ? photoAsset
      : longPressTarget === 'sticker'
      ? stickerAsset
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-3 backdrop-blur-md sm:items-center font-['Prompt',sans-serif]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-[28px] border border-slate-200/90 bg-white/95 shadow-[0_24px_80px_rgba(30,22,64,0.22)] backdrop-blur-2xl pb-safe">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5">
          <div className="flex items-center gap-2">
            {longPressTarget && (
              <button
                type="button"
                onClick={() => setLongPressTarget(null)}
                aria-label="กลับ"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition active:scale-95 hover:bg-slate-200"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {longPressTarget ? 'Save to Photos' : 'Download'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {longPressTarget
                  ? 'บันทึกรูปภาพลงแอป Photos บนมือถือ'
                  : 'เลือกรูปแบบที่ต้องการดาวน์โหลดหรือแชร์'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างส่งออก"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition active:scale-95 hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* In-Modal "Save to Photos" Long-Press Fallback View */}
        {longPressTarget && activeLongPressAsset ? (
          <div className="space-y-3 p-4">
            <div className="rounded-2xl border border-purple-200 bg-purple-50 px-3.5 py-2.5 text-center">
              <div className="text-xs font-bold text-purple-900">
                แตะค้างที่รูปภาพด้านล่าง → เลือก &ldquo;Save to Photos / บันทึกรูปภาพ&rdquo;
              </div>
            </div>

            <div
              className="flex items-center justify-center overflow-hidden rounded-2xl border border-slate-200 p-2"
              style={
                longPressTarget === 'sticker'
                  ? {
                      backgroundImage:
                        'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
                      backgroundSize: '14px 14px',
                      backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
                      backgroundColor: '#e2e8f0',
                    }
                  : { backgroundColor: '#0f172a' }
              }
            >
              <img
                src={activeLongPressAsset.url}
                alt={activeLongPressAsset.filename}
                style={{ WebkitTouchCallout: 'default', userSelect: 'none' }}
                className="max-h-[55dvh] w-auto max-w-full rounded-2xl object-contain shadow-lg"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setLongPressTarget(null)}
                className="flex h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition active:scale-95 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>กลับ</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerDirectDownload(
                    activeLongPressAsset.file,
                    activeLongPressAsset.filename
                  );
                  setToast('ดาวน์โหลดไฟล์ลงแอป Files เรียบร้อยแล้ว!');
                }}
                className="flex h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-4 text-xs font-semibold text-slate-700 transition active:scale-95 hover:bg-slate-200"
              >
                <FolderDown className="h-4 w-4 text-purple-700" />
                <span>บันทึกลงแอป Files</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Photo App Tip Banner (hidden on desktop) */}
            <div className="mx-4 mt-3.5 flex items-start gap-2 rounded-2xl border border-purple-200 bg-purple-50/80 px-3 py-2 text-[11px] leading-snug text-purple-900 lg:hidden">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-purple-700" />
              <span>
                บน iPhone / Android เลือก{' '}
                <strong className="font-bold text-purple-950">
                  &ldquo;Save Image / บันทึกรูปภาพ&rdquo;
                </strong>{' '}
                เพื่อบันทึกลงแอป Photos ทันที
              </span>
            </div>

            {/* 2 Export Options */}
            <div className="space-y-3 p-4">
              {/* Option 1: Download Combined Photo */}
              <button
                type="button"
                disabled={!photoAsset || exporting !== null}
                onClick={handleSavePhoto}
                className="flex w-full items-center gap-3.5 rounded-2xl border border-purple-300 bg-purple-50/75 p-3 text-left transition active:scale-[0.98] hover:bg-purple-100/75 disabled:opacity-60"
              >
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-900/90">
                  {photoAsset ? (
                    <img
                      src={photoAsset.url}
                      alt="ตัวอย่างรูปพร้อมสกอร์"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <ImageIcon className="h-6 w-6 text-white/50" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <span>Download Photo</span>
                    <span className="rounded bg-purple-700 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      HD JPG
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    ดาวน์โหลดรูปพร้อมสกอร์
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                    {photoAsset
                      ? `${photoAsset.width} × ${photoAsset.height} px • คงสัดส่วนเดิม`
                      : 'กำลังเตรียมไฟล์ความละเอียดสูง...'}
                  </div>
                </div>

                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-purple-700 text-white shadow-md">
                  {!photoAsset || exporting === 'photo' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                </div>
              </button>

              {/* Option 2: Download Transparent PNG Sticker */}
              <button
                type="button"
                disabled={!stickerAsset || exporting !== null}
                onClick={handleSaveSticker}
                className="flex w-full items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm transition active:scale-[0.98] hover:border-purple-300 hover:bg-slate-50 disabled:opacity-60"
              >
                <div
                  className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
                    backgroundSize: '12px 12px',
                    backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                    backgroundColor: '#e2e8f0',
                  }}
                >
                  {stickerAsset ? (
                    <img
                      src={stickerAsset.url}
                      alt="ตัวอย่างสติกเกอร์พื้นใส"
                      className="h-full w-full object-contain p-1"
                    />
                  ) : (
                    <Layers className="h-6 w-6 text-slate-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <span>Download Transparent Sticker</span>
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                      PNG
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    ดาวน์โหลดสติกเกอร์พื้นใส แปะ IG Story / TikTok
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                    {stickerAsset
                      ? `${stickerAsset.width} × ${stickerAsset.height} px • พื้นหลังโปร่งใส 100%`
                      : 'กำลังเตรียมไฟล์ความละเอียดสูง...'}
                  </div>
                </div>

                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                  {!stickerAsset || exporting === 'sticker' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-purple-700" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                </div>
              </button>
            </div>
          </>
        )}

        {/* Toast confirmation */}
        {toast && (
          <div className="mx-4 mb-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{toast}</span>
          </div>
        )}
      </div>
    </div>
  );
}
