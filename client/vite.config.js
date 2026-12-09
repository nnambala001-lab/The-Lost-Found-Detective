import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [tailwind()],
  css: { postcss: { plugins: [] } },
  server: { allowedHosts: [".v0.build"] },
});
