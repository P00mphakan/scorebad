import type { Metadata, Viewport } from 'next';
import OverlayEditor from '@/components/overlay/OverlayEditor';

export const metadata: Metadata = {
  title: 'Photo Overlay | ScoreBad',
  description:
    'แต่งรูปแชร์ผลการแข่งขันแบดมินตันสไตล์ Strava ด้วยเทมเพลตโปร่งใส รองรับสติกเกอร์ PNG พื้นใส',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#f4f7fc',
};

export default function OverlayPage() {
  return (
    <main className="h-[100dvh] w-full overflow-hidden bg-[#f4f7fc] text-slate-900 select-none">
      <OverlayEditor />
    </main>
  );
}
