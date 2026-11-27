import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from 'react'

export interface DrawInProps extends Omit<HTMLAttributes<HTMLDivElement>, 'color'> {
  children: ReactNode
  /** `whole` draws one box around everything; `each` draws the children one by one. */
  mode?: 'whole' | 'each'
  /** When to draw: as soon as it appears, or when it is scrolled into view. */
  trigger?: 'mount' | 'view'
  /** How long one box takes to drag out, in milliseconds. */
  duration?: number
  /** Wait before the first stroke, in milliseconds. */
  delay?: number
  /** Colour of the dragged box. */
  color?: string
  /** Show the pointer that does the drawing. */
  cursor?: boolean
  /** Called when everything has been drawn. */
  onDone?: () => void
  /** Class and style of the element that holds the children, for flex or grid layouts. */
  contentClassName?: string
  contentStyle?: CSSProperties
}

export interface DrawInHandle {
  /** Draw it all again. */
  replay: () => void
}

// Before the browser paints, so nothing flashes. A server has no layout to wait for.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

const EASE = 'cubic-bezier(0.45, 0, 0.25, 1)'
const SVG = 'http://www.w3.org/2000/svg'

function makePointer(doc: Document) {
  const svg = doc.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '28')
  svg.setAttribute('height', '28')
  const path = doc.createElementNS(SVG, 'path')
  path.setAttribute('d', 'M2 2l7.5 19 2.6-8 8-2.6z')
  path.setAttribute('fill', '#fff')
  path.setAttribute('stroke', '#111')
  path.setAttribute('stroke-width', '1.5')
  path.setAttribute('stroke-linejoin', 'round')
  svg.appendChild(path)
  Object.assign(svg.style, {
    position: 'absolute', left: '0', top: '0', opacity: '0', overflow: 'visible',
    // the tip of the arrow, not the corner of the picture, marks the spot
    margin: '-2px 0 0 -2px', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,.5))',
  })
  return svg
}

/**
 * Draws its children onto the page: a pointer drags a box around them and they
 * appear behind it. The content is always in the document, so it can be read by
 * assistive technology and search engines, and it is shown at once to anyone
 * who prefers reduced motion.
 */
