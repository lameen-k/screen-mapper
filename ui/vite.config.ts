import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const server = "http://127.0.0.1:4747";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  server: { host: "127.0.0.1", port: 4748, strictPort: true, proxy: { "/api": server, "/mcp": server } },
  build: { target: ["chrome120", "safari17"], chunkSizeWarningLimit: 1500 },
  test: { include: ["src/**/*.test.ts"] },
});
