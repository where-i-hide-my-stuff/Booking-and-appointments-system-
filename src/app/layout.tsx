import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

const clinicName = process.env.NEXT_PUBLIC_CLINIC_NAME ?? "Cedar Family Clinic";

export const metadata: Metadata = {
  title: { default: clinicName, template: `%s · ${clinicName}` },
  description: "Book your clinic appointment online.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
