import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Same-origin by default: the app calls /api and /ws on its own origin and
  // Vite proxies them to the stream server. This makes the page work via
  // LAN IPs and HTTPS tunnels (no localhost, no mixed-content blocks).
  const streamTarget = env.VITE_AVATAR_STREAM_URL || 'http://localhost:3001';
  const proxy = {
    '/api': { target: streamTarget, changeOrigin: true },
    '/ws': { target: streamTarget, ws: true, changeOrigin: true },
  };
  return {
    plugins: [react(), tailwindcss()],
    server: {
      allowedHosts: true,
      proxy,
    },
    preview: {
      proxy,
    },
  };
});
