/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: { "/api": { target: "http://127.0.0.1:3101", changeOrigin: false } },
  },
  // Copia de prueba (build): se puede compartir con un túnel rápido de Cloudflare. El servidor de desarrollo no.
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
    allowedHosts: [".trycloudflare.com"],
    proxy: { "/api": { target: "http://127.0.0.1:3101", changeOrigin: false } },
    headers: {
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/pruebas/configurar.ts"],
    css: { modules: { classNameStrategy: "non-scoped" } },
  },
});
