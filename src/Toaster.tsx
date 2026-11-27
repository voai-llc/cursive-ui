import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react'

export type ToastType = 'plain' | 'success' | 'error' | 'loading'

export interface ToastOptions {
  /** Use the same id again to change a toast that is showing. */
  id?: string
  type?: ToastType
  /** A second, quieter line. */
  description?: ReactNode
  /** Milliseconds on screen. `Infinity` keeps it until dismissed. */
  duration?: number
  /** A button, such as Undo. The toast closes after it is pressed. */
  action?: { label: string; onClick: () => void }
}

export interface ToastItem extends ToastOptions {
  id: string
  title: ReactNode
  version: number
  gone?: boolean
}

export interface PromiseMessages<T> {
  loading: ReactNode
  success: ReactNode | ((value: T) => ReactNode)
  error: ReactNode | ((reason: unknown) => ReactNode)
}

export interface Toast {
  (title: ReactNode, options?: ToastOptions): string
  success: (title: ReactNode, options?: ToastOptions) => string
  error: (title: ReactNode, options?: ToastOptions) => string
  loading: (title: ReactNode, options?: ToastOptions) => string
  /** Shows loading, then success or error. Gives back the same promise. */
  promise: <T>(work: Promise<T>, messages: PromiseMessages<T>, options?: ToastOptions) => Promise<T>
  /** Closes one toast, or all of them. */
  dismiss: (id?: string) => void
}

export interface ToastStore {
  toast: Toast
  subscribe: (listener: () => void) => () => void
  read: () => ToastItem[]
}

const NONE: ToastItem[] = []
let count = 0

/** A separate list of toasts, for a second `Toaster` of its own. */
export function createToasts(): ToastStore {
  let items = NONE
  const listeners = new Set<() => void>()
  const publish = (next: ToastItem[]) => {
    items = next
    listeners.forEach((listener) => listener())
  }
  const show = (title: ReactNode, options: ToastOptions = {}) => {
    const id = options.id || `toast-${(count += 1)}`
    const old = items.find((item) => item.id === id)
    const item: ToastItem = { ...options, id, title, version: (old?.version || 0) + 1 }
    publish(old ? items.map((each) => (each === old ? item : each)) : [...items, item])
    return id
  }
  const dismiss = (id?: string) => {
    const leaving = items.filter((item) => !item.gone && (id === undefined || item.id === id))
    if (!leaving.length) return
    publish(items.map((item) => (leaving.includes(item) ? { ...item, gone: true } : item)))
    // Removed once it has had time to leave.
    setTimeout(() => publish(items.filter((item) => !(item.gone && leaving.some((each) => each.id === item.id)))), 320)
  }
  const toast = Object.assign((title: ReactNode, options?: ToastOptions) => show(title, options), {
    success: (title: ReactNode, options?: ToastOptions) => show(title, { ...options, type: 'success' }),
    error: (title: ReactNode, options?: ToastOptions) => show(title, { ...options, type: 'error' }),
    loading: (title: ReactNode, options?: ToastOptions) => show(title, { duration: Infinity, ...options, type: 'loading' }),
    promise<T>(work: Promise<T>, messages: PromiseMessages<T>, options?: ToastOptions) {
      const id = show(messages.loading, { ...options, type: 'loading', duration: Infinity })
      // If it was closed while loading, the result is not brought back.
      const still = () => items.some((item) => item.id === id && !item.gone)
      work.then(
        (value) => { if (still()) show(typeof messages.success === 'function' ? messages.success(value) : messages.success, { ...options, id, type: 'success' }) },
        (reason) => { if (still()) show(typeof messages.error === 'function' ? messages.error(reason) : messages.error, { ...options, id, type: 'error' }) },
      )
      return work
    },
    dismiss,
  }) as Toast
  return {
    toast,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    read: () => items,
  }
}

const shared = createToasts()

/** Show a toast from anywhere: `toast('Saved')`. */
export const toast = shared.toast

