import { defineConfig } from 'vite';

// The same build as @squilp/react's (decision records 0065 and 0084): ES
// modules, one file per source file, and every CSS Module compiled into one
// styles.css. React, Squilp and @volleyxp/core stay external, so an app loads
// Squilp's styles.css beside this one. So does react-markdown: bundled here, it
// would be its browser version, which can't run on a server. Nothing is minified, so the code reads.
export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      cssFileName: 'styles',
    },
    cssCodeSplit: false,
    minify: false,
    sourcemap: true,
    emptyOutDir: true,
    rolldownOptions: {
      external: [/^react($|\/)/, /^react-dom($|\/)/, /^@squilp\/(core|react)($|\/)/, /^@volleyxp\/core($|\/)/, /^react-markdown($|\/)/],
      output: {
        preserveModules: true,
        preserveModulesRoot: 'src',
        entryFileNames: '[name].js',
      },
    },
  },
});
