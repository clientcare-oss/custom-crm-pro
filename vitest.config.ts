import { defineConfig } from "vitest/config";
import path from "path";

const templateRoot = path.resolve(import.meta.dirname);

export default defineConfig({
  root: templateRoot,
  resolve: {
    alias: {
      "@": path.resolve(templateRoot, "client", "src"),
      "@shared": path.resolve(templateRoot, "shared"),
      "@assets": path.resolve(templateRoot, "attached_assets"),
    },
  },
  test: {
    environment: "node",
    globalSetup: ["./server/_core/vitestGlobalSetup.ts"],
    setupFiles: ["./server/_core/vitestSetup.ts"],
    include: ["server/**/*.test.ts", "server/**/*.spec.ts"],
    testTimeout: 45000,
    retry: 1,
  },
});
