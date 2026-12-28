import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      // The portal is its own page, so visitors never download it.
      input: { main: 'index.html', admin: 'admin/index.html' },
    },
  },
})
