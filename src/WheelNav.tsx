import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'

export interface WheelItem {
  id: string
  label: ReactNode
  icon?: ReactNode
  /** With an address the item is a link; without one, a button. */
  href?: string
  target?: string
  rel?: string
}

export interface WheelNavProps extends Omit<HTMLAttributes<HTMLElement>, 'onChange' | 'color'> {
  /** Three or more reads best: the wheel goes round. */
  items: WheelItem[]
  /** The current item, which rests in the middle. */
  value?: string
  defaultValue?: string
  /** An item was chosen. Prevent the event's default to route a link yourself. */
  onChange?: (id: string, event: ReactMouseEvent<HTMLElement>) => void
  /** Width of one place, in pixels. */
  itemWidth?: number
  /** Colour behind the middle place. */
  color?: string
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

// Placed first in the page, so your own classes override it.
const STYLES = `
.cursive-wheel{--cursive-slot:clamp(80px,8.4vw,102px);--cursive-surface:rgba(12,15,24,.6);--cursive-ink:#fff;--cursive-edge:rgba(255,255,255,.14);--cursive-line:rgba(255,255,255,.12);position:relative;display:inline-block;flex:none;width:calc(var(--cursive-slot) * 3 + 8px);height:42px;color:var(--cursive-ink);font:inherit}
.cursive-wheel *{box-sizing:border-box}
.cursive-wheel__pill{position:absolute;top:0;bottom:0;left:50%;width:calc(var(--cursive-slot) * 3 + 8px);overflow:hidden;border:1px solid transparent;border-radius:999px;translate:-50% 0;touch-action:pan-y;user-select:none;-webkit-user-select:none;transition:width .42s cubic-bezier(.3,1.15,.4,1),background-color .25s,border-color .25s,box-shadow .3s}
.cursive-wheel[data-open]{z-index:20}
.cursive-wheel[data-open] .cursive-wheel__pill{width:min(calc(var(--cursive-slot) * 5 + 8px),96vw);border-color:var(--cursive-edge);background:var(--cursive-surface);box-shadow:0 16px 44px rgba(0,0,0,.38);-webkit-backdrop-filter:blur(18px) saturate(150%);backdrop-filter:blur(18px) saturate(150%)}
.cursive-wheel__pill::before{content:'';position:absolute;top:3px;bottom:3px;left:calc(50% - var(--cursive-slot) / 2);width:var(--cursive-slot);border-radius:999px;background:var(--cursive-line)}
.cursive-wheel .cursive-wheel__item{position:absolute;top:0;bottom:0;left:calc(50% - var(--cursive-slot) / 2);display:flex;align-items:center;justify-content:center;gap:6px;width:var(--cursive-slot);margin:0;padding:0 6px;border:0;border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:13.5px;font-weight:500;text-decoration:none;white-space:nowrap;cursor:pointer;opacity:0;transition:background-color .2s}
.cursive-wheel .cursive-wheel__item[data-current]{opacity:1}
.cursive-wheel .cursive-wheel__item[data-middle]{font-weight:600}
.cursive-wheel .cursive-wheel__item:hover{background:rgba(127,127,127,.16);color:inherit}
.cursive-wheel .cursive-wheel__item:focus-visible{outline:2px solid #4f9dff;outline-offset:-3px}
.cursive-wheel__label{overflow:hidden;text-overflow:ellipsis}
.cursive-wheel__item svg{flex:none;width:16px;height:16px}
@media (prefers-reduced-motion:reduce){.cursive-wheel *{transition:none!important}}
`

function addStyles() {
  if (document.querySelector('style[data-cursive="wheel"]')) return
  const style = document.createElement('style')
  style.dataset.cursive = 'wheel'
  style.textContent = STYLES
  document.head.prepend(style)
}

const EASE = 95 // milliseconds the wheel takes to cover most of what is left
const PAUSE = 150 // quiet time after a scroll before it comes to rest on an item
const PER_PLACE = 75 // how far to scroll for one place

// How visible an item is, by its distance from the middle: closed, then open.
const CLOSED: [number, number][] = [[0, 1], [1, 0.58], [1.55, 0]]
const OPEN: [number, number][] = [[0, 1], [1, 0.82], [2, 0.38], [2.55, 0]]

function fade(points: [number, number][], distance: number) {
  for (let i = 1; i < points.length; i += 1) {
    const [from, high] = points[i - 1]
    const [to, low] = points[i]
    if (distance <= to) return high + ((low - high) * (distance - from)) / (to - from)
  }
  return 0
}

/** A distance round a wheel of `count` places, taken whichever way is shorter. */
const wrap = (distance: number, count: number) => ((((distance + count / 2) % count) + count) % count) - count / 2

/**
 * Turns a row of elements like a wheel. Its position can lie between two places,
 * so it glides. It writes to the elements directly, once per frame, and rests
 * when nothing is moving. Distances are counted in places.
 */
function createSpinner(elements: HTMLElement[], start: number) {
  const count = elements.length
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  let position = start
  let target = start
  let openness = 0
  let wanted = 0
  let heading = 0 // which way the last scroll went
  let pushed = 0 // when it came, or 0 once the wheel knows where to rest
  let frame = 0
  let before = 0

  const draw = () => {
    const middle = ((Math.round(position) % count) + count) % count
    elements.forEach((element, index) => {
      const offset = wrap(index - position, count)
      const distance = Math.abs(offset)
      // With few items, one is hidden while it crosses from one side to the other.
      const crossing = Math.max(0, Math.min(1, (count / 2 - distance) * 2))
      const shown = (fade(CLOSED, distance) * (1 - openness) + fade(OPEN, distance) * openness) * crossing
      const size = 1 - 0.05 * openness * Math.max(0, distance - 1)
      element.style.transform = `translateX(calc(var(--cursive-slot) * ${offset.toFixed(4)})) scale(${size.toFixed(4)})`
      element.style.opacity = shown.toFixed(3)
      element.style.pointerEvents = shown > 0.15 ? 'auto' : 'none'
      element.toggleAttribute('data-middle', index === middle)
    })
  }

  const tick = (now: number) => {
    const passed = Math.min(64, Math.max(0, now - before))
    before = now
    if (pushed && now - pushed > PAUSE) {
      // Lean the way it was going, so a gentle nudge still moves on.
      target = Math.round(target + heading * 0.3)
      pushed = 0
    }
    const share = still?.matches ? 1 : 1 - Math.exp(-passed / EASE)
    position += (target - position) * share
    openness += (wanted - openness) * share
    const done = !pushed && Math.abs(target - position) < 0.001 && Math.abs(wanted - openness) < 0.002
    if (done) {
      position = target
      openness = wanted
    }
    draw()
    frame = done ? 0 : requestAnimationFrame(tick)
  }

  const wake = () => {
    if (frame) return
    before = performance.now()
    frame = requestAnimationFrame(tick)
  }

  draw()

  return {
    /** A scroll: move on by this many places. */
    push(places: number) {
      target += places
      heading = Math.sign(places) || heading
      pushed = performance.now()
      wake()
    },
    /** A finger dragging: follow it exactly. */
    hold(places: number) {
      position += places
      target = position
      pushed = 0
      draw()
    },
    /** A finger letting go, at `speed` places per millisecond. */
    fling(speed: number) {
      target = Math.round(position + Math.max(-5, Math.min(5, speed * 220)))
      pushed = 0
      wake()
    },
    goTo(index: number) {
      target = Math.round(position + wrap(index - position, count))
      pushed = 0
      wake()
    },
    open(isOpen: boolean) {
      wanted = isOpen ? 1 : 0
      wake()
    },
    stop() {
      cancelAnimationFrame(frame)
      frame = 0
    },
  }
}

interface Held { id: number; start: number; x: number; time: number; speed: number }

/**
 * Navigation as a wheel: the current item in the middle with one on each side.
 * Pointed at, it opens into a glass pill showing more. Scrolling and dragging
 * spin it freely, and it comes to rest on an item.
 */
export function WheelNav({
  items, value, defaultValue, onChange, itemWidth, color, className, style, onKeyDown, onBlur, ...rest
}: WheelNavProps) {
  const [own, setOwn] = useState(defaultValue)
  const chosen = value ?? own
  const current = Math.max(0, items.findIndex((item) => item.id === chosen))
  const order = items.map((item) => item.id).join('\n')
  const [open, setOpen] = useState(false)
  const pill = useRef<HTMLDivElement>(null)
  const spinner = useRef<ReturnType<typeof createSpinner> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const drag = useRef<Held | null>(null)
  const dragged = useRef(false)
  const touched = useRef(false)
  const home = useRef(current)
  home.current = current

  const elements = () => Array.from(pill.current?.querySelectorAll<HTMLElement>('.cursive-wheel__item') ?? [])

  const show = () => {
    clearTimeout(timer.current)
    setOpen(true)
  }
  // Closing waits a moment, then the wheel comes back to the current item.
  const hide = (wait = 260) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setOpen(false)
      spinner.current?.goTo(home.current)
    }, wait)
  }

  useBeforePaint(addStyles, [])
  useBeforePaint(() => {
    const made = createSpinner(elements(), home.current)
    spinner.current = made
    return () => made.stop()
  }, [order])
  useBeforePaint(() => { spinner.current?.goTo(current) }, [current])
  useBeforePaint(() => { spinner.current?.open(open) }, [open, order])
  useEffect(() => () => clearTimeout(timer.current), [])

  // Scrolling over the wheel spins it instead of moving the page: the harder the
  // scroll, the further it goes. React cannot cancel a wheel event, so this
  // listens for itself.
  useEffect(() => {
    const element = pill.current
    if (!element) return undefined
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey) return // pinching to zoom
      event.preventDefault()
      event.stopPropagation()
      const unit = event.deltaMode === 1 ? 32 : 1
      const by = (Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY) * unit
      clearTimeout(timer.current)
      setOpen(true)
      spinner.current?.push(by / PER_PLACE)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])

  // On a touch screen it stays open until something else is touched.
  useEffect(() => {
    if (!open) return undefined
    const away = (event: Event) => { if (!pill.current?.contains(event.target as Node)) hide(0) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  })

  // A finger holds the wheel and can fling it.
  const press = (event: ReactPointerEvent) => {
    dragged.current = false
    touched.current = event.pointerType === 'touch'
    if (event.pointerType === 'mouse') return
    drag.current = { id: event.pointerId, start: event.clientX, x: event.clientX, time: event.timeStamp, speed: 0 }
  }
  const move = (event: ReactPointerEvent) => {
    const held = drag.current
    if (!held || event.pointerId !== held.id) return
    if (!dragged.current && Math.abs(event.clientX - held.start) < 6) return
    dragged.current = true
    show()
    const places = (held.x - event.clientX) / (elements()[0]?.offsetWidth || 100)
    held.speed = places / Math.max(8, event.timeStamp - held.time)
    held.x = event.clientX
    held.time = event.timeStamp
    spinner.current?.hold(places)
  }
  const release = (event: ReactPointerEvent) => {
    const held = drag.current
    drag.current = null
    if (!held || !dragged.current) return
    // A finger that stopped before lifting does not fling it.
    spinner.current?.fling(event.timeStamp - held.time < 90 ? held.speed : 0)
  }

  const choose = (event: ReactMouseEvent<HTMLElement>, index: number) => {
    // Lifting a finger after a drag is not a choice.
    if (dragged.current) {
      event.preventDefault()
      return
    }
    // A first touch on the current item opens the wheel.
    if (!open && touched.current && index === current) {
      event.preventDefault()
      show()
      return
    }
    const { id } = items[index]
    setOwn(id)
    onChange?.(id, event)
    if (touched.current) hide(350)
  }

  return (
    <nav
      {...rest}
      className={className ? `cursive-wheel ${className}` : 'cursive-wheel'}
      data-open={open || undefined}
      style={{
        ...(itemWidth ? { '--cursive-slot': `${itemWidth}px` } : null),
        ...(color ? { '--cursive-line': color } : null),
        ...style,
      } as CSSProperties}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key === 'Escape') {
          hide(0)
          return
        }
        const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
        if (!by) return
        event.preventDefault()
        const all = elements()
        all[(all.indexOf(event.target as HTMLElement) + by + all.length) % all.length]?.focus()
      }}
      onBlur={(event) => {
        onBlur?.(event)
        if (!event.currentTarget.contains(event.relatedTarget) && !pill.current?.matches(':hover')) hide()
      }}
    >
      <div
        ref={pill}
        className="cursive-wheel__pill"
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') show() }}
        onPointerLeave={(event) => { if (event.pointerType === 'mouse') hide() }}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        // Focusing scrolls a clipped box in some browsers; the wheel turns instead.
        onScroll={(event) => { event.currentTarget.scrollLeft = 0 }}
      >
        {items.map((item, index) => {
          const on = index === current
          const shared = {
            className: 'cursive-wheel__item',
            'data-current': on || undefined,
            draggable: false,
            // Tabbing along the items turns the wheel to follow.
            onFocus: (event: { target: Element }) => {
              if (!event.target.matches(':focus-visible')) return
              show()
              spinner.current?.goTo(index)
            },
            onClick: (event: ReactMouseEvent<HTMLElement>) => choose(event, index),
          }
          const inside = <>{item.icon}<span className="cursive-wheel__label">{item.label}</span></>
          return item.href !== undefined
            ? <a key={item.id} {...shared} href={item.href} target={item.target}
              rel={item.rel ?? (item.target === '_blank' ? 'noreferrer' : undefined)}
              aria-current={on ? 'page' : undefined}>{inside}</a>
            : <button key={item.id} {...shared} type="button" aria-current={on ? 'true' : undefined}>{inside}</button>
        })}
      </div>
    </nav>
  )
}
