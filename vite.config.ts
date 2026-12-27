import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'latent-entry',
      // Only static servers need the launcher. Vite serves public/ at the app root.
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return html
            .replace('./scripts/live-server.js', './src/main.tsx')
            .replace('./public/latent.svg', './latent.svg')
        },
      },
    },
  ],
  build: { sourcemap: false },
})
