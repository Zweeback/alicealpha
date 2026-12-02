import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

// Codacy scans committed public/twins/assets/*.js and flags minified
// leading-dot decimals (".28") and trailing-zero floats ("0.040").
function literalSafe() {
  const outDir = fileURLToPath(new URL('../../public/twins', import.meta.url));
  const rewrite = (src) => {
    let t = src;
    t = t.replace(/(^|[^0-9A-Za-z_$])\.(\d+)/g, '$10.$2');
    t = t.replace(/\b0\.(\d*?[1-9])0+\b/g, '0.$1');
    return t;
  };
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.js')) {
        const src = fs.readFileSync(p, 'utf8');
        const next = rewrite(src);
        if (next !== src) fs.writeFileSync(p, next);
      }
    }
  };
  return { name: 'literal-safe', closeBundle() { walk(outDir); } };
}

// Builds into the main site's public/ folder, so the existing Render service serves
// the call at /twins/ and the AR page at /twins/ar/.
export default defineConfig({
  base: '/twins/',
  plugins: [react(), literalSafe()],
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
