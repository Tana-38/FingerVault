// A slow slideshow of short headlines. It moves on by itself every SLIDE_MS,
// and the arrow buttons (or the left / right arrow keys once it has focus)
// move it by hand. It pauses while the mouse is over it or it has focus, and
// stays still for people who turned on "reduce motion" in their settings.
import { useEffect, useState, type KeyboardEvent } from 'react'

const SLIDE_MS = 5500

export interface Slide {
  tone: 'pink' | 'green' | 'wine' | 'olive' // background colour
  title: string
}

export default function Slider({ slides, label }: { slides: Slide[]; label: string }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = slides.length
  const go = (step: number) => setIndex((i) => (i + step + count) % count)

  // Restarts after every move, so a slide you picked stays up for the full time.
  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (paused || reduceMotion) return
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), SLIDE_MS)
    return () => clearTimeout(timer)
  }, [paused, index, count])

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowLeft') go(-1)
    else if (e.key === 'ArrowRight') go(1)
    else return
    e.preventDefault()
  }

  return (
    <div
      className="slider"
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {/* the track is as wide as all slides; moving it left by 100% shows the next one */}
      <div className="slider-track" style={{ transform: `translateX(-${index * 100}%)` }}>
        {slides.map((s, i) => (
          <div key={s.title} className={`slide ${s.tone}`} aria-hidden={i !== index}>
            <span className="slide-count">{i + 1} / {count}</span>
            <h3>{s.title}</h3>
          </div>
        ))}
      </div>
      <button className="slider-arrow prev" aria-label="Previous" onClick={() => go(-1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <button className="slider-arrow next" aria-label="Next" onClick={() => go(1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
      </button>
      <div className="slider-dots">
        {slides.map((s, i) => (
          <button key={s.title} aria-label={`Show "${s.title}"`} tabIndex={-1} className={i === index ? 'active' : ''} onClick={() => setIndex(i)} />
        ))}
      </div>
    </div>
  )
}
