import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { getBranding } from "@/lib/agency";
import { readableTextOn } from "@/lib/brand";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();
  return {
    title: { default: brand.brandName, template: `%s · ${brand.brandName}` },
    description: `${brand.brandName} receptionist portal`,
    robots: { index: false, follow: false },
  };
}

// Branding comes from the database on every request (white-label).
export const dynamic = "force-dynamic";

export const viewport: Viewport = { themeColor: "#09090b" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const brand = await getBranding();
  // primaryColor is validated as #rrggbb before it gets here.
  const brandCss = `:root{--brand:${brand.primaryColor};--brand-foreground:${readableTextOn(brand.primaryColor)}}`;
  return (
    <html lang="en" className="dark">
      <head>
        <style dangerouslySetInnerHTML={{ __html: brandCss }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        {children}
        <Toaster position="top-right" />
      </body>
    </html>
  );
}
