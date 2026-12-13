// Diadaptasi dari EasyUI (https://easyui.site) © 2026 Suraj Maurya, lisensi MIT (lihat LICENSE di folder ini).
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
