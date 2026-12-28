import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  server: {
    watch: {
      // Docker Desktop on Windows doesn't forward file events across the bind mount.
      usePolling: true,
    },
  },
})
