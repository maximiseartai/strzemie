import { defineConfig } from 'vite';

export default defineConfig({
  ssr: { noExternal: true },
  build: { ssr: 'src/agent/stdio.ts', outDir: 'dist', emptyOutDir: true, target: 'node24', minify: true, rolldownOptions: { output: { entryFileNames: 'agent.mjs', codeSplitting: false } } },
});
