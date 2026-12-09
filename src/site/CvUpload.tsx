// "Upload your CV": keeps the file, and for a PDF reads its text and hands back what it found, to fill the form.
import { useState } from 'react'
import { describeParsed, parseCv, type ParsedCv } from '../data/cvParse'
import { MAX_PDF_KB, isPdf, pdfText, toDataUrl } from '../data/cvPdf'

export interface Attached { name: string; url?: string }

export default function CvUpload({ onFile, onParsed }: { onFile: (a: Attached) => void; onParsed: (p: ParsedCv) => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setNote('')
    const keep = file.size <= MAX_PDF_KB * 1024
    try {
      onFile({ name: file.name, url: keep ? await toDataUrl(file) : undefined })
      if (!isPdf(file)) { setNote('Attached. Only PDFs are read for details, so fill the form in by hand.'); return }
      const text = (await pdfText(await file.arrayBuffer())).trim()
      if (!text) { setNote(`${keep ? 'Attached' : 'Too big to keep'}, but no text could be read (a scanned PDF?). Fill the form in by hand.`); return }
      const parsed = parseCv(text)
      onParsed(parsed)
      setNote(`${describeParsed(parsed)} Check it below${keep ? '' : `. The file is over ${MAX_PDF_KB} KB, so only its name is kept`}.`)
    } catch (e) {
      setNote(`Could not read that file${e instanceof Error ? `: ${e.message}` : ''}. Fill the form in by hand.`)
    } finally { setBusy(false) }
  }

  return (
    <label className="wide cv-upload">Upload CV (PDF is read and fills the form)
      <input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" disabled={busy} onChange={(e) => void pick(e.target.files?.[0])} />
      {busy && <small className="muted">Reading…</small>}
      {note && <small className="muted" role="status">{note}</small>}
    </label>
  )
}
