import { defineConfig } from 'vite';
// Its own port, so it runs beside the first portfolio. Relative paths, so the build runs from any folder.
export default defineConfig({ base: './', server: { port: 5174, strictPort: true }, build: { chunkSizeWarningLimit: 1200, assetsInlineLimit: 0 } });
