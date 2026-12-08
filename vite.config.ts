import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// One self-contained dist/index.html that opens by double-click (no server needed).
export default defineConfig({ base: './', plugins: [viteSingleFile()], build: { assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000 } });