export interface ToasterProps {
  position?: 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
  /** Milliseconds each toast stays, unless it says otherwise. */
  duration?: number
  /** How many are seen at once. */
  visible?: number
  /** Stay inside the nearest positioned parent instead of the window. */
  contained?: boolean
  /** A list from `createToasts`, instead of the shared one. */
  store?: ToastStore
  label?: string
  className?: string
  style?: CSSProperties
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect
const GAP = 10
const PEEK = 10

// Placed first in the page, so your own classes override it.
const STYLES = `
.cursive-toaster{--cursive-surface:#1c1c1c;--cursive-ink:#f2f2f2;--cursive-muted:#9a9a9a;--cursive-edge:#303030;--cursive-good:#34c759;--cursive-bad:#ff6b6b;--cursive-line:#4f9dff;position:fixed;z-index:9999;width:min(356px,calc(100% - 32px));pointer-events:none;color:var(--cursive-ink);font:inherit;text-align:left}
.cursive-toaster *{box-sizing:border-box}
.cursive-toaster[data-contained]{position:absolute}
.cursive-toaster[data-y="top"]{top:16px}
.cursive-toaster[data-y="bottom"]{bottom:16px}
.cursive-toaster[data-x="left"]{left:16px}
.cursive-toaster[data-x="right"]{right:16px}
.cursive-toaster[data-x="center"]{left:50%;translate:-50% 0}
.cursive-toaster__list{position:relative;margin:0;padding:0;list-style:none}
.cursive-toast{position:absolute;left:0;right:0;margin:0;pointer-events:auto;touch-action:pan-y;transition:translate .45s cubic-bezier(.25,1.2,.4,1),scale .4s ease,height .35s ease,opacity .25s;animation:cursive-toast-in .45s cubic-bezier(.25,1.3,.4,1)}
.cursive-toaster[data-y="bottom"] .cursive-toast{bottom:0;--from:24px;transform-origin:top center}
.cursive-toaster[data-y="top"] .cursive-toast{top:0;--from:-24px;transform-origin:bottom center}
.cursive-toast::after{content:"";position:absolute;left:0;right:0;top:-${GAP}px;bottom:-${GAP}px;z-index:-1}
.cursive-toast__card{position:relative;height:100%;overflow:hidden;border:1px solid var(--cursive-edge);border-radius:18px;background:var(--cursive-surface);box-shadow:0 14px 40px -12px rgba(0,0,0,.5)}
.cursive-toast__body{display:flex;align-items:center;gap:12px;padding:14px 14px 14px 16px;transition:opacity .25s}
.cursive-toast[data-behind] .cursive-toast__body{opacity:0}
.cursive-toast__icon{flex:none;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.cursive-toast[data-type="success"] .cursive-toast__icon{color:var(--cursive-good)}
.cursive-toast[data-type="error"] .cursive-toast__icon{color:var(--cursive-bad)}
.cursive-toast__icon path,.cursive-toast__icon circle{stroke-dasharray:1;animation:cursive-toast-draw .5s ease .12s backwards}
.cursive-toast__icon path+path{animation-delay:.32s}
.cursive-toast[data-type="loading"] .cursive-toast__icon{color:var(--cursive-line);animation:cursive-toast-spin .8s linear infinite}
.cursive-toast[data-type="loading"] .cursive-toast__icon circle{stroke-dasharray:.7 .3;animation:none}
.cursive-toast__text{flex:1;min-width:0;font-size:14px;line-height:1.4;overflow-wrap:break-word}
.cursive-toast__text strong{display:block;font-weight:600}
.cursive-toast__text small{display:block;color:var(--cursive-muted);font-size:13px}
.cursive-toaster .cursive-toast__action,.cursive-toaster .cursive-toast__close{flex:none;margin:0;border:0;font:inherit;cursor:pointer;transition:background-color .2s,color .2s,scale .2s,opacity .2s}
.cursive-toaster .cursive-toast__action{height:30px;padding:0 13px;border-radius:99px;background:var(--cursive-ink);color:var(--cursive-surface);font-size:12.5px;font-weight:600}
.cursive-toaster .cursive-toast__close{display:grid;place-items:center;width:28px;height:28px;padding:0;border-radius:50%;background:transparent;color:var(--cursive-muted)}
.cursive-toaster .cursive-toast__close:hover{background:rgba(127,127,127,.16);color:var(--cursive-ink)}
.cursive-toaster .cursive-toast__action:active,.cursive-toaster .cursive-toast__close:active{scale:.92}
.cursive-toaster button:focus-visible{outline:2px solid var(--cursive-line);outline-offset:1px}
.cursive-toast__close svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
.cursive-toast__time{position:absolute;left:16px;right:16px;bottom:0;height:2px;border-radius:2px;background:var(--cursive-muted);opacity:.45;transform-origin:left;animation:cursive-toast-time linear both}
.cursive-toast[data-type="success"] .cursive-toast__time{background:var(--cursive-good)}
.cursive-toast[data-type="error"] .cursive-toast__time{background:var(--cursive-bad)}
.cursive-toast[data-behind] .cursive-toast__time{opacity:0}
.cursive-toast[data-dragging]{transition:none}
.cursive-toast[data-gone]{pointer-events:none}
@keyframes cursive-toast-in{from{opacity:0;transform:translateY(var(--from)) scale(.94)}}
@keyframes cursive-toast-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes cursive-toast-spin{to{rotate:360deg}}
@keyframes cursive-toast-time{from{scale:1 1}to{scale:0 1}}
@media (prefers-reduced-motion:reduce){.cursive-toaster *{animation:none!important;transition:none!important}.cursive-toast__time{display:none}}
`

function addStyles() {
  if (document.querySelector('style[data-cursive="toaster"]')) return
  const style = document.createElement('style')
  style.dataset.cursive = 'toaster'
  style.textContent = STYLES
  document.head.prepend(style)
}

function Icon({ type }: { type: ToastType }) {
  if (type === 'plain') return null
  return (
    <svg className="cursive-toast__icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" pathLength="1" />
      {type === 'success' && <path d="M7.8 12.4l2.9 2.9 5.6-6" pathLength="1" />}
      {type === 'error' && <><path d="M9 9l6 6" pathLength="1" /><path d="M15 9l-6 6" pathLength="1" /></>}
    </svg>
  )
}

interface CardProps {
  item: ToastItem
  duration: number
  paused: boolean
  behind: boolean
  place: CSSProperties
  height: number | undefined
  onHeight: (id: string, height: number) => void
  dismiss: (id: string) => void
}

function Card({ item, duration, paused, behind, place, height, onHeight, dismiss }: CardProps) {
  const type = item.type || 'plain'
  const time = item.duration ?? (type === 'loading' ? Infinity : duration)
  const [drag, setDrag] = useState(0)
  const [flung, setFlung] = useState(0)
  const from = useRef<number | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const left = useRef(time)
  const seen = useRef(item.version)
  if (seen.current !== item.version) {
    seen.current = item.version
    left.current = time
  }

  // Its natural height, even while it is squeezed behind another.
  useBeforePaint(() => {
    const node = body.current
    if (!node) return undefined
    const report = () => onHeight(item.id, node.offsetHeight + 2)
    report()
    if (typeof ResizeObserver === 'undefined') return undefined
    const watch = new ResizeObserver(report)
    watch.observe(node)
    return () => watch.disconnect()
  }, [item.id, item.version])

  // The clock stops while paused and carries on from where it was.
  useEffect(() => {
    if (paused || item.gone || !Number.isFinite(time)) return undefined
    const started = Date.now()
    const timer = setTimeout(() => dismiss(item.id), left.current)
    return () => {
      clearTimeout(timer)
      left.current = Math.max(600, left.current - (Date.now() - started))
    }
  }, [paused, item.gone, item.version, time])

  const release = () => {
    if (from.current === null) return
    from.current = null
    if (Math.abs(drag) > 90) {
      setFlung(Math.sign(drag))
      dismiss(item.id)
    } else setDrag(0)
  }

  const x = flung ? `${flung * 120}%` : `${drag}px`
  return (
    <li
      className="cursive-toast"
      data-type={type}
      data-behind={behind || undefined}
      data-gone={item.gone || undefined}
      data-dragging={(drag !== 0 && !flung) || undefined}
      role={type === 'error' ? 'alert' : undefined}
      tabIndex={item.gone ? -1 : 0}
      style={{
        ...place,
        height,
        translate: `${x} ${(place as { '--y'?: string })['--y'] || '0px'}`,
        opacity: item.gone ? 0 : drag ? 1 - Math.min(0.7, Math.abs(drag) / 240) : place.opacity,
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        dismiss(item.id)
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || (event.target as Element).closest('button, a')) return
        from.current = event.clientX
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => { if (from.current !== null) setDrag(event.clientX - from.current) }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div className="cursive-toast__card">
        <div ref={body} className="cursive-toast__body">
          <Icon key={type} type={type} />
          <div className="cursive-toast__text">
            <strong>{item.title}</strong>
            {item.description && <small>{item.description}</small>}
          </div>
          {item.action && <button type="button" className="cursive-toast__action"
            onClick={() => { item.action?.onClick(); dismiss(item.id) }}>{item.action.label}</button>}
          <button type="button" className="cursive-toast__close" aria-label="Dismiss" onClick={() => dismiss(item.id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        {Number.isFinite(time) && <span key={item.version} className="cursive-toast__time" aria-hidden="true"
          style={{ animationDuration: `${time}ms`, animationPlayState: paused ? 'paused' : 'running' }} />}
      </div>
    </li>
  )
}

/**
 * Where toasts appear. Put one near the root of your app. They stack like cards,
 * open out when pointed at or focused (the clocks wait meanwhile) and can be
 * swiped away.
 */
export function Toaster({
  position = 'bottom-right', duration = 4000, visible = 3, contained = false, store = shared, label = 'Notifications', className, style,
}: ToasterProps) {
  const items = useSyncExternalStore(store.subscribe, store.read, () => NONE)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [away, setAway] = useState(false)
  const [heights, setHeights] = useState<Record<string, number>>({})
  const [y, x] = position.split('-')

  useBeforePaint(addStyles, [])

  useEffect(() => {
    const look = () => setAway(document.hidden)
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])

  const live = items.filter((item) => !item.gone)
  // A list that empties under the pointer never hears it leave.
  useEffect(() => {
    if (live.length) return
    setHover(false)
    setFocus(false)
  }, [live.length])

  const open = hover || focus
  const newest = [...live].reverse()
  const front = heights[newest[0]?.id] || 0
  const offsets: Record<string, number> = {}
  let total = 0
  newest.slice(0, visible).forEach((item) => {
    offsets[item.id] = total
    total += (heights[item.id] || 0) + GAP
  })
  const tall = open ? Math.max(0, total - GAP) : front + Math.max(0, Math.min(newest.length, visible) - 1) * PEEK
  const last = useRef<Record<string, CSSProperties>>({})
  const up = y === 'bottom' ? -1 : 1

  return (
    <section
      className={className ? `cursive-toaster ${className}` : 'cursive-toaster'}
      data-x={x}
      data-y={y}
      data-contained={contained || undefined}
      aria-label={label}
      style={style}
    >
      <ol
        className="cursive-toaster__list"
        aria-live="polite"
        style={{ height: tall }}
        onPointerEnter={(event) => { if (event.pointerType !== 'touch') setHover(true) }}
        onPointerMove={(event) => { if (event.pointerType !== 'touch') setHover(true) }}
        onPointerLeave={() => setHover(false)}
        onFocus={(event) => { if ((event.target as Element).matches(':focus-visible')) setFocus(true) }}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setFocus(false) }}
      >
        {items.map((item) => {
          const depth = newest.indexOf(item)
          // A leaving toast stays where it was.
          let place = last.current[item.id] || {}
          if (depth >= 0) {
            const shown = depth < visible
            const lift = open ? (offsets[item.id] ?? total) : Math.min(depth, visible) * PEEK
            place = {
              '--y': `${up * lift}px`,
              scale: open ? '1' : String(1 - Math.min(depth, visible) * 0.05),
              zIndex: items.length - depth,
              opacity: shown ? 1 : 0,
              visibility: shown ? undefined : 'hidden',
            } as CSSProperties
            last.current[item.id] = place
          }
          const behind = !open && depth > 0
          return <Card key={item.id} item={item} duration={duration} paused={open || away || depth >= visible} behind={behind} place={place}
            height={behind ? front || undefined : heights[item.id]} dismiss={store.toast.dismiss}
            onHeight={(id, value) => setHeights((now) => (now[id] === value ? now : { ...now, [id]: value }))} />
        })}
      </ol>
    </section>
  )
}
