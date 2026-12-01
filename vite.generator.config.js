import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The card generator: one script and one stylesheet, put into a single html file by tools/build.mjs.
// PDFFOLIO_BASE sets where the snippets it makes load the viewer from (a folder holding viewer.js and viewer.css).
const base = process.env.PDFFOLIO_BASE ? process.env.PDFFOLIO_BASE.replace(/\/?$/, '/') : undefined

export default defineConfig({
  plugins: [react()],
  define: { 'process.env.NODE_ENV': '"production"', ...(base ? { __PDFFOLIO_BASE__: JSON.stringify(base) } : {}) },
  build: {
    outDir: 'build/generator',
    emptyOutDir: true,
    cssCodeSplit: false,
    sourcemap: false,
    lib: { entry: 'generator/src/main.jsx', name: 'CardGen', formats: ['iife'], fileName: () => 'cardgen.js' },
    rollupOptions: { output: { assetFileNames: 'cardgen.[ext]' } },
  },
})
