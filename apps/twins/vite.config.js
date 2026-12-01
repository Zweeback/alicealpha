import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Builds into the main site's public/ folder, so the existing Render service serves it at /twins/.
export default defineConfig({
  base: '/twins/',
  plugins: [react()],
  build: {
    outDir: fileURLToPath(new URL('../../public/twins', import.meta.url)),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
  server: { host: '0.0.0.0', proxy: { '/api': 'https://alicealpha.onrender.com', '/alice': 'https://alicealpha.onrender.com' } },
});
