import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': `${import.meta.dirname}/src` } },
  server: {
    port: 5174,
    strictPort: true,
    // Same address as the API, so the session cookie works. The Host header stays as the browser
    // sent it, because the API refuses changes that come from another origin.
    proxy: { '/api': { target: 'http://localhost:8090', changeOrigin: false } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    maxWorkers: 1,
  },
})
