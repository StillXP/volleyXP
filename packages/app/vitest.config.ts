import { defineConfig } from "vitest/config";

export default defineConfig({
  // Next compiles JSX itself; tests need the automatic runtime so files needn't import React.
  esbuild: { jsx: "automatic" },
  resolve: {
    dedupe: ["react", "react-dom"],
  },
  test: {
    environment: "node",
    // Worker threads sometimes crash or hang Node 24 on Windows with this Vitest.
    pool: "forks",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // Lock In ships bundler-style ESM (extensionless imports); let Vite transform it.
    server: { deps: { inline: [/@lockin\//] } },
  },
});
