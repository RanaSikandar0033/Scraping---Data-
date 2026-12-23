import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// "npm run dev" serves the page on http://localhost:5173 and forwards /api to the backend.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:4321' } }
});
