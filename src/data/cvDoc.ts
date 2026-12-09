// Builds a plain one-page PDF CV from a record, so people without an uploaded file still have one to open.
// Text only (Helvetica), laid out with the headings cvParse.ts looks for, so it reads back the same way.
import type { Profile } from './profiles'

const ascii = (s: string) => s.replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/₹/g, 'Rs ').replace(/[^\x20-\x7e]/g, '?')
const esc = (s: string) => ascii(s).replace(/[\\()]/g, (c) => `\\${c}`)

export function cvLines(name: string, p: Profile): { text: string; size: number }[] {
  const out: { text: string; size: number }[] = [{ text: name, size: 20 }, { text: p.cv.headline, size: 12 }, { text: '', size: 10 }]
  const head = (t: string) => out.push({ text: '', size: 8 }, { text: t, size: 13 })
  head('EDUCATION'); out.push({ text: p.cv.education || 'Not given', size: 10 })
  head('SKILLS'); out.push({ text: p.cv.skills.join(', ') || 'Not given', size: 10 })
  head('EXPERIENCE')
  if (!p.cv.jobs.length) out.push({ text: 'None yet', size: 10 })
  for (const j of p.cv.jobs) out.push({ text: `${j.role} at ${j.employer}, ${j.from}-${j.to}`, size: 10 })
  out.push({ text: `${p.cv.years} years of experience`, size: 10 })
  head('CERTIFICATES')
  if (!p.certificates.length) out.push({ text: 'None yet', size: 10 })
  for (const c of p.certificates) out.push({ text: `${c.title} - ${c.issuer}${c.year ? `, ${c.year}` : ''}`, size: 10 })
  return out
}

/** A one-page PDF as a data: URL. */
export function cvPdfUrl(name: string, p: Profile): string {
  let stream = 'BT\n'
  let first = true
  for (const l of cvLines(name, p)) {
    const step = Math.round(l.size * 1.5)
    stream += `/F1 ${l.size} Tf\n${first ? '56 800 Td' : `0 -${step} Td`}\n(${esc(l.text)}) Tj\n`
    first = false
  }
  stream += 'ET'
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const at: number[] = []
  objs.forEach((o, i) => { at.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = pdf.length
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return `data:application/pdf;base64,${btoa(pdf)}`
}
