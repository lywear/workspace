import { defineConfig, normalizePath } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { viteStaticCopy } from 'vite-plugin-static-copy'

const pdfAssets = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))

export default defineConfig({ base: './', plugins: [react(), tailwindcss(), viteStaticCopy({
  targets: ['cmaps', 'standard_fonts', 'wasm', 'iccs'].map(folder => ({ src: normalizePath(resolve(pdfAssets, folder)), dest: 'pdf-assets' })),
})] })
