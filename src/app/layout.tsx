import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// Downloaded at build time and served from this app: no runtime request to a font CDN.
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "Pipeline · Sales CRM", template: "%s · Pipeline CRM" },
  description: "Sales pipeline, deals and companies for the sales team.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
