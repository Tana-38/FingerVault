// Smooth scrolling (Lenis) and the scroll animations (GSAP ScrollTrigger)
// shared by every page. Pages opt in with data attributes, so no page needs
// its own animation code:
//   data-lines     heading: each line rises out of a mask, one after another
//   data-rise      fades up when it scrolls into view
//   data-stagger   its children pop in one by one (the tool tiles do this)
//   data-parallax  drifts at a different speed while scrolling ("-0.2" .. "0.3")
//   data-tilt      leans in 3D as it passes through the screen
//   data-live      its looping animations (CSS and SVG) pause while off screen
// With "reduce motion" turned on, nothing moves and everything is visible.
import { useEffect } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

gsap.registerPlugin(ScrollTrigger)

export const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)' // pleurat's easing, also used in CSS
export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

let lenis: Lenis | null = null

/** Starts Lenis once for the whole app and keeps ScrollTrigger in step with it. */
export function useSmoothScroll() {
  useEffect(() => {
    if (reduced()) return
    lenis = new Lenis({ lerp: 0.09 })
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (t: number) => lenis!.raf(t * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    return () => {
      gsap.ticker.remove(tick)
      lenis?.destroy()
      lenis = null
    }
  }, [])
}

/** Jump straight to a scroll position, skipping the smoothing. */
export function jumpTo(y: number) {
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true })
  else window.scrollTo({ top: y, behavior: 'instant' })
}

/** Jump to the top of the page (on page change). */
export const scrollTop = () => jumpTo(0)

/** Splits a heading's text into lines wrapped in masks, once. */
function splitLines(el: HTMLElement): HTMLElement[] {
  if (el.dataset.split) return [...el.querySelectorAll<HTMLElement>('.ln-in')]
  el.dataset.split = '1'
  // Words keep their inline markup (an <em> stays an <em>).
  const words: Node[] = []
  el.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) {
      n.textContent!.split(/(\s+)/).forEach((w) => w && words.push(document.createTextNode(w)))
    } else words.push(n)
  })
  el.textContent = ''
  const spans = words.map((w) => {
    if (w.nodeType === Node.TEXT_NODE && !w.textContent!.trim()) return w
    const s = document.createElement('span')
    s.className = 'wd'
    s.appendChild(w)
    return s
  })
  spans.forEach((s) => el.appendChild(s))
  // Group words by their top offset into lines.
  const lines: Node[][] = []
  let top = NaN
  spans.forEach((s) => {
    if (s instanceof HTMLElement) {
      if (s.offsetTop !== top) { lines.push([]); top = s.offsetTop }
    }
    if (!lines.length) lines.push([])
    lines[lines.length - 1].push(s)
  })
  el.textContent = ''
  return lines.map((ws) => {
    const outer = document.createElement('span')
    outer.className = 'ln'
    const inner = document.createElement('span')
    inner.className = 'ln-in'
    ws.forEach((w) => inner.appendChild(w))
    outer.appendChild(inner)
    el.appendChild(outer)
    return inner
  })
}

/** Wires up the data-attribute animations inside one page. Returns a cleanup. */
export function animate(root: HTMLElement): () => void {
  if (reduced()) return () => {}
  const ctx = gsap.context(() => {
    root.querySelectorAll<HTMLElement>('[data-lines]').forEach((el) => {
      gsap.from(splitLines(el), {
        yPercent: 110, rotate: 2, duration: 1.1, ease: 'expo.out', stagger: 0.09,
        scrollTrigger: { trigger: el, start: 'top 88%' },
      })
    })
    root.querySelectorAll<HTMLElement>('[data-rise]').forEach((el) => {
      gsap.from(el, {
        y: 40, opacity: 0, duration: 1.1, ease: 'expo.out', delay: Number(el.dataset.rise) || 0,
        scrollTrigger: { trigger: el, start: 'top 90%' },
      })
    })
    root.querySelectorAll<HTMLElement>('[data-stagger]').forEach((el) => {
      gsap.from(el.children, {
        y: 18, scale: 0.88, opacity: 0, duration: 0.7, ease: 'back.out(1.6)', stagger: 0.06,
        scrollTrigger: { trigger: el, start: 'top 85%' },
      })
    })
    root.querySelectorAll<HTMLElement>('[data-parallax]').forEach((el) => {
      const speed = Number(el.dataset.parallax) || 0.2
      gsap.fromTo(el, { yPercent: -speed * 50 }, {
        yPercent: speed * 50, ease: 'none',
        scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
      })
    })
    root.querySelectorAll<HTMLElement>('[data-tilt]').forEach((el) => {
      gsap.fromTo(el, { rotateX: 28, y: 80, transformPerspective: 1000, transformOrigin: '50% 100%' }, {
        rotateX: 0, y: 0, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'top 45%', scrub: 0.6 },
      })
    })
  }, root)
  // Looping animations only run while their section is on screen.
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      e.target.classList.toggle('is-off', !e.isIntersecting)
      e.target.querySelectorAll('svg').forEach((svg) => (e.isIntersecting ? svg.unpauseAnimations() : svg.pauseAnimations()))
    }
  })
  root.querySelectorAll('[data-live]').forEach((el) => io.observe(el))
  // Fonts and images change line breaks and heights once they arrive.
  const refresh = () => ScrollTrigger.refresh()
  document.fonts?.ready.then(refresh)
  window.addEventListener('load', refresh)
  return () => {
    window.removeEventListener('load', refresh)
    io.disconnect()
    ctx.revert()
  }
}

/** Page hook: animate everything marked up inside the element with this ref. */
export function useAnimate(ref: React.RefObject<HTMLElement>, page: string) {
  useEffect(() => (ref.current ? animate(ref.current) : undefined), [ref, page])
}
