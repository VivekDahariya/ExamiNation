import { cpSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/* pdf.js needs its fonts, character maps and image decoders served as plain files, the letter reader its English data. */
function readerAssets() {
  const at = path => fileURLToPath(new URL(path, import.meta.url))
  return {
    name: 'reader-assets',
    config() {
      for (const dir of ['standard_fonts', 'cmaps', 'wasm']) {
        const to = at(`./public/pdfjs/${dir}`)
        if (!existsSync(to)) cpSync(at(`./node_modules/pdfjs-dist/${dir}`), to, { recursive: true })
      }
      const letters = at('./public/tesseract/eng.traineddata.gz')
      if (!existsSync(letters)) cpSync(at('./node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'), letters)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [readerAssets(), react()],
})
