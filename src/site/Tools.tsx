// What FingerVault is built with: a grid of tiles, each with the tool's logo
// and name, that pop in one after another (data-stagger, motion.ts). Laid
// out like the tools grid on pleurat.com. The list lives in tools-data.ts.
import { TOOLS } from './tools-data'

export default function Tools({ notes = false }: { notes?: boolean }) {
  return (
    <div className="tools" data-stagger>
      {TOOLS.map((t) => (
        <div key={t.name} className="tool" style={{ '--tool': t.color } as React.CSSProperties}>
          <span className="tool-mark">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.path} /></svg>
          </span>
          <span className="tool-name">{t.name}</span>
          {notes && <span className="tool-note">{t.note}</span>}
        </div>
      ))}
    </div>
  )
}
