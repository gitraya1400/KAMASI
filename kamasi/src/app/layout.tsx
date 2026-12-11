import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthContext";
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
  title: "SIAGA OPS — Jalur Cepat Tindak Lanjut Mitigasi Bencana Geologi",
  description:
    "Sistem informasi dan pendukung keputusan operasional antara ESDM (PVMBG/Pos PGA), Pemerintah Daerah, serta Relawan & Komunitas berbasis MAGMA Open API v2.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased siaga-bg text-[#141417] min-h-screen flex flex-col`}
      >
        <AuthProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-[#E6E4DF] bg-white py-4 text-xs text-[#64646E] no-print">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
              <div>
                <span className="font-semibold text-[#141417]">SIAGA OPS</span> • Sumber data kebencanaan:{" "}
                <span className="font-medium text-[#27272A]">
                  MAGMA Indonesia, PVMBG (Badan Geologi, Kementerian ESDM)
                </span>
              </div>
              <div>
                SIAGA OPS bukan kanal peringatan resmi dan tidak menerbitkan atau mengubah status bencana.
              </div>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
