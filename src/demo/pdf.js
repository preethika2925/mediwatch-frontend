// Writes the sample report PDFs, so the preview and download buttons open a real file.
const safe = s => String(s ?? '').replace(/[–—]/g, '-').replace(/µ/g, 'u').replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, '\\$&')
export function reportPdf(r, results, patient) {
  const o = [], text = (x, y, s, size = 11, font = 'F1', rgb = '0.05 0.14 0.25') => o.push(`BT /${font} ${size} Tf ${rgb} rg ${x} ${y} Td (${safe(s)}) Tj ET`)
  o.push('0.05 0.14 0.25 rg 0 782 595 60 re f'); text(40, 806, 'MediWatch AI Demonstration Laboratory', 17, 'F2', '1 1 1')
  o.push('1 0.96 0.82 rg 40 742 515 26 re f'); text(50, 751, 'SIMULATED DATA - sample report for development testing. Not a real patient.', 11, 'F2', '0.48 0.34 0')
  const title = { blood: 'Blood test report', urine: 'Urine test report', ecg: 'ECG report', laboratory: 'Laboratory report', diagnostic: 'Diagnostic report' }[r.category]
  text(40, 712, title, 16, 'F2'); text(40, 690, `Patient: ${patient.name}   ID: ${patient.code}`); text(40, 673, `Test date: ${r.test_date}`)
  let y = 640
  if (results.length) {
    o.push(`0.92 0.96 1 rg 40 ${y - 7} 515 22 re f`)
    ;[['Test', 48], ['Result', 250], ['Unit', 330], ['Reference range', 430]].forEach(([h, x]) => text(x, y, h, 11, 'F2'))
    for (const x of results) { y -= 24; text(48, y, x.name); text(250, y, x.value, 11, 'F2'); text(330, y, x.unit); text(430, y, x.ref_low != null && x.ref_high != null ? `${x.ref_low} - ${x.ref_high}` : x.ref_high != null ? `< ${x.ref_high}` : ''); o.push(`0.85 0.9 0.95 RG 40 ${y - 8} m 555 ${y - 8} l S`) }
  }
  if (r.category === 'ecg') { // a drawn example trace, not a recording
    y -= 130; o.push('0.98 0.88 0.88 RG 0.5 w'); for (let x = 40; x <= 555; x += 10.3) o.push(`${x.toFixed(1)} ${y} m ${x.toFixed(1)} ${y + 100} l S`); for (let k = 0; k <= 100; k += 10) o.push(`40 ${y + k} m 555 ${y + k} l S`)
    const beat = [[0, 0], [14, 0], [19, 7], [24, 0], [30, 0], [33, -6], [37, 52], [41, -14], [45, 0], [56, 0], [64, 13], [72, 0], [85.8, 0]]
    o.push(`0.05 0.14 0.25 RG 1.2 w 40 ${y + 38} m`); for (let b = 0; b < 6; b++) for (const [dx, dy] of beat) o.push(`${(40 + b * 85.8 + dx).toFixed(1)} ${y + 38 + dy} l`); o.push('S'); text(40, y - 16, 'Drawn example trace', 9)
    y -= 20
  }
  if (r.remarks) text(40, y - 34, `Remarks: ${r.remarks}`)
  const body = o.join('\n'), parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 5 0 R/F2 6 0 R>>>>/Contents 4 0 R>>', `<</Length ${body.length}>>\nstream\n${body}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold>>']
  let out = '%PDF-1.4\n'; const at = parts.map((p, i) => { const n = out.length; out += `${i + 1} 0 obj\n${p}\nendobj\n`; return n }), start = out.length
  out += `xref\n0 7\n0000000000 65535 f \n${at.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size 7/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`
  return new Blob([out], { type: 'application/pdf' })
}
