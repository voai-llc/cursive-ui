import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'

export interface MagnetButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode
  /** How much of the way to the pointer the button leans, from 0 to 1. */
  strength?: number
  /** How close, in pixels from its edge, the pointer has to come. */
  range?: number
  /** The furthest the button may move, in pixels. */
  maxShift?: number
  /** Draw a line around the button on hover and keyboard focus. */
  outline?: boolean
  /** With an address the button is a link. */
  href?: string
  target?: AnchorHTMLAttributes<HTMLAnchorElement>['target']
  rel?: string
}

// Before the browser paints, so the styles are there first. Servers do not paint.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

// One class of weight, placed first in the page: any class of yours that comes
// later wins, so the look is only a starting point.
const STYLES = `
.cursive-magnet{position:relative;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;padding:14px 28px;border:0;border-radius:999px;background:#fff;color:#0a0a0a;font:inherit;font-weight:600;line-height:1.2;text-decoration:none;cursor:pointer;user-select:none;transition:scale .18s cubic-bezier(.3,1.6,.5,1)}
.cursive-magnet:active{scale:.94}
.cursive-magnet:disabled,.cursive-magnet[aria-disabled="true"]{opacity:.5;cursor:default;scale:1}
.cursive-magnet:focus-visible{outline:2px solid #4f9dff;outline-offset:3px}
.cursive-magnet__label{display:inline-flex;align-items:center;gap:8px;pointer-events:none}
.cursive-magnet__line{position:absolute;inset:-6px;width:calc(100% + 12px);height:calc(100% + 12px);overflow:visible;pointer-events:none}
.cursive-magnet__line rect{fill:none;stroke:var(--cursive-line,#4f9dff);stroke-width:2;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1;opacity:0;transition:stroke-dashoffset .6s cubic-bezier(.6,0,.2,1),opacity .2s ease .35s}
.cursive-magnet:not(:disabled):hover .cursive-magnet__line rect,.cursive-magnet:focus-visible .cursive-magnet__line rect{stroke-dashoffset:0;opacity:1;transition:stroke-dashoffset .6s cubic-bezier(.6,0,.2,1),opacity 0s}
@media (prefers-reduced-motion:reduce){.cursive-magnet,.cursive-magnet__line rect{transition:none!important}}
`

function addStyles() {
  if (document.querySelector('style[data-cursive="magnet"]')) return
  const style = document.createElement('style')
  style.dataset.cursive = 'magnet'
  style.textContent = STYLES
  document.head.prepend(style)
}

// A spring: pulled toward its target, slowed by friction. Values are in pixels
// and seconds. Higher stiffness is quicker; lower friction bounces more.
const STIFFNESS = 260
const FRICTION = 17
const LABEL_EXTRA = 0.45 // the words travel further than the button, for depth

/**
 * A button that leans toward the pointer and springs back when it leaves. It
 * moves only for a mouse or pen, and stays still for people who prefer reduced
 * motion. Its place in the layout never changes.
 */
