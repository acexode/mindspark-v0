import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    // Many files load the whole content folder. With several doing it at once, 5 seconds fails tests that are right.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    setupFiles: ["./tests/setup.ts"],
    // Builds a stand-in content.db when the checkout has none (data/ is gitignored).
    globalSetup: ["./tests/global-setup.ts"],
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["node_modules/**", ".next/**", "tests/e2e/**"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
});
