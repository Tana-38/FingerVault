import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Vite builds and serves the app. Vitest (the test runner) reads the same file.
export default defineConfig({
  plugins: [react()],
})
