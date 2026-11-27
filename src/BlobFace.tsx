import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
} from 'react'

export type BlobMood = 'idle' | 'happy' | 'surprised' | 'sad' | 'sleepy' | 'joy'

export interface BlobFaceProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'color'> {
  /** Width and height, in pixels. It shrinks to fit a narrower parent. */
  size?: number
  /** Hold one expression. Without it the face reacts by itself. */
  mood?: BlobMood
  /** Opens and closes the mouth, as if speaking. */
  talking?: boolean
  /** Eyes follow the pointer. */
  follow?: boolean
  /** Milliseconds without the pointer before it dozes off. `0` never does. */
  sleepAfter?: number
  /** Colour of the square. */
  color?: string
  /** Colour of the eyes and mouth. */
  ink?: string
  /** What screen readers call it. */
  label?: string
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

interface Look {
  /** Eye width and height, how far they tilt, and how far apart they drift. */
  eye: [number, number, number]
  /** Mouth: half its width, how its two lips bend, and how much of it shows. */
  lip: [number, number, number, number]
}

const LOOKS: Record<BlobMood, Look> = {
  idle: { eye: [20, 34, 0], lip: [9, 0, 10, 0] },
  happy: { eye: [20, 30, 0], lip: [15, 1, 19, 1] },
  surprised: { eye: [23, 40, 0], lip: [9, -13, 14, 1] },
  sad: { eye: [20, 26, 16], lip: [13, -11, -4, 1] },
  sleepy: { eye: [26, 7, 0], lip: [6, -5, 6, 0] },
  joy: { eye: [26, 9, -12], lip: [20, 2, 30, 1] },
}

/** One closed, rounded shape: the mouth. `wave` makes it wobble like jelly. */
function mouth(width: number, top: number, bottom: number, wave = 0) {
  const w = Math.max(3, width)
  const low = Math.max(bottom, top + 5)
  const n = (value: number) => value.toFixed(2)
  return `M${n(-w)} 0C${n(-w * 0.55)} ${n(top + wave)} ${n(w * 0.55)} ${n(top - wave)} ${n(w)} 0`
    + `C${n(w * 0.78)} ${n(low - wave)} ${n(-w * 0.78)} ${n(low + wave)} ${n(-w)} 0Z`
}

// Placed first in the page, so your own classes override it.
const STYLES = `
.cursive-blob{display:inline-block;max-width:100%;margin:0;padding:0;border:0;border-radius:27%;background:transparent;line-height:0;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.cursive-blob:focus-visible{outline:2px solid #4f9dff;outline-offset:4px}
.cursive-blob svg{display:block;width:100%;height:auto;overflow:visible;transform-origin:50% 100%}
.cursive-blob__blink{transform-box:fill-box;transform-origin:center;animation:cursive-blob-blink 4.6s infinite}
@keyframes cursive-blob-blink{0%,93%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}
@media (prefers-reduced-motion:reduce){.cursive-blob *{animation:none!important}}
`

function addStyles() {
  if (document.querySelector('style[data-cursive="blob"]')) return
  const style = document.createElement('style')
  style.dataset.cursive = 'blob'
  style.textContent = STYLES
  document.head.prepend(style)
}

/** The numbers that describe a face, in one list so they can be eased together. */
const shape = (mood: BlobMood) => [...LOOKS[mood].eye, ...LOOKS[mood].lip]

/**
 * Two eyes in a soft square. They follow the pointer and blink; a small blob of
 * a mouth pops out when it has something to feel. It squishes when poked and
 * dozes off when left alone.
 */
export function BlobFace({
  size = 200, mood, talking = false, follow = true, sleepAfter = 9000, color = '#262626', ink = '#fff', label = 'A cute face',
  className, style, onClick, onPointerEnter, onPointerLeave, ...rest
}: BlobFaceProps) {
  const [near, setNear] = useState(false)
  const [poked, setPoked] = useState(false)
  const [asleep, setAsleep] = useState(false)
  const now: BlobMood = poked ? 'joy' : mood || (near || talking ? 'happy' : asleep ? 'sleepy' : 'idle')

  const root = useRef<HTMLButtonElement>(null)
  const body = useRef<SVGSVGElement>(null)
  const face = useRef<SVGGElement>(null)
  const left = useRef<SVGRectElement>(null)
  const right = useRef<SVGRectElement>(null)
  const lips = useRef<SVGPathElement>(null)
  const first = useRef(shape(now))
  const live = useRef({ mood: now, talking, follow })
  live.current = { mood: now, talking, follow }
  const redraw = useRef<(() => void) | undefined>(undefined)
  const squish = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useBeforePaint(addStyles, [])
  useEffect(() => () => clearTimeout(timer.current), [])

  // Dozes off when the pointer has been still for a while.
  useEffect(() => {
    setAsleep(false)
    if (!sleepAfter || mood || talking) return undefined
    let wait: ReturnType<typeof setTimeout>
    const wake = () => {
      setAsleep(false)
      clearTimeout(wait)
      wait = setTimeout(() => setAsleep(true), sleepAfter)
    }
    wake()
    const events = ['pointermove', 'pointerdown', 'keydown', 'scroll'] as const
    events.forEach((name) => window.addEventListener(name, wake, { passive: true, capture: true }))
    return () => {
      clearTimeout(wait)
      events.forEach((name) => window.removeEventListener(name, wake, { capture: true }))
    }
  }, [sleepAfter, mood, talking])

  // Everything that moves is eased here, without rendering React again.
  useEffect(() => {
    const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // The face's numbers, then where it looks (x, y) and how squashed it is.
    const at = [...shape(live.current.mood), 0, 0, 0]
    const speed = at.map(() => 0)
    const gaze = { x: 0, y: 0 }
    let frame = 0
    let last = 0
    let seen = true

    const paint = (time: number) => {
      const [width, height, tilt, lipWidth, top, bottom, show, x, y, squashed] = at
      const speaking = live.current.talking && !still
      // Two rhythms that never quite match look more like speech than one.
      const open = speaking ? Math.abs(Math.sin(time / 90) * 0.7 + Math.sin(time / 57) * 0.3) : 0
      const low = speaking ? top + 6 + open * 22 : bottom
      lips.current?.setAttribute('d', mouth(lipWidth - open * 3, top - open * 2, low, still ? 0 : Math.sin(time / 260) * 0.6))
      lips.current?.setAttribute('transform', `scale(${Math.max(0, show)})`)
      face.current?.setAttribute('transform', `translate(${x} ${y})`)
      const w = Math.max(2, width)
      const h = Math.max(2, height)
      ;[left.current, right.current].forEach((eye, side) => {
        if (!eye) return
        const centre = side ? 122 : 78
        eye.setAttribute('x', String(centre - w / 2))
        eye.setAttribute('y', String(94 - h / 2))
        eye.setAttribute('width', String(w))
        eye.setAttribute('height', String(h))
        eye.setAttribute('rx', String(Math.min(w, h) / 2))
        eye.setAttribute('transform', `rotate(${side ? tilt : -tilt} ${centre} 94)`)
      })
      if (body.current) body.current.style.transform = Math.abs(squashed) < 0.001 ? '' : `scale(${1 + squashed * 0.7}, ${1 - squashed})`
    }

    const aim = () => {
      const looking = live.current.follow && live.current.mood !== 'sleepy' && !still
      return [...shape(live.current.mood), looking ? gaze.x : 0, looking ? gaze.y : 0, 0]
    }

    const step = (time: number) => {
      const passed = Math.max(0, Math.min(0.05, last ? (time - last) / 1000 : 0.016))
      last = time
      const goal = aim()
      const squash = at.length - 1
      if (squish.current) {
        speed[squash] += squish.current
        squish.current = 0
      }
      for (let part = 0; part < 3; part += 1) {
        const dt = passed / 3
        for (let i = 0; i < at.length; i += 1) {
          speed[i] += ((goal[i] - at[i]) * 230 - speed[i] * (i === squash ? 9 : 18)) * dt
          at[i] += speed[i] * dt
        }
      }
      paint(time)
      frame = seen ? requestAnimationFrame(step) : 0
    }

    // With reduced motion the face simply changes, without moving.
    redraw.current = () => {
      if (!still) return
      aim().forEach((value, i) => { at[i] = value })
      paint(0)
    }

    const look = (event: PointerEvent) => {
      const box = root.current?.getBoundingClientRect()
      if (!box || !box.width) return
      const dx = event.clientX - (box.left + box.width / 2)
      const dy = event.clientY - (box.top + box.height / 2)
      const far = Math.hypot(dx, dy) || 1
      const reach = Math.min(1, far / 220) * 24
      gaze.x = (dx / far) * reach
      gaze.y = (dy / far) * reach
    }

    paint(0)
    window.addEventListener('pointermove', look, { passive: true })
    let watch: IntersectionObserver | undefined
    if (!still) {
      frame = requestAnimationFrame(step)
      if (typeof IntersectionObserver !== 'undefined' && root.current) {
        watch = new IntersectionObserver(([entry]) => {
          seen = entry.isIntersecting
          if (seen && !frame) {
            last = 0
            frame = requestAnimationFrame(step)
          }
        })
        watch.observe(root.current)
      }
    }
    return () => {
      cancelAnimationFrame(frame)
      watch?.disconnect()
      window.removeEventListener('pointermove', look)
    }
  }, [])

  useEffect(() => redraw.current?.(), [now])

  // What the server and the first frame draw; the loop takes over from there.
  const [width, height, tilt, lipWidth, top, bottom, show] = first.current

  return (
    <button
      {...rest}
      ref={root}
      type={rest.type || 'button'}
      className={className ? `cursive-blob ${className}` : 'cursive-blob'}
      style={{ width: size, ...style } as CSSProperties}
      data-mood={now}
      aria-label={`${label}, ${talking ? 'talking' : now}`}
      onPointerEnter={(event) => { setNear(true); onPointerEnter?.(event) }}
      onPointerLeave={(event) => { setNear(false); onPointerLeave?.(event) }}
      onClick={(event) => {
        squish.current = 2.6
        setPoked(true)
        setAsleep(false)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setPoked(false), 1100)
        onClick?.(event)
      }}
    >
      <svg ref={body} viewBox="0 0 200 200" aria-hidden="true">
        <rect width="200" height="200" rx="54" fill={color} />
        <g ref={face}>
          {[78, 122].map((centre, side) => (
            <g key={centre} className="cursive-blob__blink">
              <rect ref={side ? right : left} x={centre - width / 2} y={94 - height / 2} width={width} height={height}
                rx={Math.min(width, height) / 2} transform={`rotate(${side ? tilt : -tilt} ${centre} 94)`} fill={ink} />
            </g>
          ))}
          <g transform="translate(100 130)">
            <path ref={lips} d={mouth(lipWidth, top, bottom)} transform={`scale(${show})`} fill={ink} stroke={ink} strokeWidth="4" strokeLinejoin="round" />
          </g>
        </g>
      </svg>
    </button>
  )
}
