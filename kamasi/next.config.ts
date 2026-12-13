import path from "node:path";
import type { NextConfig } from "next";

const projectRoot = path.resolve(process.cwd());
const isVercel = Boolean(process.env.VERCEL);

const nextConfig: NextConfig = {
  ...(isVercel ? {} : { output: "standalone" as const }),
  poweredByHeader: false,
  serverExternalPackages: ["pg"],
  outputFileTracingRoot: projectRoot,
  outputFileTracingIncludes: {
    "/**": [
      "./data/gazetteer/**",
      "./data/snapshot/**",
      "./data/ujiemas/**",
      "./data/ujimundur/**",
    ],
  },
  outputFileTracingExcludes: {
    "/**": ["./data/worldpop/**", "./uploads/**"],
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // SAMEORIGIN: situs lain tidak bisa membingkai halaman (clickjacking); pratinjau internal tetap bisa
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Kamera lewat pemilih berkas (bukan getUserMedia); lokasi dipakai form lapor relawan
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
    ];
  },
  turbopack: {
    root: projectRoot,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
