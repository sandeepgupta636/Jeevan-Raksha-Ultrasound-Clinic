import {
  Bricolage_Grotesque,
  Instrument_Sans,
  Noto_Sans_Devanagari,
} from "next/font/google";
import { getServerEnv } from "@/lib/env";
import { rootMetadata } from "@/lib/config/seo";
import "./globals.css";

const headingFont = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const bodyFont = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const devanagariFont = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["500"],
  preload: false,
});

export const metadata = rootMetadata;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  getServerEnv();

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${headingFont.variable} ${bodyFont.variable} ${devanagariFont.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
