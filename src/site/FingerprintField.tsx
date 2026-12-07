// The hero's moving background: fingerprint ridges drawn in light lines on a
// sky blue. Two whorls sit off to the sides, so the ridges sweep round the
// middle of the screen; the middle is masked out in CSS (.fp-field), so the
// lines fade before they reach the text and pick up again past it.
// Each whorl is its own <svg> and only that element turns (a CSS transform),
// so the browser moves a finished picture instead of redrawing every line
// each frame.
const W = 1600
const H = 1000

/** One ridge: a wobbly loop around (cx, cy), with a gap like a real print. */
function ridge(cx: number, cy: number, r: number, i: number, squash: number): string {
  const pts: string[] = []
  const steps = 64
  for (let k = 0; k <= steps * 0.92; k++) {
    const a = (k / steps) * Math.PI * 2 + i * 0.31
    const wobble = 1 + 0.07 * Math.sin(3 * a + i * 0.45) + 0.035 * Math.sin(5 * a - i * 0.2)
    pts.push(`${(cx + Math.cos(a) * r * wobble).toFixed(1)},${(cy + Math.sin(a) * r * wobble * squash).toFixed(1)}`)
  }
  return 'M' + pts.join('L')
}

const WHORLS = [
  { cx: 260, cy: 760, squash: 0.78, n: 26 },
  { cx: 1380, cy: 220, squash: 0.85, n: 22 },
].map((w, wi) => ({
  ...w,
  d: Array.from({ length: w.n }, (_, i) => ridge(w.cx, w.cy, 26 + i * 27, i + wi * 7, w.squash)),
}))

export default function FingerprintField() {
  return (
    <div className="fp-field" aria-hidden="true">
      {WHORLS.map((w, wi) => (
        <svg
          key={wi}
          className="fp-whorl"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="xMidYMid slice"
          style={{ transformOrigin: `${(w.cx / W) * 100}% ${(w.cy / H) * 100}%` }}
        >
          {w.d.map((d, i) => <path key={i} d={d} />)}
        </svg>
      ))}
    </div>
  )
}
