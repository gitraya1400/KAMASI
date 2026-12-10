import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "KAMASI — Kabar MAGMA Siaga (Sumatera Barat)",
  description:
    "Platform pendamping kebencanaan geologi berbasis API resmi MAGMA PVMBG: cek zona bahaya lokasi, status gunung api, cek kabar anti-hoaks, dan eskalasi terverifikasi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-950 text-slate-100">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-slate-800 bg-slate-950 py-4 px-4 text-center text-xs text-slate-500">
          KAMASI (Kabar MAGMA Siaga) • Sumber data kebencanaan: MAGMA Indonesia, PVMBG • Kamasi bukan kanal peringatan resmi PVMBG.
        </footer>
      </body>
    </html>
  );
}
