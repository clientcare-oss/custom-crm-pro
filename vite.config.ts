import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

export default defineConfig(({ command, mode }) => {
  const isProd =
    command === "build" || mode === "production" || process.env.NODE_ENV === "production";
  const plugins = [react(), tailwindcss(), ...(!isProd ? [jsxLocPlugin()] : [])];

  return {
    plugins,
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "client", "src"),
        "@shared": path.resolve(import.meta.dirname, "shared"),
        "@assets": path.resolve(import.meta.dirname, "attached_assets"),
      },
    },
    envDir: path.resolve(import.meta.dirname),
    root: path.resolve(import.meta.dirname, "client"),
    publicDir: path.resolve(import.meta.dirname, "client", "public"),
    build: {
      outDir: path.resolve(import.meta.dirname, "dist/public"),
      emptyOutDir: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules")) {
              if (
                id.includes("maplibre-gl") ||
                id.includes("pmtiles") ||
                id.includes("us-atlas") ||
                id.includes("d3-geo") ||
                id.includes("topojson")
              ) {
                return "vendor-maps";
              }
              if (
                id.includes("pdfjs-dist") ||
                id.includes("pdf-lib") ||
                id.includes("jspdf") ||
                id.includes("tesseract")
              ) {
                return "vendor-pdf-ocr";
              }
              if (id.includes("@clerk")) {
                return "vendor-clerk";
              }
              if (id.includes("framer-motion") || id.includes("motion-dom")) {
                return "vendor-motion";
              }
              if (id.includes("lucide-react")) {
                return "vendor-icons";
              }
              if (id.includes("recharts") || id.includes("d3-")) {
                return "vendor-charts";
              }
              if (id.includes("@radix-ui")) {
                return "vendor-radix";
              }
              if (id.includes("@tanstack") || id.includes("@trpc") || id.includes("superjson")) {
                return "vendor-data";
              }
            }
          },
        },
      },
    },
    server: {
      host: true,
      allowedHosts: true,
      fs: {
        strict: true,
        deny: ["**/.*"],
      },
    },
  };
});

