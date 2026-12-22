import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: "CMU Badminton | การแข่งขันแบดมินตันบุคลากร มช.",
  description: "ระบบจัดการแข่งขันและรายงานผลการแข่งขันแบดมินตันบุคลากร มหาวิทยาลัยเชียงใหม่",
  icons: {
    icon: "/cmu-logo.png",
    apple: "/cmu-logo.png",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
