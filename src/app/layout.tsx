import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { RefreshOnRestore } from "@/components/refresh-on-restore";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const clinicName = process.env.NEXT_PUBLIC_CLINIC_NAME ?? "Cedar Family Clinic";

export const metadata: Metadata = {
  title: { default: clinicName, template: `%s · ${clinicName}` },
  description: "Book your clinic appointment online in under a minute.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <RefreshOnRestore />
        <SiteHeader />
        <div className="flex flex-1 flex-col">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
