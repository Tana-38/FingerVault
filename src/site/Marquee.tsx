// A band of big words sliding sideways forever. It speeds up while the page
// scrolls and turns round when the reader scrolls back up.
import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { reduced } from './motion'

export default function Marquee({ words, tone = 'leaf' }: { words: string[]; tone?: 'leaf' | 'ink' | 'sand' }) {
  const track = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = track.current
    if (reduced() || !el) return
    const loop = gsap.to(el, { xPercent: -50, duration: 28, ease: 'none', repeat: -1, paused: true })
    // Scrolling sets a target speed; one ticker eases the loop toward it,
    // so a burst of scroll events never piles up tweens.
    let target = 1
    let dir = 1
    const ease = () => {
      const now = loop.timeScale()
      loop.timeScale(now + (target - now) * 0.08)
      target += (dir - target) * 0.04 // drift back to normal speed
    }
    const st = ScrollTrigger.create({
      trigger: el.parentElement,
      start: 'top bottom',
      end: 'bottom top',
      onToggle: (self) => (self.isActive ? loop.play() : loop.pause()), // only runs on screen
      onUpdate: (self) => {
        dir = self.direction
        target = dir * (1 + Math.min(Math.abs(self.getVelocity()) / 400, 5))
      },
    })
    gsap.ticker.add(ease)
    return () => {
      gsap.ticker.remove(ease)
      st.kill()
      loop.revert()
    }
  }, [])

  const row = words.map((w, i) => (
    <span key={i} className="mq-item">
      {w}
      <svg className="mq-flower" viewBox="-30 -30 60 60" aria-hidden="true">
        {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} rx="9" ry="16" cy="-13" transform={`rotate(${a})`} />)}
        <circle r="5" />
      </svg>
    </span>
  ))
  return (
    <div className={`marquee ${tone}`} aria-label={words.join(', ')}>
      <div ref={track} className="mq-track" aria-hidden="true">
        <div className="mq-row">{row}</div>
        <div className="mq-row">{row}</div>
      </div>
    </div>
  )
}
