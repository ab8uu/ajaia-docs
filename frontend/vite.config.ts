import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // In development the API runs separately on port 8000.
    proxy: { '/api': 'http://localhost:8000' },
  },
})
