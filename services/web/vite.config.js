import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, `npm run dev` forwards /api to a running stack on localhost:8081.
// base './': the page finds its files relative to <base href>, so one build works under / and under /staging.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:8081' } },
});
