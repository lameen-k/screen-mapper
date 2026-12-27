import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Not the port of the installed app, so that both can run. See `dev` in the package.json at the top.
const server = "http://127.0.0.1:4757";

export default defineConfig(({ mode }) => ({
  // The demo works from any folder of a website.
  base: mode === "demo" ? "./" : "/",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  server: { host: "127.0.0.1", port: 4758, strictPort: true, proxy: { "/api": server, "/mcp": server } },
  build: { outDir: mode === "demo" ? "dist-demo" : "dist", target: ["chrome120", "safari17"], chunkSizeWarningLimit: 1500 },
  test: { include: ["src/**/*.test.ts"] },
}));
