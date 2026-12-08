import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  resolve: {
    // Match the tsconfig "@/*" -> "./*" path alias so tests can import app modules.
    alias: { "@": resolve(__dirname, ".") },
  },
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "eval/**/*.test.ts"],
  },
});
