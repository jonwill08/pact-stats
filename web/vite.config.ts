import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub project pages serves the site at /pact-stats/. Hash routes keep
// player, team and game links working without a 404 fallback.
export default defineConfig({
  base: '/pact-stats/',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
