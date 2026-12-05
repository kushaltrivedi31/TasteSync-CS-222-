import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      // Every server source file counts, including ones no test imports,
      // plus the shared logic the server uses.
      include: ["src/**/*.ts", "../shared/**/*.ts"],
      // Only the process entry point (reads env vars and calls listen) is left out;
      // createApp, which it wires up, is fully tested.
      exclude: ["src/index.ts", "**/*.d.ts"],
      allowExternal: true,
      reporter: ["text", "html", "json-summary", "lcov"],
      thresholds: { lines: 80, branches: 70 },
    },
  },
});
