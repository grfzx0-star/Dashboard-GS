import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Dev-only: let Vite's HMR websocket through the CSP declared in index.html.
// In production the strict meta CSP is shipped untouched.
function cspDevPlugin() {
  return {
    name: 'csp-dev',
    apply: 'serve',
    transformIndexHtml(html) {
      if (process.env.NODE_ENV === 'development') {
        return html.replace(
          /connect-src 'self'/,
          "connect-src 'self' ws://localhost:* http://localhost:*",
        );
      }
      return html;
    },
  };
}

// Build-time: stamp the service worker with a per-build cache version and a
// precache list that includes the hashed JS/CSS bundles (F-PWA-1, F-PWA-2).
function swManifestPlugin() {
  return {
    name: 'sw-manifest',
    apply: 'build',
    closeBundle() {
      const outDir = 'dist';
      const assets = readdirSync(join(outDir, 'assets')).map((f) => `/assets/${f}`);
      // The installable-PWA shell: manifest and icons live in public/ and are
      // copied verbatim into dist/.
      const icons = existsSync(join(outDir, 'icons'))
        ? readdirSync(join(outDir, 'icons')).map((f) => `/icons/${f}`)
        : [];
      const precache = ['/', '/index.html', '/manifest.webmanifest', ...icons, ...assets];
      const version = Date.now().toString(36);
      const swPath = join(outDir, 'sw.js');
      let sw = readFileSync(swPath, 'utf8');
      sw = sw.replace("const CACHE_VERSION = 'dev';", `const CACHE_VERSION = '${version}';`);
      sw = sw.replace(
        "const PRECACHE_URLS = ['/', '/index.html'];",
        `const PRECACHE_URLS = ${JSON.stringify(precache)};`,
      );
      writeFileSync(swPath, sw);
      console.log(`[sw-manifest] cache ${version}, ${precache.length} precached URLs`);
    },
  };
}

export default defineConfig({
  plugins: [cspDevPlugin(), react(), swManifestPlugin()],
  build: { outDir: 'dist', sourcemap: false },
  test: {
    environment: 'node',
    setupFiles: ['./src/test-setup.js'],
    // Playwright specs are not unit tests — they run through playwright test.
    exclude: ['node_modules/**', 'e2e/**', 'dist/**'],
  },
});
