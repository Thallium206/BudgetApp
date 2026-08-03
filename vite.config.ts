import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const standaloneWebBuild = process.env.BUDGETAPP_STANDALONE === "1";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: standaloneWebBuild
    ? {
        assetsInlineLimit: () => true,
        rollupOptions: {
          output: {
            inlineDynamicImports: true,
          },
        },
      }
    : undefined,
  test: {
    environment: "jsdom",
    exclude: [
      "node_modules/**",
      "dist/**",
      "web-release/**",
      "private-data/**",
      ".tmp*/**",
      ".codex-tmp/**",
    ],
    globals: true,
  },
});
