// Reads result tables from uploaded reports, inside the browser. Nothing is uploaded anywhere.
const NUM = '\\d+(?:[.,]\\d+)*'
const LINE = new RegExp(`^(.*?[A-Za-z)])\\s*[:\\s]\\s*([<>]?\\s*${NUM})\\s*(?:\\b(H|L|High|Low)\\b)?\\s*(.*)$`)
const RANGE = new RegExp(`\\(?\\[?(${NUM})\\s*(?:-|–|—|to)\\s*(${NUM})\\)?\\]?`)
const LIMIT = new RegExp(`(<|>|≤|≥|less than|up to|more than)\\s*=?\\s*(${NUM})`, 'i')
const UNIT = /^(%|[a-zµμ°\/\^\d.]*(?:\/|g|L|mol|U|sec|mm|fl|pg|bpm|ratio|lakh|cumm|cells)[a-zA-Z0-9µμ\/\^.³²]*(?:\s?(?:cells)?\/[a-zA-Zµμ³]+)?)/i
const SKIP = /\b(date|age|phone|mobile|page|patient|sample|report|ref(?:erred)? by|address|reg|bill|dr|doctor|id|time|collected|lab no)\b/i
const num = s => { const v = parseFloat(s.replace(/,/g, '')); return Number.isFinite(v) ? v : null }

export function parseLine(line, base = 1) {
  const clean = line.replace(/\s+/g, ' ').trim()
  const m = LINE.exec(clean)
  if (!m || SKIP.test(m[1]) || m[1].length > 60) return null
  const name = m[1].replace(/[:\s.-]+$/, '').trim(), value = m[2].replace(/\s/g, ''), rest = m[4].trim()
  const range = RANGE.exec(rest), limit = !range && LIMIT.exec(rest)
  const before = range ? rest.slice(0, range.index) : limit ? rest.slice(0, limit.index) : rest
  const unit = UNIT.exec(before.trim())?.[0] || null
  if (!unit && !range && !limit) return null // a sentence with a number, not a result
  let low = null, high = null
  if (range) { low = num(range[1]); high = num(range[2]) }
  else if (limit) { if (/>|≥|more/i.test(limit[1])) low = num(limit[2]); else high = num(limit[2]) }
  const confidence = base * (unit && (range || limit) ? 0.95 : 0.6)
  return { name, value, value_num: /[<>]/.test(value) ? null : num(value), unit, ref_low: low, ref_high: high,
    ref_text: range?.[0] || limit?.[0] || null, confidence: Math.round(confidence * 100) / 100 }
}

export function parseLines(lines) {
  const results = [], remarks = []
  let inRemarks = false
  for (const { text, conf } of lines) {
    if (/^\s*(remarks?|impression|interpretation|comments?|conclusion)\b/i.test(text)) inRemarks = true
    if (inRemarks) { remarks.push(text.trim()); continue }
    const r = parseLine(text, conf)
    if (r) results.push(r)
  }
  return { results, remarks: remarks.join(' ').replace(/^remarks?\s*:?\s*/i, '').slice(0, 1500) || null }
}

async function pdfLines(buf) {
  const { getDocumentProxy } = await import('unpdf')
  const pdf = await getDocumentProxy(new Uint8Array(buf)), lines = []
  for (let i = 1; i <= Math.min(pdf.numPages, 20); i++) {
    const { items } = await (await pdf.getPage(i)).getTextContent(), rows = []
    for (const it of items) {
      if (!it.str?.trim()) continue
      const y = it.transform[5], row = rows.find(r => Math.abs(r.y - y) < 3)
      if (row) row.parts.push([it.transform[4], it.str]); else rows.push({ y, parts: [[it.transform[4], it.str]] })
    }
    rows.sort((a, b) => b.y - a.y).forEach(r => lines.push({ text: r.parts.sort((a, b) => a[0] - b[0]).map(p => p[1]).join(' '), conf: 1 }))
  }
  return lines
}

// Photos: the reader and its language file are served from this site (public/ocr), not from another company's server.
async function imageLines(buf, mime) {
  const { createWorker } = await import('tesseract.js'), base = `${location.origin}/ocr`
  const worker = await createWorker('eng', 1, { workerPath: `${base}/worker.min.js`, workerBlobURL: false, corePath: base, langPath: base, gzip: true, cacheMethod: 'none' })
  try {
    const { data: out } = await worker.recognize(new Blob([buf], { type: mime }), {}, { blocks: true })
    return (out.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).map(l => ({ text: l.text, conf: l.confidence / 100 }))
  } finally { await worker.terminate() }
}

export async function extract(buf, mime) {
  const pdf = mime === 'application/pdf'
  return { method: pdf ? 'PDF text' : 'OCR', ...parseLines(pdf ? await pdfLines(buf) : await imageLines(buf, mime)) }
}
export function sniff(b) {
  const starts = (...x) => x.every((v, i) => b[i] === v)
  return starts(0x25, 0x50, 0x44, 0x46, 0x2d) ? 'application/pdf' : starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? 'image/png' : starts(0xff, 0xd8, 0xff) ? 'image/jpeg' : null
}
