// Shows a CV's PDF on the page. A record with no uploaded file gets one made from its details, and says so.
import { useEffect, useState } from 'react'
import { cvPdfUrl } from '../data/cvDoc'
import type { Profile } from '../data/profiles'

export default function CvViewer({ profile, name }: { profile: Profile; name: string }) {
  const [open, setOpen] = useState(false)
  const [blob, setBlob] = useState('')
  const uploaded = profile.cv.fileUrl?.startsWith('data:application/pdf') ? profile.cv.fileUrl : ''
  const made = !uploaded && !profile.cv.fileUrl // an upload that is not a PDF is only offered as a download

  useEffect(() => {
    if (!open) return
    let url = ''
    fetch(uploaded || cvPdfUrl(name, profile)).then((r) => r.blob()).then((b) => { url = URL.createObjectURL(b); setBlob(url) })
    return () => { if (url) URL.revokeObjectURL(url); setBlob('') }
  }, [open, uploaded, name, profile])

  if (!uploaded && !made) return null
  return (
    <div className="pf-viewer" onClick={(e) => e.stopPropagation()}>
      <button type="button" className="secondary small" onClick={() => setOpen(!open)}>{open ? 'Hide CV' : 'View CV (PDF)'}</button>
      {open && (
        <>
          {made && <small className="muted"> No file was uploaded, so this PDF is made from the details above.</small>}
          {blob && <iframe className="pf-pdf" src={blob} title={`${name} CV`} />}
          {blob && <a className="pf-file" href={blob} download={`${name} CV.pdf`}>Download</a>}
        </>
      )}
    </div>
  )
}
