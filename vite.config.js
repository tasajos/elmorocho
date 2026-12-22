import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En desarrollo, /api va a la API local (npm run dev la arranca en el puerto 4100).
export default defineConfig({
  plugins: [react()],
  base: './',
  server: { proxy: { '/api': 'http://localhost:4100' } },
})
