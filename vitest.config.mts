import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    // A survey runs about a hundred checks. A busy laptop or a small build server needs more than five seconds for it.
    testTimeout: 30_000, include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"] },
});
