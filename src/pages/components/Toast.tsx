// A small message in the corner (e.g. the firmware's reply to a command).
// It hides itself after 5 seconds. Render it once, at the top of the app.
import { useEffect } from 'react'
import { useStore } from '../../data/store'

const SHOW_MS = 5000

export default function Toast() {
  const toast = useStore((s) => s.toast)
  const dismiss = useStore((s) => s.dismissToast)

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(dismiss, SHOW_MS)
    return () => clearTimeout(t) // a newer toast restarts the timer
  }, [toast, dismiss])

  if (!toast) return null
  return (
    // key: each new toast re-mounts, so it slides in again
    <div key={toast.id} className={`toast ${toast.tone}`} role="status" onClick={dismiss}>
      {toast.text}
    </div>
  )
}
