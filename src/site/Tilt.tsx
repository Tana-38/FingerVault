// Tilts its content slightly towards the mouse, like a card in your hand.
import { useState, type ReactNode, type MouseEvent } from 'react'

const MAX_DEG = 6

export default function Tilt({ children, className = '' }: { children: ReactNode; className?: string }) {
  const [angle, setAngle] = useState({ x: 0, y: 0 })

  function onMove(e: MouseEvent<HTMLDivElement>) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = e.currentTarget.getBoundingClientRect()
    // -0.5 .. 0.5 across the box
    const px = (e.clientX - box.left) / box.width - 0.5
    const py = (e.clientY - box.top) / box.height - 0.5
    setAngle({ x: -py * MAX_DEG * 2, y: px * MAX_DEG * 2 })
  }

  return (
    <div
      className={`tilt ${className}`}
      onMouseMove={onMove}
      onMouseLeave={() => setAngle({ x: 0, y: 0 })}
      style={{ transform: `perspective(900px) rotateX(${angle.x}deg) rotateY(${angle.y}deg)` }}
    >
      {children}
    </div>
  )
}
