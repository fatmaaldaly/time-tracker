import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // Tailwind runs as a Vite plugin. An inline (empty) PostCSS config stops Vite from picking up a
  // postcss.config.* from a parent folder outside the repo.
  css: { postcss: {} },
  // Pages load lazily; the shared start-up chunk (React, Radix, supabase-js, Zod) is ~270 kB gzipped,
  // fine for an internal manager tool.
  build: { chunkSizeWarningLimit: 1000 },
  server: { port: 5173 },
});
