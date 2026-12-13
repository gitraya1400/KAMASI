import type { OpsRole } from "@/lib/auth";

/** Akun demo (SIMULASI). Wilayah kerja memakai kode BPS kabupaten/kota. */
export interface DemoUser {
  id: string;
  email: string;
  name: string;
  role: OpsRole;
  institution: string;
  kabCodes: string[];
}

export const DEMO_USERS: DemoUser[] = [
  {
    id: "usr-esdm-pvmbg",
    email: "esdm.pvmbg@siagaops.local",
    name: "Tim Mitigasi PVMBG & Pos PGA",
    role: "esdm",
    institution: "PVMBG / Pos PGA (akun simulasi)",
    kabCodes: [],
  },
  {
    id: "usr-pemda-prov-sumbar",
    email: "pemda.sumbar@siagaops.local",
    name: "BPBD Provinsi Sumatera Barat",
    role: "pemda",
    institution: "BPBD Provinsi Sumatera Barat (simulasi)",
    kabCodes: [
      "1301", "1302", "1303", "1304", "1305", "1306", "1307", "1308", "1309", "1310", "1311", "1312",
      "1371", "1372", "1373", "1374", "1375", "1376", "1377",
    ],
  },
  {
    id: "usr-pemda-agam",
    email: "pemda.agam@siagaops.local",
    name: "BPBD Agam, Bukittinggi & Padang Panjang",
    role: "pemda",
    institution: "BPBD & Pemda Kab. Agam (simulasi)",
    kabCodes: ["1307", "1375", "1374"],
  },
  {
    id: "usr-pemda-td",
    email: "pemda.tanahdatar@siagaops.local",
    name: "BPBD Tanah Datar, Padang, Solok & Solok Selatan",
    role: "pemda",
    institution: "BPBD & Pemda Kab. Tanah Datar (simulasi)",
    kabCodes: ["1305", "1371", "1303", "1310"],
  },
  {
    id: "usr-relawan-sumbar",
    email: "relawan.sumbar@siagaops.local",
    name: "Andi Saputra",
    role: "relawan",
    institution: "Jaringan Relawan Sumbar (simulasi)",
    kabCodes: ["1307", "1305", "1375", "1374", "1371", "1303"],
  },
  {
    id: "usr-relawan-agam",
    email: "relawan.agam@siagaops.local",
    name: "Rizky Pratama",
    role: "relawan",
    institution: "Relawan Nagari Canduang · Agam (simulasi)",
    kabCodes: ["1307", "1375"],
  },
  {
    id: "usr-relawan-td",
    email: "relawan.td@siagaops.local",
    name: "Siti Rahma",
    role: "relawan",
    institution: "Komunitas Siaga X Koto · Tanah Datar (simulasi)",
    kabCodes: ["1305", "1374"],
  },
  {
    id: "usr-relawan-padang",
    email: "relawan.padang@siagaops.local",
    name: "Dedi Kurniawan",
    role: "relawan",
    institution: "TRC Relawan Koto Tangah · Padang (simulasi)",
    kabCodes: ["1371"],
  },
  {
    id: "usr-admin",
    email: "admin@siagaops.local",
    name: "Admin Teknis SIAGA OPS",
    role: "admin",
    institution: "Tim penyelenggara sistem (simulasi)",
    kabCodes: [],
  },
];
