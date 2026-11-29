import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * Node 25 and later have a `localStorage` of their own, switched on by default, and without
 * `--localstorage-file` it is undefined. It is a global, so it hides jsdom's: every jsdom test that
 * touches `window.localStorage` failed on Node 26 ("Cannot read properties of undefined"). Turning
 * Node's off in the test workers gives jsdom its own back. Only where this Node knows the flag (from
 * 22.4), since an unknown flag stops a worker from starting.
 */
const NODE_STORAGE_OFF = process.allowedNodeEnvironmentFlags.has("--no-experimental-webstorage") ? ["--no-experimental-webstorage"] : [];

export default defineConfig({
  // The automatic JSX runtime, so component tests don't each need `import React`.
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    // .tsx included too — component tests would otherwise be silently skipped, which is
    // indistinguishable from passing.
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx", "src/**/*.test.ts", "src/**/*.test.tsx"],
    // Node by default (the sim/economy suites are pure and fast); component tests opt into jsdom
    // per file with a `@vitest-environment jsdom` docblock.
    environment: "node",
    // The default pool is forks; threads too, should a run choose it.
    poolOptions: { forks: { execArgv: NODE_STORAGE_OFF }, threads: { execArgv: NODE_STORAGE_OFF } },
  },
});
