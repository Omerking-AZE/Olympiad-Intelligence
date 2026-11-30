import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const adminIndexHtmlPlugin: Plugin = {
  name: "admin-index-html",
  generateBundle(_options, bundle) {
    const adminHtml = bundle["admin.html"];
    if (!adminHtml || adminHtml.type !== "asset") {
      throw new Error("Admin HTML entry was not emitted.");
    }
    this.emitFile({
      type: "asset",
      fileName: "index.html",
      source: adminHtml.source,
    });
  },
};

export default defineConfig({
  plugins: [react(), adminIndexHtmlPlugin],
  build: {
    outDir: "dist-admin",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL("./admin.html", import.meta.url)),
      },
    },
  },
});
