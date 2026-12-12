import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import process from "node:process";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": process.env.FIREFLY_API_URL || "http://127.0.0.1:8765" },
  },
  build: { chunkSizeWarningLimit: 900 },
});
