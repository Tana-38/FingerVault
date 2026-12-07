// A 3D wall of tiles: it starts tipped back and turned, like a table seen
// from the side, and lies flat facing the reader as the section is scrolled
// through (the section stays pinned meanwhile). Every tile is one number
// from the board or the paper.
import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { reduced } from './motion'

export type Tile = { big: string; small: string; tone?: 'pink' | 'leaf' | 'ink' | 'lime' }

export default function Mosaic({ tiles, title }: { tiles: Tile[]; title: string }) {
  const pin = useRef<HTMLDivElement>(null)
  const wall = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (reduced() || !pin.current || !wall.current) return
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: { trigger: pin.current, start: 'top top', end: '+=140%', scrub: 0.8, pin: true },
      })
      tl.fromTo(wall.current, { rotateX: 52, rotateZ: -24, scale: 1.45, yPercent: 10 }, { rotateX: 0, rotateZ: 0, scale: 1, yPercent: 0, ease: 'power2.inOut' })
        .from(wall.current!.children, { z: (i) => 120 + (i % 4) * 90, opacity: 0.4, stagger: 0.02, ease: 'power2.out' }, 0)
        .from('.mosaic-title', { opacity: 0, y: 40 }, 0.55)
    }, pin)
    return () => ctx.revert()
  }, [])

  return (
    // The wrapper belongs to React; GSAP wraps the pinned section in its own
    // spacer, which React would trip over when the page unmounts.
    <div>
    <section className="mosaic" ref={pin}>
      <div className="mosaic-stage">
        <div className="mosaic-wall" ref={wall}>
          {tiles.map((t, i) => (
            <div key={i} className={`mosaic-tile ${t.tone ?? ''}`}>
              <b>{t.big}</b>
              <span>{t.small}</span>
            </div>
          ))}
        </div>
      </div>
      <h2 className="mosaic-title">{title}</h2>
    </section>
    </div>
  )
}
