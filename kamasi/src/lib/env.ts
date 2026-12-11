export type DataMode = "live" | "snapshot";

export interface ServerConfig {
  dataMode: DataMode;
  magmaBaseUrl: string;
  magmaAppId: string;
  magmaSecretKey: string;
  magmaWmsLayers: string;
  authSecret: string;
  phonePepper: string;
  demoStaffPassword: string;
  databaseUrl: string;
  cookieSecure: boolean;
  mapProvider: "leaflet" | "mapbox";
}

export function getServerConfig(): ServerConfig {
  if (typeof window !== "undefined") {
    throw new Error("getServerConfig() hanya boleh dipanggil di sisi server.");
  }

  const rawMode = (process.env.DATA_MODE ?? "snapshot").toLowerCase();
  const dataMode: DataMode = rawMode === "live" ? "live" : "snapshot";

  return {
    dataMode,
    magmaBaseUrl: (process.env.MAGMA_BASE_URL || "https://vsi.esdm.go.id/data").replace(/\/+$/, ""),
    magmaAppId: process.env.MAGMA_APP_ID || "",
    magmaSecretKey: process.env.MAGMA_SECRET_KEY || "",
    magmaWmsLayers: process.env.MAGMA_WMS_LAYERS || "",
    authSecret: process.env.AUTH_SECRET || "siagaops-dev-fallback-secret-must-be-changed",
    phonePepper: process.env.PHONE_PEPPER || "siagaops-dev-fallback-pepper-must-be-changed",
    demoStaffPassword: process.env.DEMO_STAFF_PASSWORD || "siaga-ops-2026",
    databaseUrl:
      process.env.DATABASE_URL || "postgresql://kamasi:kamasi_dev_password@localhost:5433/kamasi",
    cookieSecure: process.env.COOKIE_SECURE === "true",
    mapProvider: process.env.NEXT_PUBLIC_MAP_PROVIDER === "mapbox" ? "mapbox" : "leaflet",
  };
}
