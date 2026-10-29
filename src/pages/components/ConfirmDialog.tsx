// A pop-up that only confirms once the user types an exact word (e.g. "WIPE").
import { useState } from 'react'

interface Props {
  title: string
  message: string
  word: string                       // what the user must type
  onConfirm: (typed: string) => void
  onCancel: () => void
}

export default function ConfirmDialog({ title, message, word, onConfirm, onCancel }: Props) {
  const [typed, setTyped] = useState('')

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      {/* stopPropagation: clicks inside the box must not close it */}
      <div className="dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p>{message}</p>
        <p>
          Type <b>{word}</b> to confirm:
        </p>
        <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} />
        <div className="row" style={{ marginTop: 10 }}>
          <button disabled={typed !== word} onClick={() => onConfirm(typed)}>
            Confirm
          </button>
          <button onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
