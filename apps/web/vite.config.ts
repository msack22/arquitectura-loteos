/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: { "/api": "http://127.0.0.1:3101" },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/pruebas/configurar.ts"],
    css: { modules: { classNameStrategy: "non-scoped" } },
  },
});
