import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["**/*.law.test.ts", "**/*.test.ts"],
    exclude: ["node_modules/**"],
  },
});
