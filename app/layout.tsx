import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Prompt } from "next/font/google";
import "./globals.css";

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-barlow-condensed",
  display: "swap",
});

const prompt = Prompt({
  subsets: ["latin", "thai"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-prompt",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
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
    <html lang="th" className={`${barlowCondensed.variable} ${prompt.variable}`}>
      <body>{children}</body>
    </html>
  );
}
