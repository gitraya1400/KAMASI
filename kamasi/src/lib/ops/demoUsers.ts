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
    id: "usr-pemda-merapi",
    email: "pemda.merapi@siagaops.local",
    name: "BPBD Sleman, Magelang, Boyolali & Klaten",
    role: "pemda",
    institution: "BPBD Wilayah G. Merapi DIY–Jateng (simulasi)",
    kabCodes: ["3404", "3308", "3309", "3310"],
  },
  {
    id: "usr-pemda-lumajang",
    email: "pemda.lumajang@siagaops.local",
    name: "BPBD Kab. Lumajang (G. Semeru)",
    role: "pemda",
    institution: "BPBD Kabupaten Lumajang, Jawa Timur (simulasi)",
    kabCodes: ["3508"],
  },
  {
    id: "usr-pemda-lembata",
    email: "pemda.lembata@siagaops.local",
    name: "BPBD Kab. Lembata (G. Ili Lewotolok)",
    role: "pemda",
    institution: "BPBD Kabupaten Lembata, NTT (simulasi)",
    kabCodes: ["5308"],
  },
  {
    id: "usr-pemda-sangihe",
    email: "pemda.sangihe@siagaops.local",
    name: "BPBD Kep. Sangihe (G. Awu)",
    role: "pemda",
    institution: "BPBD Kab. Kepulauan Sangihe, Sulut (simulasi)",
    kabCodes: ["7103"],
  },
  {
    id: "usr-pemda-ternate",
    email: "pemda.ternate@siagaops.local",
    name: "BPBD Kota Ternate (G. Gamalama)",
    role: "pemda",
    institution: "BPBD Kota Ternate, Maluku Utara (simulasi)",
    kabCodes: ["8271"],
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
    id: "usr-relawan-merapi",
    email: "relawan.merapi@siagaops.local",
    name: "Relawan Lereng Merapi",
    role: "relawan",
    institution: "Jaringan relawan Sleman–Magelang–Boyolali–Klaten (simulasi)",
    kabCodes: ["3404", "3308", "3309", "3310"],
  },
  {
    id: "usr-relawan-semeru",
    email: "relawan.semeru@siagaops.local",
    name: "Relawan Siaga Semeru",
    role: "relawan",
    institution: "Komunitas relawan Lumajang, Jawa Timur (simulasi)",
    kabCodes: ["3508"],
  },
  {
    id: "usr-relawan-lembata",
    email: "relawan.lembata@siagaops.local",
    name: "Relawan Siaga Ile Ape",
    role: "relawan",
    institution: "Komunitas relawan Lembata, NTT (simulasi)",
    kabCodes: ["5308"],
  },
  {
    id: "usr-relawan-sangihe",
    email: "relawan.sangihe@siagaops.local",
    name: "Relawan Siaga Sangihe",
    role: "relawan",
    institution: "Komunitas relawan Kepulauan Sangihe, Sulut (simulasi)",
    kabCodes: ["7103"],
  },
  {
    id: "usr-relawan-ternate",
    email: "relawan.ternate@siagaops.local",
    name: "Relawan Siaga Gamalama",
    role: "relawan",
    institution: "Komunitas relawan Kota Ternate, Maluku Utara (simulasi)",
    kabCodes: ["8271"],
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
