// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// One ES module, and its style sheet, for each enhancement (Web.enhancement): GIZLANG_ELEMENT=chart builds dist/chart.js, desktop
// builds dist/desktop.js, terminal builds dist/terminal.js, voice builds dist/voice.js.
import { defineConfig } from "vite";

const entry = process.env.GIZLANG_ELEMENT;
if (!["chart", "desktop", "terminal", "voice"].includes(entry)) throw new Error("Set GIZLANG_ELEMENT to chart, desktop, terminal or voice");
export default defineConfig({
  // A library may read NODE_ENV: production.
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    emptyOutDir: entry === "chart",
    lib: { entry: `src/${entry}.js`, formats: ["es"], fileName: () => `${entry}.js`, cssFileName: entry },
    target: "es2022",
    // One file: the shell serves a single module, so lazy chunks go inline.
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
