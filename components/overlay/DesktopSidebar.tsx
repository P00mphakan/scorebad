'use client';

import Link from 'next/link';
import {
  Activity,
  CalendarDays,
  Camera,
  GitBranch,
  Search,
  Trophy,
  Tv2,
  Users,
  X,
} from 'lucide-react';

interface DesktopSidebarProps {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

const COMPETITION_LINKS = [
  { label: 'สายการแข่งขัน', icon: GitBranch, href: `/?tab=${encodeURIComponent('สายการแข่งขัน')}` },
  { label: 'ผลการแข่งขัน', icon: Activity, href: `/?tab=${encodeURIComponent('ผลการแข่งขัน')}` },
  { label: 'ตารางการแข่งขัน', icon: CalendarDays, href: `/?tab=${encodeURIComponent('ตารางการแข่งขัน')}` },
  { label: 'Podium', icon: Trophy, href: '/?tab=Podium' },
] as const;

const INFO_LINKS = [
  { label: 'ข้อมูลทีม', icon: Users, href: `/?tab=${encodeURIComponent('ข้อมูลทีม')}` },
  { label: 'ค้นหานักกีฬา', icon: Search, href: `/?tab=${encodeURIComponent('ค้นหานักกีฬา')}` },
] as const;

const COURTS = [1, 2, 3, 4, 5, 6] as const;

function SidebarBody({ onNavigate, showClose }: { onNavigate?: () => void; showClose?: boolean }) {
  return (
    <aside className="flex h-[100dvh] w-[256px] shrink-0 flex-col bg-[#1e1640] p-5 text-white shadow-2xl">
      {/* CMU Badminton Brand Header */}
      <div className="mb-8 flex items-center gap-3 px-1">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white p-1 shadow-md">
            <img
              src="/cmu-logo.png"
              alt="CMU Badminton Logo"
              className="h-full w-full rounded-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="truncate text-base font-black leading-tight">
              CMU Badminton
            </div>
            <div className="truncate text-[10px] text-purple-200">
              เชียงใหม่ · TOURNAMENT 2569
            </div>
          </div>
        </Link>

        {showClose && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="ปิดเมนู"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-purple-200 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation Sections matching BtmsDashboard */}
      <nav aria-label="เมนูหลัก ScoreBad" className="space-y-5 overflow-y-auto pr-1">
        {/* การแข่งขัน */}
        <div>
          <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-purple-300/70">
            การแข่งขัน
          </p>
          <div className="space-y-1">
            {COMPETITION_LINKS.map(({ label, icon: Icon, href }) => (
              <Link
                key={label}
                href={href}
                onClick={onNavigate}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-purple-100 transition hover:bg-white/10"
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </Link>
            ))}
          </div>
        </div>

        {/* ข้อมูล & ค้นหา */}
        <div>
          <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-purple-300/70">
            ข้อมูล & ค้นหา
          </p>
          <div className="space-y-1">
            {INFO_LINKS.map(({ label, icon: Icon, href }) => (
              <Link
                key={label}
                href={href}
                onClick={onNavigate}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-purple-100 transition hover:bg-white/10"
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </Link>
            ))}

            {/* Active Item: แต่งรูปแชร์สกอร์ */}
            <Link
              href="/overlay"
              aria-current="page"
              onClick={onNavigate}
              className="flex w-full items-center justify-between gap-2 rounded-xl bg-purple-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-purple-950/40 transition hover:bg-purple-500"
            >
              <span className="flex items-center gap-3">
                <Camera className="h-4 w-4 shrink-0 text-lime-300" />
                แต่งรูปแชร์สกอร์
              </span>
              <span className="rounded-full bg-lime-300 px-1.5 py-0.5 text-[10px] font-black leading-none text-slate-900">
                NEW
              </span>
            </Link>
          </div>
        </div>

        {/* หน้าจอสนาม (Live) */}
        <div>
          <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-purple-300/70">
            หน้าจอสนาม (Live)
          </p>
          <div className="space-y-1">
            <Link
              href="/display"
              prefetch={false}
              onClick={onNavigate}
              className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-purple-100 transition hover:bg-white/10"
            >
              <Tv2 className="h-4 w-4 shrink-0 text-emerald-300" />
              Live Score (คะแนนสด)
            </Link>
            <div className="grid grid-cols-3 gap-1 px-2 pt-0.5">
              {COURTS.map((num) => (
                <Link
                  key={num}
                  href={`/display/${num}`}
                  prefetch={false}
                  onClick={onNavigate}
                  className="rounded-lg bg-white/10 py-1 text-center text-[10px] font-bold text-purple-100 transition hover:bg-emerald-600 hover:text-white"
                >
                  C{num}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </nav>
    </aside>
  );
}

export default function DesktopSidebar({
  mobileOpen = false,
  onMobileClose,
}: DesktopSidebarProps) {
  return (
    <>
      {/* Persistent Desktop Left Sidebar */}
      <div className="hidden lg:flex shrink-0">
        <SidebarBody />
      </div>

      {/* Mobile Slide-Out Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={onMobileClose}
            aria-hidden="true"
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 flex">
            <SidebarBody onNavigate={onMobileClose} showClose />
          </div>
        </div>
      )}
    </>
  );
}
