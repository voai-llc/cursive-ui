import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'

export interface Tab {
  id: string
  label: ReactNode
  icon?: ReactNode
  /** A small count or note beside the label. */
  badge?: ReactNode
  disabled?: boolean
  /** What shows under the tabs when this one is chosen. */
  content?: ReactNode
}

export interface TabsProps {
  items: Tab[]
  value?: string
  defaultValue?: string
  onChange?: (id: string) => void
  /** A sliding pill, or a line underneath. */
  variant?: 'pill' | 'line'
  /** Share the full width equally. */
  stretch?: boolean
  /** What the choice is about, for screen readers. */
  'aria-label'?: string
  /** Colour of the pill or line. */
  color?: string
  className?: string
  style?: CSSProperties
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

// Placed first in the page, so your own classes override it.
const STYLES = `
.cursive-tabs{--cursive-surface:#161616;--cursive-ink:#f2f2f2;--cursive-muted:#8d8d8d;--cursive-edge:#2a2a2a;--cursive-line:#f2f2f2;--cursive-on:#0b0b0b;display:inline-flex;flex-direction:column;align-items:stretch;max-width:100%;color:var(--cursive-ink);font:inherit}
.cursive-tabs *{box-sizing:border-box}
.cursive-tabs[data-stretch]{display:flex;width:100%}
.cursive-tabs__list{max-width:100%;overflow-x:auto;scrollbar-width:none;border:1px solid var(--cursive-edge);border-radius:99px;background:var(--cursive-surface)}
.cursive-tabs__list::-webkit-scrollbar{display:none}
.cursive-tabs__track{position:relative;display:flex;gap:2px;width:max-content;min-width:100%;padding:4px;touch-action:pan-y}
.cursive-tabs[data-overflow] .cursive-tabs__track{touch-action:pan-x pan-y}
.cursive-tabs .cursive-tabs__tab{position:relative;z-index:2;display:flex;flex:none;align-items:center;justify-content:center;gap:7px;height:36px;margin:0;padding:0 16px;border:0;border-radius:99px;background:transparent;color:var(--cursive-muted);font:inherit;font-size:14px;font-weight:600;white-space:nowrap;cursor:pointer;user-select:none;transition:color .25s}
.cursive-tabs[data-stretch] .cursive-tabs__tab{flex:1 0 auto}
.cursive-tabs .cursive-tabs__tab:hover{color:var(--cursive-ink)}
.cursive-tabs .cursive-tabs__tab[data-on]{color:var(--cursive-on)}
.cursive-tabs .cursive-tabs__tab:disabled{opacity:.4;cursor:default}
.cursive-tabs .cursive-tabs__tab:focus-visible{outline:2px solid #4f9dff;outline-offset:-2px}
.cursive-tabs__tab svg{width:17px;height:17px}
.cursive-tabs__badge{padding:1px 7px;border-radius:99px;background:rgba(127,127,127,.22);font-size:11.5px;line-height:17px}
.cursive-tabs__blob,.cursive-tabs__hover{position:absolute;top:4px;bottom:4px;border-radius:99px;pointer-events:none}
.cursive-tabs__blob{z-index:1;background:var(--cursive-line)}
.cursive-tabs__hover{z-index:0;background:rgba(127,127,127,.14);opacity:0;transition:opacity .2s}
.cursive-tabs__hover[data-on]{opacity:1}
.cursive-tabs[data-ready] .cursive-tabs__hover{transition:opacity .2s,left .25s ease,right .25s ease}
.cursive-tabs[data-ready] .cursive-tabs__blob{transition:left .42s cubic-bezier(.35,1.15,.4,1),right .24s cubic-bezier(.4,0,.2,1),scale .2s}
.cursive-tabs[data-ready][data-way="back"] .cursive-tabs__blob{transition:left .24s cubic-bezier(.4,0,.2,1),right .42s cubic-bezier(.35,1.15,.4,1),scale .2s}
.cursive-tabs[data-dragging] .cursive-tabs__blob{transition:scale .2s!important;scale:1.04 1.1}
.cursive-tabs[data-dragging] .cursive-tabs__tab{cursor:grabbing}
.cursive-tabs[data-variant="line"] .cursive-tabs__list{border-width:0 0 1px;border-radius:0;background:transparent}
.cursive-tabs[data-variant="line"] .cursive-tabs__track{padding:0 0 6px}
.cursive-tabs[data-variant="line"] .cursive-tabs__tab[data-on]{color:var(--cursive-ink)}
.cursive-tabs[data-variant="line"] .cursive-tabs__blob{top:auto;bottom:0;height:2.5px}
.cursive-tabs[data-variant="line"] .cursive-tabs__hover{top:0;bottom:6px;border-radius:11px}
.cursive-tabs__panel{margin-top:14px;outline-offset:3px;animation:cursive-tabs-in .35s ease}
.cursive-tabs__panel:focus-visible{outline:2px solid #4f9dff;border-radius:8px}
.cursive-tabs__panel[data-way="back"]{--from:-14px}
@keyframes cursive-tabs-in{from{opacity:0;translate:var(--from,14px) 0}}
@media (prefers-reduced-motion:reduce){.cursive-tabs *{animation:none!important;transition:none!important}}
`

function addStyles() {
  if (document.querySelector('style[data-cursive="tabs"]')) return
  const style = document.createElement('style')
  style.dataset.cursive = 'tabs'
  style.textContent = STYLES
  document.head.prepend(style)
}

interface Spot { left: number; width: number }

/**
 * Tabs, or a segmented control. The marker stretches towards the new choice and
 * catches itself up, and it can be dragged. Give the items `content` and they
 * work as real tabs; without it, as a group of radio buttons.
 */
export function Tabs({
  items, value, defaultValue, onChange, variant = 'pill', stretch = false, color, className, style, ...rest
}: TabsProps) {
  const [own, setOwn] = useState(() => defaultValue ?? items.find((item) => !item.disabled)?.id)
  const chosen = value ?? own
  const index = items.findIndex((item) => item.id === chosen)
  const paged = items.some((item) => item.content !== undefined)
  const [spots, setSpots] = useState<Spot[]>([])
  const [full, setFull] = useState(0)
  const [over, setOver] = useState<number | null>(null)
  const [lastOver, setLastOver] = useState(0)
  const [dragged, setDragged] = useState<number | null>(null)
  const [overflow, setOverflow] = useState(false)
  const [ready, setReady] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const press = useRef<{ x: number; grab: number; moved: boolean } | null>(null)
  const swallow = useRef(false)
  const way = useRef({ index, back: false })
  if (way.current.index !== index) way.current = { index, back: index < way.current.index }
  const id = useId()

  useBeforePaint(addStyles, [])

  // Where every tab sits, kept up to date as sizes and fonts change.
  useBeforePaint(() => {
    const node = track.current
    if (!node) return undefined
    const tabs = () => Array.from(node.querySelectorAll<HTMLElement>('.cursive-tabs__tab'))
    const measure = () => {
      const next = tabs().map((tab) => ({ left: tab.offsetLeft, width: tab.offsetWidth }))
      setSpots((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
      setFull(node.offsetWidth)
      const list = node.parentElement
      setOverflow(!!list && node.offsetWidth > list.clientWidth + 1)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const watch = new ResizeObserver(measure)
    watch.observe(node)
    tabs().forEach((tab) => watch.observe(tab))
    return () => watch.disconnect()
  }, [items.length, variant, stretch])

  // The first placing is instant; later ones slide.
  const placed = !!spots[index]?.width
  useEffect(() => {
    if (!placed) return undefined
    const timer = setTimeout(() => setReady(true), 60)
    return () => clearTimeout(timer)
  }, [placed])

  // A chosen tab that is scrolled out of sight is brought back.
  useEffect(() => {
    const list = track.current?.parentElement
    const spot = spots[index]
    if (!list || !spot || !overflow) return
    if (spot.left < list.scrollLeft) list.scrollTo?.({ left: spot.left - 4, behavior: 'smooth' })
    else if (spot.left + spot.width > list.scrollLeft + list.clientWidth) list.scrollTo?.({ left: spot.left + spot.width - list.clientWidth + 4, behavior: 'smooth' })
  }, [index, spots, overflow])

  const choose = (next: number) => {
    const item = items[next]
    if (!item || item.disabled || item.id === chosen) return
    setOwn(item.id)
    onChange?.(item.id)
  }

  const step = (from: number, by: number) => {
    for (let turn = 1; turn <= items.length; turn += 1) {
      const next = (((from + by * turn) % items.length) + items.length) % items.length
      if (!items[next].disabled) return next
    }
    return from
  }

  // The tab whose middle is closest to a point on the track.
  const nearest = (centre: number) => spots.reduce((best, spot, at) => {
    if (items[at]?.disabled) return best
    const far = Math.abs(spot.left + spot.width / 2 - centre)
    return best < 0 || far < Math.abs(spots[best].left + spots[best].width / 2 - centre) ? at : best
  }, -1)

  const here = spots[index]
  const hovered = spots[over ?? lastOver]
  // While dragged, the marker takes the size of whatever it is passing over.
  const carried = dragged === null ? null : { width: spots[nearest(dragged)]?.width || here?.width || 0, centre: dragged }
  const blob = carried
    ? { left: carried.centre - carried.width / 2, width: carried.width }
    : here
  const edges = (spot: Spot): CSSProperties => ({ left: spot.left, right: Math.max(0, full - spot.left - spot.width) })
  const finish = () => {
    if (!press.current) return
    if (press.current.moved && dragged !== null) {
      choose(nearest(dragged))
      swallow.current = true
      setTimeout(() => { swallow.current = false }, 0)
    }
    press.current = null
    setDragged(null)
  }
  const shown = items[index]

  return (
    <div
      className={className ? `cursive-tabs ${className}` : 'cursive-tabs'}
      data-variant={variant}
      data-stretch={stretch || undefined}
      data-ready={ready || undefined}
      data-way={way.current.back ? 'back' : undefined}
      data-dragging={dragged !== null || undefined}
      data-overflow={overflow || undefined}
      style={{ ...(color ? { '--cursive-line': color } : null), ...style } as CSSProperties}
    >
      <div className="cursive-tabs__list">
        <div
          ref={track}
          className="cursive-tabs__track"
          role={paged ? 'tablist' : 'radiogroup'}
          aria-label={rest['aria-label']}
          onPointerLeave={() => setOver(null)}
          onPointerDown={(event) => {
            const tab = (event.target as Element).closest<HTMLElement>('.cursive-tabs__tab')
            // Only the chosen tab can be picked up.
            if (event.button !== 0 || !tab || !here || tab.dataset.on === undefined) return
            press.current = { x: event.clientX, grab: here.left + here.width / 2, moved: false }
          }}
          onPointerMove={(event) => {
            const held = press.current
            if (!held) return
            const far = event.clientX - held.x
            if (!held.moved && Math.abs(far) < 5) return
            if (!held.moved) {
              held.moved = true
              event.currentTarget.setPointerCapture(event.pointerId)
            }
            const first = spots[0]
            const end = spots[spots.length - 1]
            setDragged(Math.max(first.left + first.width / 2, Math.min(end.left + end.width / 2, held.grab + far)))
          }}
          onPointerUp={finish}
          onPointerCancel={finish}
        >
          {blob && <span className="cursive-tabs__blob" aria-hidden="true" style={edges(blob)} />}
          {hovered && <span className="cursive-tabs__hover" aria-hidden="true" data-on={(over !== null && over !== index) || undefined} style={edges(hovered)} />}
          {items.map((item, at) => {
            const on = item.id === chosen
            return (
              <button
                key={item.id}
                type="button"
                id={`${id}-tab-${item.id}`}
                className="cursive-tabs__tab"
                role={paged ? 'tab' : 'radio'}
                aria-selected={paged ? on : undefined}
                aria-checked={paged ? undefined : on}
                aria-controls={paged && on ? `${id}-panel` : undefined}
                tabIndex={on || (index < 0 && at === step(-1, 1)) ? 0 : -1}
                data-on={(dragged === null ? on : nearest(dragged) === at) || undefined}
                disabled={item.disabled}
                onClick={() => { if (!swallow.current) choose(at) }}
                onPointerEnter={(event) => {
                  if (event.pointerType === 'touch' || item.disabled) return
                  setOver(at)
                  setLastOver(at)
                }}
                onKeyDown={(event) => {
                  const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? step(at, 1)
                    : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? step(at, -1)
                      : event.key === 'Home' ? step(-1, 1) : event.key === 'End' ? step(items.length, -1) : null
                  if (next === null) return
                  event.preventDefault()
                  choose(next)
                  ;(track.current?.querySelectorAll<HTMLElement>('.cursive-tabs__tab')[next])?.focus()
                }}
              >
                {item.icon}
                {item.label}
                {item.badge !== undefined && <span className="cursive-tabs__badge">{item.badge}</span>}
              </button>
            )
          })}
        </div>
      </div>
      {paged && shown && (
        <div key={shown.id} id={`${id}-panel`} className="cursive-tabs__panel" role="tabpanel" tabIndex={0}
          aria-labelledby={`${id}-tab-${shown.id}`} data-way={way.current.back ? 'back' : undefined}>
          {shown.content}
        </div>
      )}
    </div>
  )
}
