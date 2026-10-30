// Wraps a section so it fades in gently the first time it scrolls into view.
// If the browser can't tell us (no IntersectionObserver) or the user asked
// for reduced motion, the content is simply shown straight away.
import { useEffect, useRef, useState, type ReactNode } from 'react'

export default function Reveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!el || reduceMotion || !('IntersectionObserver' in window)) {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisible(true)
          observer.disconnect() // only animate once
        }
      },
      { threshold: 0.12 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} className={visible ? 'reveal visible' : 'reveal'}>
      {children}
    </div>
  )
}
