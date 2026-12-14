import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages serves the site from /GoMoto/, so builds (and `vite preview`) use that base.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/GoMoto/' : '/',
  plugins: [react(), tailwindcss()],
}))
