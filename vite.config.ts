import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './': the built site works from any folder, including a GitHub Pages project page (user.github.io/repo/).
export default defineConfig({
  base: './',
  plugins: [react()],
})
