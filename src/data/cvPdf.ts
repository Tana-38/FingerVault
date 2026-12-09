// Reads the text out of a PDF in the browser (pdf.js), so the CV parser can fill in the form.
// Scanned PDFs (pictures of text) have no text to read; those come back empty and the form is filled by hand.
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export const MAX_PDF_KB = 1500 // kept in localStorage, which holds about 5 MB in all

/** Text of every page, one line per visual line. */
export async function pdfText(data: ArrayBuffer): Promise<string> {
  const doc = await pdfjs.getDocument({ data: data.slice(0) }).promise
  const pages: string[] = []
  for (let n = 1; n <= Math.min(doc.numPages, 10); n++) {
    const content = await (await doc.getPage(n)).getTextContent()
    let line = ''
    let lastY: number | null = null
    const lines: string[] = []
    for (const item of content.items) {
      if (!('str' in item)) continue
      const y = item.transform[5]
      if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = '' }
      line += (line && !line.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') + item.str
      lastY = y
      if (item.hasEOL) { lines.push(line); line = ''; lastY = null }
    }
    lines.push(line)
    pages.push(lines.join('\n'))
  }
  return pages.join('\n')
}

/** A File as a data: URL, to keep in the browser and show again later. */
export function toDataUrl(file: Blob): Promise<string> {
  return new Promise((ok, no) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result))
    r.onerror = () => no(r.error)
    r.readAsDataURL(file)
  })
}

export const isPdf = (f: { type: string; name: string }) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
