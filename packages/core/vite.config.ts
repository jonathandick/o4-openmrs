import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The browser only ever talks to its own origin. /openmrs is proxied to the backend,
// as the OpenMRS gateway does in production, so the session cookie is first-party.
const backend = process.env['OPENMRS_BACKEND'] ?? 'http://localhost:8080';
const proxy = { '/openmrs': { target: backend, changeOrigin: true } };

export default defineConfig({
  base: '/o4/',
  plugins: [react()],
  server: { port: 5173, proxy },
  preview: { port: 4173, proxy },
  build: { outDir: 'dist/app', sourcemap: true },
});
