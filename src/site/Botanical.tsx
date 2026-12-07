// Hand-drawn hibiscus and tropical leaves for the corners of sections, after
// the botanical mock the site is styled on. Pure SVG, so they stay sharp and
// take the palette. Each leaf and flower sways a little (CSS, .sway).
// `side` mirrors the cluster for the right-hand corner.

const PETAL =
  'M0,0 C-30,-18 -54,-64 -40,-96 C-32,-112 -16,-106 -8,-118 C0,-126 12,-112 20,-116 C38,-118 54,-84 38,-56 C28,-36 14,-14 0,0Z'
const LEAF = 'M0,0 C34,-60 36,-170 0,-260 C-36,-170 -34,-60 0,0Z'
const VEINS = Array.from({ length: 9 }, (_, i) => {
  const y = -30 - i * 24
  const w = 26 - Math.abs(i - 3.5) * 3.4
  return `M0,${y} q${w * 0.6},-10 ${w},-26 M0,${y} q${-w * 0.6},-10 ${-w},-26`
}).join(' ')

function Hibiscus({ x, y, s = 1, r = 0, delay = 0 }: { x: number; y: number; s?: number; r?: number; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <g className="sway" style={{ animationDelay: `${delay}s` }}>
        {[0, 72, 144, 216, 288].map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <path d={PETAL} fill="url(#bt-petal)" stroke="#c9566f" strokeWidth="1.2" />
            <path d="M0,-6 C-6,-40 -14,-70 -18,-92 M0,-6 C4,-40 8,-72 16,-96 M0,-6 C-1,-40 -2,-80 -2,-104" stroke="#d45b77" strokeWidth="1.3" fill="none" opacity="0.55" />
          </g>
        ))}
        <circle r="12" fill="#a8324f" />
        <path d="M0,0 C10,-30 18,-62 30,-92" stroke="#f4dcc0" strokeWidth="4" fill="none" strokeLinecap="round" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <circle key={i} cx={22 + (i % 3) * 6} cy={-80 - Math.floor(i / 3) * 10 - (i % 3) * 4} r="4" fill="#f2c94c" />
        ))}
      </g>
    </g>
  )
}

function Leaf({ x, y, s = 1, r = 0, tone = 0, delay = 0 }: { x: number; y: number; s?: number; r?: number; tone?: 0 | 1; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <g className="sway slow" style={{ animationDelay: `${delay}s` }}>
        <path d={LEAF} fill={tone ? 'url(#bt-leaf2)' : 'url(#bt-leaf)'} />
        <path d="M0,0 C4,-90 4,-180 0,-258" stroke="#e9f0df" strokeWidth="2.4" fill="none" opacity="0.75" />
        <path d={VEINS} stroke="#e9f0df" strokeWidth="1.2" fill="none" opacity="0.45" />
      </g>
    </g>
  )
}

export default function Botanical({ side = 'left', className = '' }: { side?: 'left' | 'right'; className?: string }) {
  return (
    <svg className={`botanical ${side} ${className}`} viewBox="0 0 420 560" aria-hidden="true">
      <defs>
        <radialGradient id="bt-petal" cx="0.5" cy="1" r="1">
          <stop offset="0" stopColor="#b8304f" />
          <stop offset="0.35" stopColor="#e0718b" />
          <stop offset="1" stopColor="#f8c7d0" />
        </radialGradient>
        <linearGradient id="bt-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6f9be8" />
          <stop offset="1" stopColor="#1f4fae" />
        </linearGradient>
        <linearGradient id="bt-leaf2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b9d3f2" />
          <stop offset="1" stopColor="#3a6fd0" />
        </linearGradient>
      </defs>
      <g transform={side === 'right' ? 'translate(420 0) scale(-1 1)' : undefined}>
        <Leaf x={40} y={560} s={1.5} r={18} delay={0.4} />
        <Leaf x={10} y={430} s={1.1} r={62} tone={1} delay={1.1} />
        <Leaf x={70} y={300} s={0.9} r={40} delay={0.2} />
        <Leaf x={0} y={200} s={1} r={95} tone={1} delay={1.6} />
        <Leaf x={120} y={560} s={1.1} r={-8} tone={1} delay={0.8} />
        <Hibiscus x={150} y={170} s={0.95} r={-20} delay={0.3} />
        <Hibiscus x={70} y={370} s={0.8} r={30} delay={1.2} />
        <Hibiscus x={210} y={430} s={0.55} r={10} delay={0.7} />
      </g>
    </svg>
  )
}
