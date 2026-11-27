import { forwardRef, useEffect, useRef, type HTMLAttributes, type ReactNode } from 'react'

export interface Scene {
  context: CanvasRenderingContext2D
  width: number
  height: number
  /** Seconds since the background first appeared. */
  time: number
  /** Seconds since the last frame. */
  passed: number
  /** Where the mouse or pen is, from the top left, or null when it is away. */
  pointer: { x: number; y: number } | null
  /** Places clicked or tapped since the last frame. */
  clicks: { x: number; y: number }[]
  /** True for one finished, motionless picture, for reduced motion. */
  still: boolean
}

/** Makes the painter of one background. It is made again when a setting changes. */
export type Painter = () => (scene: Scene) => void

export interface BackdropProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode
}

/**
 * The frame every animated background shares: a canvas behind your content that
 * fits its box, stays sharp on any screen, rests while off screen, and holds
 * still for people who prefer reduced motion.
 */
export const Backdrop = forwardRef<HTMLDivElement, BackdropProps & { painter: Painter }>(function Backdrop(
  { children, painter, style, ...rest },
  ref,
) {
  const host = useRef<HTMLDivElement | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const born = useRef(0)

  useEffect(() => {
    const element = host.current
    const surface = canvas.current
    const context = surface?.getContext('2d')
    if (!element || !surface || !context) return undefined
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const paint = painter()
    const size = { width: 0, height: 0 }
    let pointer: { x: number; y: number } | null = null
    let clicks: { x: number; y: number }[] = []
    let frame = 0
    let last = 0
    let visible = true
    born.current ||= performance.now()

    const draw = (now: number) => {
      const still = Boolean(motion?.matches)
      // A long gap, such as a hidden tab, counts as one ordinary frame.
      const passed = last ? Math.min(0.05, (now - last) / 1000) : 0.016
      last = now
      if (size.width && size.height) {
        context.clearRect(0, 0, size.width, size.height)
        paint({ context, ...size, time: (now - born.current) / 1000, passed, pointer, clicks, still })
        clicks = []
      }
      frame = !still && visible ? requestAnimationFrame(draw) : 0
    }
    const wake = () => {
      if (frame) return
      last = 0
      frame = requestAnimationFrame(draw)
    }

    const fit = () => {
      // Layout size, so a scaled or animating parent does not blur it.
      size.width = element.clientWidth
      size.height = element.clientHeight
      const density = Math.min(window.devicePixelRatio || 1, 2)
      surface.width = Math.round(size.width * density)
      surface.height = Math.round(size.height * density)
      context.setTransform(density, 0, 0, density, 0, 0)
      wake()
    }
    fit()
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null
    resize?.observe(element)

    const watch = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => {
        visible = entries.some((entry) => entry.isIntersecting)
        if (visible) wake()
      })
      : null
    watch?.observe(element)

    // Watched on the window, so content above the canvas does not hide the mouse.
    const inside = (event: PointerEvent) => {
      const box = element.getBoundingClientRect()
      const x = event.clientX - box.left
      const y = event.clientY - box.top
      return x >= 0 && y >= 0 && x <= box.width && y <= box.height ? { x, y } : null
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') pointer = inside(event)
    }
    const press = (event: PointerEvent) => {
      const spot = inside(event)
      if (spot && clicks.length < 4) { clicks.push(spot); wake() }
    }
    const leave = () => { pointer = null }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', press, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    motion?.addEventListener?.('change', wake)

    return () => {
      cancelAnimationFrame(frame)
      resize?.disconnect()
      watch?.disconnect()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', press)
      document.documentElement.removeEventListener('pointerleave', leave)
      motion?.removeEventListener?.('change', wake)
    }
  }, [painter])

  return (
    <div
      {...rest}
      ref={(node) => {
        host.current = node
        if (typeof ref === 'function') ref(node)
        else if (ref) ref.current = node
      }}
      style={{ position: 'relative', overflow: 'hidden', isolation: 'isolate', ...style }}
    >
      <canvas ref={canvas} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: -1 }} />
      {children}
    </div>
  )
})
