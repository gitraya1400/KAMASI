import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthContext";
import { CopilotProvider } from "@/components/copilot/CopilotContext";
import CopilotOverlay from "@/components/copilot/CopilotOverlay";
import RouteTransitionLoader from "@/components/ui/RouteTransitionLoader";
import Navbar from "@/components/layout/Navbar";
import AppFooter from "@/components/layout/AppFooter";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "KOMPAK — Koordinasi Operasional Mitigasi dan Penanganan Aksi Kebencanaan",
  description:
    "Sistem koordinasi operasional mitigasi dan penanganan aksi kebencanaan geologi antara ESDM (PVMBG/Pos PGA), Pemerintah Daerah, serta Relawan berbasis MAGMA Open API v2.",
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
          <CopilotProvider>
            <Suspense fallback={null}>
              <RouteTransitionLoader />
            </Suspense>
            <CopilotOverlay />
            <Navbar />
            <main className="flex-1">{children}</main>
            <AppFooter />
          </CopilotProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
