// A slow, automatic slideshow. Every SLIDE_MS it moves to the next slide
// (the CSS transition makes the move itself take 1.6 s). It pauses while the
// mouse is over it, the dots jump to a slide, and it stays still for people
// who turned on "reduce motion" in their system settings.
import { useEffect, useState } from 'react'

const SLIDE_MS = 5500

export interface Slide {
  tone: 'pink' | 'green' | 'wine' | 'olive' // background colour
  title: string
  text: string
  code?: string // optional example line, shown in a small box
}

export default function Slider({ slides }: { slides: Slide[] }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (paused || reduceMotion) return
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), SLIDE_MS)
    return () => clearInterval(timer)
  }, [paused, slides.length])

  return (
    <div className="slider" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {/* the track is as wide as all slides; moving it left by 100% shows the next one */}
      <div className="slider-track" style={{ transform: `translateX(-${index * 100}%)` }}>
        {slides.map((s) => (
          <div key={s.title} className={`slide ${s.tone}`}>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
            {s.code && <code>{s.code}</code>}
          </div>
        ))}
      </div>
      <div className="slider-dots">
        {slides.map((s, i) => (
          <button key={s.title} aria-label={`Show ${s.title}`} className={i === index ? 'active' : ''} onClick={() => setIndex(i)} />
        ))}
      </div>
    </div>
  )
}
