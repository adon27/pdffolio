import { defineConfig } from 'vite'

// Builds the viewer: dist/viewer.js (one self-running script) and dist/viewer.css.
export default defineConfig({
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    cssCodeSplit: false,
    sourcemap: false,
    assetsInlineLimit: 0,
    lib: { entry: 'src/main.js', name: 'PdfFolio', formats: ['iife'], fileName: () => 'viewer.js' },
    rollupOptions: { output: { assetFileNames: 'viewer.[ext]' } },
  },
})
