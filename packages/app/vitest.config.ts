import path from "path";
import { defineConfig } from "vitest/config";

const bracketSrc = path.resolve(__dirname, "../bracket/src");

export default defineConfig({
  // Next compiles JSX itself; tests need the automatic runtime so files needn't import React.
  esbuild: { jsx: "automatic" },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      // Resolved from source, like Next does (see next.config.ts).
      "@volley/bracket-model": path.join(bracketSrc, "bracket-model/index.ts"),
      "@volley/bracket": path.join(bracketSrc, "index.ts"),
    },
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
