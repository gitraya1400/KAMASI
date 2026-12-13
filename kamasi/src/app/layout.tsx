import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthContext";
import Navbar from "@/components/layout/Navbar";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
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
        className={`${plusJakartaSans.variable} ${geistMono.variable} font-sans antialiased siaga-bg text-[#334155] min-h-screen flex flex-col`}
      >
        <AuthProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-[#E2E8F0] bg-[#F7F9FC] py-4 text-xs text-[#64748B] no-print">
            <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
              <div>
                <span className="font-semibold text-[#17365D]">SIAGA OPS</span> • Sumber data kebencanaan:{" "}
                <span className="font-medium text-[#334155]">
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
