import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Builds into the main site's public/ folder, so the existing Render service serves
// the call at /twins/ and the AR page at /twins/ar/.
export default defineConfig({
  base: '/twins/',
  plugins: [react()],
  build: {
    outDir: fileURLToPath(new URL('../../public/twins', import.meta.url)),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        ar: fileURLToPath(new URL('./ar/index.html', import.meta.url)),
      },
    },
  },
  server: { host: '0.0.0.0', proxy: { '/api': 'https://alicealpha.onrender.com', '/alice': 'https://alicealpha.onrender.com' } },
});
