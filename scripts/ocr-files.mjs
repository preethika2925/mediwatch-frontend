// Copies the photo-reading files out of node_modules, so the site serves them itself.
import { copyFileSync, mkdirSync } from 'node:fs'
const from = p => new URL(`../node_modules/${p}`, import.meta.url), to = p => new URL(`../public/ocr/${p}`, import.meta.url)
mkdirSync(to(''), { recursive: true })
copyFileSync(from('tesseract.js/dist/worker.min.js'), to('worker.min.js'))
for (const k of ['', '-simd', '-relaxedsimd']) copyFileSync(from(`tesseract.js-core/tesseract-core${k}-lstm.wasm.js`), to(`tesseract-core${k}-lstm.wasm.js`))
copyFileSync(from('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'), to('eng.traineddata.gz'))
