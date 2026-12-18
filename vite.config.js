import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // './' for the Capacitor app; the Pages workflow sets VITE_BASE.
  base: process.env.VITE_BASE || './',
  server: {
    host: true,
    port: 5173,
    watch: {
      // Native build output is rewritten by `cap sync`; watching it causes
      // Windows EBUSY crashes and pointless HMR reloads.
      ignored: [
        '**/android/**',
        '**/dist/**',
        '**/out/**',
        '**/my-video/**',
        '**/video-assets/**'
      ]
    }
  }
})
