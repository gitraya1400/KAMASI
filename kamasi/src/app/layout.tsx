import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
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

const NAMA_APLIKASI = "KOMPAK";
const JUDUL_LENGKAP = "KOMPAK - Koordinasi Operasional Mitigasi dan Penanganan Aksi Kebencanaan";
const DESKRIPSI =
  "Sistem koordinasi operasional mitigasi dan penanganan aksi kebencanaan geologi antara ESDM (PVMBG/Pos PGA), Pemerintah Daerah, serta Relawan berbasis MAGMA Open API v2.";

/** Basis URL untuk tautan absolut gambar pratinjau; jatuh ke localhost bila PUBLIC_BASE_URL kosong atau tidak sah. */
function basisUrl(): URL {
  try {
    return new URL(process.env.PUBLIC_BASE_URL || "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: basisUrl(),
  title: {
    default: JUDUL_LENGKAP,
    template: `%s - ${NAMA_APLIKASI}`,
  },
  description: DESKRIPSI,
  applicationName: NAMA_APLIKASI,
  keywords: [
    "KOMPAK",
    "mitigasi bencana",
    "gunung api",
    "MAGMA Indonesia",
    "PVMBG",
    "ESDM",
    "BPBD",
    "relawan",
    "koordinasi kebencanaan",
  ],
  authors: [{ name: "Tim KOMPAK" }],
  creator: "Tim KOMPAK",
  category: "government",
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: NAMA_APLIKASI,
    title: JUDUL_LENGKAP,
    description: DESKRIPSI,
    url: "/",
    images: [{ url: "/images/logo-kompak.png", width: 888, height: 649, alt: "Logo KOMPAK" }],
  },
  twitter: {
    card: "summary",
    title: JUDUL_LENGKAP,
    description: DESKRIPSI,
    images: ["/images/logo-kompak.png"],
  },
  appleWebApp: {
    capable: true,
    title: NAMA_APLIKASI,
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#17365D",
  width: "device-width",
  initialScale: 1,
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
