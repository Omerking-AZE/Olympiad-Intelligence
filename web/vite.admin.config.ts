import { copyFile } from "node:fs/promises";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const adminIndexHtmlPlugin: Plugin = {
  name: "admin-index-html",
  apply: "build",
  async closeBundle() {
    await copyFile(
      fileURLToPath(new URL("./dist-admin/admin.html", import.meta.url)),
      fileURLToPath(new URL("./dist-admin/index.html", import.meta.url)),
    );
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