export const MagnetButton = forwardRef<HTMLButtonElement, MagnetButtonProps>(function MagnetButton(
  { children, strength = 0.35, range = 70, maxShift = 16, outline = false, href, target, rel, className, disabled, type = 'button', ...rest },
  ref,
) {
  const element = useRef<HTMLElement | null>(null)
  const label = useRef<HTMLSpanElement>(null)
  useImperativeHandle(ref, () => element.current as HTMLButtonElement, [href])

  useBeforePaint(addStyles, [])

  // The line follows the button's own corners, whatever size or shape it is.
  const line = useRef<SVGRectElement>(null)
  useEffect(() => {
    const button = element.current
    if (!outline || !button) return undefined
    const fit = () => {
      const corner = Math.min(parseFloat(getComputedStyle(button).borderTopLeftRadius) || 0, button.offsetHeight / 2)
      // The line runs just outside the button, so its corner is that much wider.
      const radius = String(corner ? corner + 5 : 0)
      line.current?.setAttribute('rx', radius)
      line.current?.setAttribute('ry', radius)
    }
    fit()
    if (typeof ResizeObserver !== 'function') return undefined
    const observer = new ResizeObserver(fit)
    observer.observe(button)
    return () => observer.disconnect()
  }, [outline, className, href])

  useEffect(() => {
    const button = element.current
    if (!button || disabled || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined

    const at = { x: 0, y: 0 }
    const speed = { x: 0, y: 0 }
    const goal = { x: 0, y: 0 }
    let frame = 0
    let last = 0

    const paint = () => {
      // `translate` leaves any transform of your own untouched.
      button.style.translate = at.x || at.y ? `${at.x.toFixed(2)}px ${at.y.toFixed(2)}px` : ''
      if (label.current) label.current.style.translate = at.x || at.y ? `${(at.x * LABEL_EXTRA).toFixed(2)}px ${(at.y * LABEL_EXTRA).toFixed(2)}px` : ''
    }

    const step = (time: number) => {
      // A long gap, such as a hidden tab, must not fling the button away.
      const passed = Math.min(0.032, last ? (time - last) / 1000 : 0.016)
      last = time
      for (const axis of ['x', 'y'] as const) {
        speed[axis] += ((goal[axis] - at[axis]) * STIFFNESS - speed[axis] * FRICTION) * passed
        at[axis] += speed[axis] * passed
      }
      const resting = (['x', 'y'] as const).every((axis) => Math.abs(goal[axis] - at[axis]) < 0.05 && Math.abs(speed[axis]) < 0.5)
      if (resting) {
        at.x = goal.x
        at.y = goal.y
        paint()
        frame = 0
        last = 0
        return
      }
      paint()
      frame = requestAnimationFrame(step)
    }
    const wake = () => { if (!frame) frame = requestAnimationFrame(step) }

    const aim = (x: number, y: number) => {
      if (goal.x === x && goal.y === y) return
      goal.x = x
      goal.y = y
      wake()
    }

    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const box = button.getBoundingClientRect()
      // Where the button rests, not where it has moved to, or it would chase itself.
      const left = box.left - at.x
      const top = box.top - at.y
      const away = Math.hypot(
        Math.max(left - event.clientX, 0, event.clientX - (left + box.width)),
        Math.max(top - event.clientY, 0, event.clientY - (top + box.height)),
      )
      if (away >= range) return aim(0, 0)
      const near = 1 - away / range
      // Eases in at the edge of the range, so nothing jumps.
      const pull = strength * near * near * (3 - 2 * near)
      let x = (event.clientX - (left + box.width / 2)) * pull
      let y = (event.clientY - (top + box.height / 2)) * pull
      const length = Math.hypot(x, y)
      if (length > maxShift) {
        x *= maxShift / length
        y *= maxShift / length
      }
      aim(x, y)
    }
    const leave = () => aim(0, 0)

    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    window.addEventListener('blur', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
      window.removeEventListener('blur', leave)
      cancelAnimationFrame(frame)
      at.x = 0
      at.y = 0
      paint()
    }
  }, [strength, range, maxShift, disabled, href])

  const classes = className ? `cursive-magnet ${className}` : 'cursive-magnet'
  const inside = <>
    <span ref={label} className="cursive-magnet__label">{children}</span>
    {outline && <svg className="cursive-magnet__line" aria-hidden="true" focusable="false">
      <rect ref={line} x="1" y="1" pathLength={1} style={{ width: 'calc(100% - 2px)', height: 'calc(100% - 2px)' }} />
    </svg>}
  </>

  if (href !== undefined) {
    return <a
      {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}
      ref={(node) => { element.current = node }}
      className={classes}
      href={disabled ? undefined : href}
      aria-disabled={disabled || undefined}
      target={target}
      rel={rel ?? (target === '_blank' ? 'noreferrer' : undefined)}
    >{inside}</a>
  }
  return <button {...rest} ref={(node) => { element.current = node }} className={classes} type={type} disabled={disabled}>{inside}</button>
})