export const DrawIn = forwardRef<DrawInHandle, DrawInProps>(function DrawIn(
  { children, mode = 'whole', trigger = 'view', duration = 900, delay = 0, color = '#4f9dff', cursor = true, onDone, contentClassName, contentStyle, style, ...rest },
  ref,
) {
  const root = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const [round, setRound] = useState(0)
  const done = useRef(onDone)
  done.current = onDone

  useImperativeHandle(ref, () => ({ replay: () => setRound((value) => value + 1) }), [])

  useBeforePaint(() => {
    const host = root.current
    const body = content.current
    const layer = overlay.current
    if (!host || !body || !layer) return undefined
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (still || typeof body.animate !== 'function') {
      done.current?.()
      return undefined
    }

    const inside = Array.from(body.children).filter((child): child is HTMLElement => child instanceof HTMLElement || child instanceof SVGElement)
    const targets = mode === 'each' && inside.length ? inside : [body]
    // What the styles were, to put back exactly.
    const before = targets.map((target) => target.style.visibility)
    for (const target of targets) target.style.visibility = 'hidden'
    const restore = (index: number) => { targets[index].style.visibility = before[index] }

    let stopped = false
    const running = new Set<Animation>()
    let timer = 0
    let observer: IntersectionObserver | undefined

    const play = (element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      const animation = element.animate(frames, { fill: 'both', easing: EASE, ...options })
      running.add(animation)
      // A cancelled animation rejects; that only happens when drawing stops.
      return animation.finished.then(() => animation, () => animation)
    }
    const wait = (ms: number) => new Promise<void>((resolve) => { timer = window.setTimeout(resolve, ms) })

    const run = async () => {
      await wait(delay)
      if (stopped) return
      const doc = host.ownerDocument
      const pointer = cursor ? makePointer(doc) : null
      if (pointer) layer.appendChild(pointer)
      let at: { x: number; y: number } | null = null

      for (let index = 0; index < targets.length && !stopped; index += 1) {
        const target = targets[index]
        const outer = host.getBoundingClientRect()
        const inner = target.getBoundingClientRect()
        if (!inner.width || !inner.height) { restore(index); continue }
        const rtl = getComputedStyle(target).direction === 'rtl'
        const x = inner.left - outer.left
        const y = inner.top - outer.top
        const start = { x: rtl ? x + inner.width : x, y }
        const end = { x: rtl ? x : x + inner.width, y: y + inner.height }
        const spot = (point: { x: number; y: number }) => `translate(${point.x}px, ${point.y}px)`

        // Travel to where the next box begins.
        if (pointer) {
          const from = at || { x: start.x - (rtl ? -40 : 40), y: start.y + 40 }
          await play(pointer, [{ transform: spot(from), opacity: at ? 1 : 0 }, { transform: spot(start), opacity: 1 }], { duration: Math.min(duration * 0.45, 420) })
          if (stopped) return
        }

        const box = doc.createElement('div')
        Object.assign(box.style, {
          position: 'absolute', left: `${x}px`, top: `${y}px`, width: `${inner.width}px`, height: `${inner.height}px`,
          boxSizing: 'border-box', border: `2px dashed ${color}`, borderRadius: '8px',
          // a faint wash of the same colour, without needing to parse it
          background: `color-mix(in srgb, ${color} 8%, transparent)`,
        })
        layer.insertBefore(box, pointer)
        restore(index)

        // The box opens downward quickly, then follows the pointer across.
        const hidden = (percent: number) => rtl ? `inset(-30% -30% -30% ${percent}%)` : `inset(-30% ${percent}% -30% -30%)`
        const grow = (right: number, bottom: number) => rtl ? `inset(0 0 ${bottom}% ${right}%)` : `inset(0 ${right}% ${bottom}% 0)`
        const strokes = [
          play(box, [{ clipPath: grow(100, 100) }, { clipPath: grow(82, 0), offset: 0.18 }, { clipPath: grow(0, 0) }], { duration }),
          play(target, [{ clipPath: hidden(100) }, { clipPath: hidden(82), offset: 0.18 }, { clipPath: hidden(-30) }], { duration }),
        ]
        if (pointer) {
          const corner = { x: start.x + (end.x - start.x) * 0.18, y: end.y }
          strokes.push(play(pointer, [{ transform: spot(start), opacity: 1 }, { transform: spot(corner), opacity: 1, offset: 0.18 }, { transform: spot(end), opacity: 1 }], { duration }))
        }
        const finished = await Promise.all(strokes)
        // The content keeps no clipping once it is drawn.
        finished[1].cancel()
        if (stopped) return
        at = end
        void play(box, [{ opacity: 1 }, { opacity: 0 }], { duration: 350, delay: index === targets.length - 1 ? 250 : 0, easing: 'ease' }).then(() => box.remove())
      }

      // The pointer leaves once its work is done.
      if (pointer && !stopped) {
        await play(pointer, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, delay: 300, easing: 'ease' })
        pointer.remove()
      }
      if (!stopped) done.current?.()
    }

    const begin = () => { void run() }
    if (trigger === 'view' && typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer?.disconnect()
        begin()
      }, { threshold: 0.2 })
      observer.observe(host)
    } else begin()

    return () => {
      stopped = true
      window.clearTimeout(timer)
      observer?.disconnect()
      for (const animation of running) animation.cancel()
      layer.replaceChildren()
      targets.forEach((_, index) => restore(index))
    }
  }, [round, mode, trigger, duration, delay, color, cursor])

  return (
    <div ref={root} {...rest} style={{ position: 'relative', ...style }}>
      <div ref={content} className={contentClassName} style={contentStyle}>{children}</div>
      <div ref={overlay} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }} />
    </div>
  )
})
