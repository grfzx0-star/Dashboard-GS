import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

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

export default defineConfig({
  plugins: [cspDevPlugin(), react()],
  build: { outDir: 'dist', sourcemap: false },
  test: {
    environment: 'node',
    setupFiles: ['./src/test-setup.js'],
  },
});
