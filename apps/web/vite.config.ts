/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** En las copias de prueba (VITE_VERSION_DE_PRUEBA=1) la página pide a los buscadores que no la indexen. */
const noIndexarCopiaDePrueba = (): Plugin => ({
  name: "no-indexar-copia-de-prueba",
  apply: "build",
  transformIndexHtml: () =>
    process.env.VITE_VERSION_DE_PRUEBA === "1"
      ? [{ tag: "meta", attrs: { name: "robots", content: "noindex, nofollow" }, injectTo: "head" }]
      : [],
});

export default defineConfig({
  plugins: [react(), noIndexarCopiaDePrueba()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: { "/api": { target: "http://127.0.0.1:3101", changeOrigin: false } },
  },
  // El visor de fotos 360 (Photo Sphere Viewer + three.js, ~630 kB) es un archivo aparte que se baja solo al abrir una
  // foto; el resto del sitio queda por debajo de este límite.
  build: { chunkSizeWarningLimit: 700 },
  // Copia de prueba (build): se comparte con el túnel de revisión (as.devnex.com.ar) o uno rápido. El servidor de desarrollo no.
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
    allowedHosts: [".trycloudflare.com", "as.devnex.com.ar"],
    proxy: { "/api": { target: "http://127.0.0.1:3101", changeOrigin: false } },
    headers: {
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      // `vite preview` solo sirve copias de prueba: que ningún buscador las indexe.
      "X-Robots-Tag": "noindex, nofollow",
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/pruebas/configurar.ts"],
    css: { modules: { classNameStrategy: "non-scoped" } },
  },
});
