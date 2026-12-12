// Memasang pemuat TypeScript sederhana agar `node --test` bisa menjalankan berkas .ts di Node 20+
// (tanpa tsx/ts-node). Alias "@/..." diarahkan ke src/.
import { register } from "node:module";

register("./ts-loader.mjs", import.meta.url);
