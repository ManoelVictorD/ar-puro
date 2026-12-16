import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    testTimeout: 60_000,
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts"],
      thresholds: { lines: 95, functions: 95, branches: 88, statements: 94 },
    },
    
    environment: "node",
    globals: true,
    include: ["src/**/*.test.ts"],
  },
});
