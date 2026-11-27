import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'

/** A point of ink: where it is, and how thick the line is there. */
export type InkPoint = [x: number, y: number, radius: number]

export interface Signature {
  strokes: InkPoint[][]
  /** The size of the surface it was drawn on. */
  width: number
  height: number
}

export interface SignaturePadHandle {
  clear: () => void
  undo: () => void
  /** Draws the signature again, stroke by stroke. */
  replay: () => void
  isEmpty: () => boolean
  /** The signature as it can be saved and given back as `defaultValue`. */
  value: () => Signature | null
  /** An SVG cropped to the ink, or an empty string. */
  toSVG: (options?: { color?: string; padding?: number }) => string
  /** A PNG data URL cropped to the ink, or an empty string. */
  toDataURL: (options?: { color?: string; background?: string; scale?: number; padding?: number }) => Promise<string>
}

export interface SignaturePadProps {
  /** Height in pixels. The width fills the space. */
  height?: number
  /** Thickness of the pen. */
  penSize?: number
  /** Colour of the ink on screen. Exports are dark unless told otherwise. */
  color?: string
  /** The words shown while the pad is empty. */
  placeholder?: string
  defaultValue?: Signature | null
  onChange?: (signature: Signature | null) => void
  /** Puts the SVG in a hidden input of this name, for forms. */
  name?: string
  disabled?: boolean
  /** The undo, replay and clear buttons. */
  controls?: boolean
  'aria-label'?: string
  className?: string
  style?: CSSProperties
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect
const n = (value: number) => Math.round(value * 10) / 10

/** Turns the points the pointer gave into a smooth, closely spaced line. */
function smooth(points: InkPoint[]) {
  if (points.length < 3) return points
  const middle = (a: InkPoint, b: InkPoint): InkPoint => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  const out: InkPoint[] = [points[0]]
  let from = points[0]
  for (let i = 1; i < points.length; i += 1) {
    // A curve towards each point that stops half way to the next one.
    const bend = points[i]
    const to = i === points.length - 1 ? bend : middle(bend, points[i + 1])
    const steps = Math.max(1, Math.ceil((Math.hypot(bend[0] - from[0], bend[1] - from[1]) + Math.hypot(to[0] - bend[0], to[1] - bend[1])) / 2.5))
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps
      const u = 1 - t
      out.push([0, 1, 2].map((k) => u * u * from[k] + 2 * u * t * bend[k] + t * t * to[k]) as unknown as InkPoint)
    }
    from = to
  }
  return out
}

/** One filled shape: a dot at every point, joined by tapered pieces. */
function ink(dense: InkPoint[]) {
  let path = ''
  dense.forEach(([x, y, r], i) => {
    path += `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 1 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 1 ${n(-r * 2)} 0Z`
    if (!i) return
    const [px, py, pr] = dense[i - 1]
    const far = Math.hypot(x - px, y - py)
    if (!far) return
    const nx = -(y - py) / far
    const ny = (x - px) / far
    // Wound the same way as the dots, so overlaps stay solid.
    path += `M${n(px - nx * pr)} ${n(py - ny * pr)}L${n(x - nx * r)} ${n(y - ny * r)}L${n(x + nx * r)} ${n(y + ny * r)}L${n(px + nx * pr)} ${n(py + ny * pr)}Z`
  })
  return path
}

function svgOf(signature: Signature, color = '#111111', padding = 12) {
  const all = signature.strokes.flat()
  if (!all.length) return null
  const left = Math.min(...all.map((p) => p[0] - p[2])) - padding
  const top = Math.min(...all.map((p) => p[1] - p[2])) - padding
  const width = Math.max(...all.map((p) => p[0] + p[2])) + padding - left
  const height = Math.max(...all.map((p) => p[1] + p[2])) + padding - top
  const safe = color.replace(/[<>"&]/g, '')
  const paths = signature.strokes.map((stroke) => `<path d="${ink(smooth(stroke))}"/>`).join('')
  return {
    width, height,
    text: `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="${n(left)} ${n(top)} ${n(width)} ${n(height)}" fill="${safe}">${paths}</svg>`,
  }
}

// Placed first in the page, so your own classes override it.
const STYLES = `
.cursive-sign{--cursive-surface:#141414;--cursive-ink:#f2f2f2;--cursive-muted:#7d7d7d;--cursive-edge:#2a2a2a;--cursive-line:#4f9dff;position:relative;display:block;width:100%;overflow:hidden;border:1px solid var(--cursive-edge);border-radius:20px;background:var(--cursive-surface);color:var(--cursive-ink);font:inherit;transition:border-color .25s,box-shadow .3s}
.cursive-sign *{box-sizing:border-box}
.cursive-sign[data-drawing]{border-color:var(--cursive-line);box-shadow:0 0 34px -14px var(--cursive-line)}
.cursive-sign__paper{display:block;width:100%;touch-action:none;cursor:crosshair;user-select:none;-webkit-user-select:none}
.cursive-sign[data-disabled]{opacity:.55}
.cursive-sign[data-disabled] .cursive-sign__paper{cursor:default;touch-action:auto}
.cursive-sign__ink{fill:var(--cursive-ink)}
.cursive-sign__base{position:absolute;left:24px;right:24px;bottom:26%;display:flex;align-items:flex-end;gap:10px;pointer-events:none}
.cursive-sign__base b{color:var(--cursive-muted);font-size:15px;font-weight:400;line-height:.5}
.cursive-sign__base i{flex:1;border-top:1.5px dashed var(--cursive-edge)}
.cursive-sign__hint{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding-bottom:6%;color:var(--cursive-muted);font-size:13.5px;pointer-events:none;transition:opacity .25s,translate .3s}
.cursive-sign:not([data-empty]) .cursive-sign__hint{opacity:0;translate:0 6px}
.cursive-sign__hint svg{width:130px;height:46px;overflow:visible;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;opacity:.7}
.cursive-sign__hint path{stroke-dasharray:1;animation:cursive-sign-hint 3.6s ease-in-out infinite}
.cursive-sign__tools{position:absolute;top:10px;right:10px;display:flex;gap:4px;transition:opacity .25s,translate .3s}
.cursive-sign[data-empty] .cursive-sign__tools,.cursive-sign[data-drawing] .cursive-sign__tools{opacity:0;translate:0 -6px;pointer-events:none}
.cursive-sign .cursive-sign__tool{display:grid;place-items:center;width:34px;height:34px;margin:0;padding:0;border:0;border-radius:11px;background:rgba(127,127,127,.14);color:var(--cursive-muted);cursor:pointer;transition:background-color .2s,color .2s,scale .2s}
.cursive-sign .cursive-sign__tool:hover{background:rgba(127,127,127,.28);color:var(--cursive-ink)}
.cursive-sign .cursive-sign__tool:active{scale:.9}
.cursive-sign .cursive-sign__tool:focus-visible{outline:2px solid var(--cursive-line);outline-offset:1px}
.cursive-sign__tool svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.cursive-sign__pen{fill:var(--cursive-line);stroke:#fff;stroke-width:1.4;stroke-linejoin:round;pointer-events:none;opacity:0}
@keyframes cursive-sign-hint{0%{stroke-dashoffset:1;opacity:0}8%{opacity:1}55%,80%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:0;opacity:0}}
@media (prefers-reduced-motion:reduce){.cursive-sign *{animation:none!important;transition:none!important}.cursive-sign__hint path{stroke-dasharray:none}}
`

function addStyles() {
  if (document.querySelector('style[data-cursive="sign"]')) return
  const style = document.createElement('style')
  style.dataset.cursive = 'sign'
  style.textContent = STYLES
  document.head.prepend(style)
}

/**
 * A pad to sign on. The ink thins when the pen is quick and swells when it is
 * slow, or follows the pressure of a real pen. Undo a stroke, watch the whole
 * signature draw itself again, and take it away as SVG or PNG.
 */
export const SignaturePad = forwardRef<SignaturePadHandle, SignaturePadProps>(function SignaturePad(
  {
    height = 200, penSize = 3.2, color, placeholder = 'Sign here', defaultValue, onChange, name, disabled = false, controls = true,
    className, style, ...rest
  },
  ref,
) {
  const [strokes, setStrokes] = useState<InkPoint[][]>(() => defaultValue?.strokes || [])
  const [drawn, setDrawn] = useState(() => (defaultValue ? { width: defaultValue.width, height: defaultValue.height } : null))
  const [width, setWidth] = useState(320)
  const [drawing, setDrawing] = useState(false)
  const paper = useRef<SVGSVGElement>(null)
  const current = useRef<SVGPathElement>(null)
  const pen = useRef<SVGPathElement>(null)
  const done = useRef<(SVGPathElement | null)[]>([])
  const live = useRef<{ id: number; points: InkPoint[]; time: number } | null>(null)
  const playing = useRef(0)
  // The newest strokes, readable at once by the handle and the event handlers.
  const kept = useRef(strokes)
  const size = drawn && strokes.length ? drawn : { width, height }

  useBeforePaint(addStyles, [])

  useBeforePaint(() => {
    const node = paper.current
    if (!node) return undefined
    const measure = () => { if (node.clientWidth) setWidth(node.clientWidth) }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const watch = new ResizeObserver(measure)
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  const stop = () => {
    if (!playing.current) return
    cancelAnimationFrame(playing.current)
    playing.current = 0
    if (pen.current) pen.current.style.opacity = '0'
    kept.current.forEach((stroke, i) => done.current[i]?.setAttribute('d', ink(smooth(stroke))))
    setDrawing(false)
  }
  useEffect(() => () => cancelAnimationFrame(playing.current), [])

  const commit = (next: InkPoint[][], surface = size) => {
    kept.current = next
    setStrokes(next)
    setDrawn(next.length ? surface : null)
    onChange?.(next.length ? { strokes: next, ...surface } : null)
  }

  const value = (): Signature | null => (kept.current.length ? { strokes: kept.current, ...size } : null)

  const clear = () => { stop(); if (kept.current.length) commit([]) }
  const undo = () => { stop(); if (kept.current.length) commit(kept.current.slice(0, -1)) }

  const replay = () => {
    stop()
    const lines = kept.current.map(smooth)
    if (!lines.length || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return
    // Distance along the ink; lifting the pen costs a short glide.
    const LIFT = 60
    let total = 0
    const marks = lines.map((line, i) => {
      if (i) total += LIFT
      return line.map((point, j) => {
        if (j) total += Math.hypot(point[0] - line[j - 1][0], point[1] - line[j - 1][1])
        return total
      })
    })
    const lasts = Math.max(900, Math.min(4200, total * 3))
    let start = 0
    done.current.forEach((path) => path?.setAttribute('d', ''))
    setDrawing(true)
    const frame = (time: number) => {
      start = start || time
      const t = Math.min(1, Math.max(0, (time - start) / lasts))
      const reach = t * total
      let tip: [number, number] = [lines[0][0][0], lines[0][0][1]]
      lines.forEach((line, i) => {
        let count = 0
        while (count < line.length && marks[i][count] <= reach) count += 1
        done.current[i]?.setAttribute('d', ink(line.slice(0, count)))
        if (count) tip = [line[count - 1][0], line[count - 1][1]]
        // Between strokes the pen travels to where the next one starts.
        const end = marks[i][line.length - 1]
        const next = lines[i + 1]
        if (next && reach > end && reach < marks[i + 1][0]) {
          const part = (reach - end) / (marks[i + 1][0] - end)
          const from = line[line.length - 1]
          tip = [from[0] + (next[0][0] - from[0]) * part, from[1] + (next[0][1] - from[1]) * part]
        }
      })
      if (pen.current) {
        pen.current.style.opacity = '1'
        pen.current.setAttribute('transform', `translate(${tip[0]} ${tip[1]})`)
      }
      if (t < 1) playing.current = requestAnimationFrame(frame)
      else stop()
    }
    playing.current = requestAnimationFrame(frame)
  }

  useImperativeHandle(ref, () => ({
    clear,
    undo,
    replay,
    isEmpty: () => !kept.current.length,
    value,
    toSVG: (options) => {
      const signature = value()
      return (signature && svgOf(signature, options?.color, options?.padding)?.text) || ''
    },
    toDataURL: ({ color: pigment, background, scale = 2, padding } = {}) => {
      const signature = value()
      const picture = signature && svgOf(signature, pigment, padding)
      if (!picture) return Promise.resolve('')
      return new Promise<string>((resolve, reject) => {
        const image = new Image()
        image.onload = () => {
          const canvas = document.createElement('canvas')
          canvas.width = Math.ceil(picture.width * scale)
          canvas.height = Math.ceil(picture.height * scale)
          const context = canvas.getContext('2d')
          if (!context) return reject(new Error('A canvas is not available.'))
          if (background) {
            context.fillStyle = background
            context.fillRect(0, 0, canvas.width, canvas.height)
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height)
          resolve(canvas.toDataURL('image/png'))
        }
        image.onerror = () => reject(new Error('The signature could not be turned into a picture.'))
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(picture.text)}`
      })
    },
  }))

  // Where the pointer is, in the drawing's own units.
  const spot = (x: number, y: number) => {
    const node = paper.current
    const matrix = node?.getScreenCTM()
    if (!node || !matrix) return null
    const point = node.createSVGPoint()
    point.x = x
    point.y = y
    return point.matrixTransform(matrix.inverse())
  }

  const down = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (disabled || event.button !== 0 || live.current) return
    stop()
    const at = spot(event.clientX, event.clientY)
    if (!at) return
    event.preventDefault()
    // A pointer that is already gone cannot be held; drawing still works.
    try { event.currentTarget.setPointerCapture?.(event.pointerId) } catch { /* nothing to hold */ }
    const radius = (penSize / 2) * (event.pointerType === 'pen' && event.pressure ? 0.4 + event.pressure * 1.4 : 1.1)
    live.current = { id: event.pointerId, points: [[n(at.x), n(at.y), n(radius)]], time: event.timeStamp }
    current.current?.setAttribute('d', ink(live.current.points))
    setDrawing(true)
  }

  const move = (event: ReactPointerEvent<SVGSVGElement>) => {
    const stroke = live.current
    if (!stroke || event.pointerId !== stroke.id) return
    // Every position since the last frame, for a truer line.
    const native = event.nativeEvent
    const seen = native.getCoalescedEvents?.()
    for (const each of seen?.length ? seen : [native]) {
      const at = spot(each.clientX, each.clientY)
      if (!at) continue
      const [x, y, r] = stroke.points[stroke.points.length - 1]
      const far = Math.hypot(at.x - x, at.y - y)
      if (far < 1.5) continue
      const speed = far / Math.max(1, each.timeStamp - stroke.time)
      const weight = each.pointerType === 'pen' && each.pressure ? 0.4 + each.pressure * 1.4 : Math.max(0.5, Math.min(1.5, 1.5 - speed * 0.5))
      // The thickness eases towards its new value, so the line never jumps.
      stroke.points.push([n(at.x), n(at.y), n(r * 0.7 + (penSize / 2) * weight * 0.3)])
      stroke.time = each.timeStamp
    }
    current.current?.setAttribute('d', ink(smooth(stroke.points)))
  }

  const up = (event: ReactPointerEvent<SVGSVGElement>) => {
    const stroke = live.current
    if (!stroke || event.pointerId !== stroke.id) return
    live.current = null
    current.current?.setAttribute('d', '')
    setDrawing(false)
    commit([...kept.current, stroke.points])
  }

  const empty = !strokes.length && !drawing

  return (
    <div
      className={className ? `cursive-sign ${className}` : 'cursive-sign'}
      style={{ ...(color ? { '--cursive-ink': color } : null), ...style } as CSSProperties}
      data-empty={empty || undefined}
      data-drawing={drawing || undefined}
      data-disabled={disabled || undefined}
    >
      <span className="cursive-sign__base" aria-hidden="true"><b>×</b><i /></span>
      <div className="cursive-sign__hint" aria-hidden="true">
        <svg viewBox="0 0 130 46"><path pathLength="1" d="M6 32C18 4 34 4 28 24S16 46 36 30s18-18 20-8-8 18 4 14 14-20 20-16-4 20 8 16 12-14 18-12-2 12 8 10 8-6 12-9" /></svg>
        {placeholder}
      </div>
      <svg
        ref={paper}
        className="cursive-sign__paper"
        style={{ height, position: 'relative' }}
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="img"
        aria-label={rest['aria-label'] || (empty ? 'Signature pad, empty' : 'Signature pad, signed')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
      >
        {strokes.map((stroke, i) => <path key={i} ref={(node) => { done.current[i] = node }} className="cursive-sign__ink" d={ink(smooth(stroke))} />)}
        <path ref={current} className="cursive-sign__ink" />
        <path ref={pen} className="cursive-sign__pen" d="M0 0l5.5 18 3.6-7 7.9-1.6z" />
      </svg>
      {controls && !disabled && <div className="cursive-sign__tools" ref={(node) => { node?.toggleAttribute('inert', empty) }}>
        <button type="button" className="cursive-sign__tool" aria-label="Undo last stroke" title="Undo" onClick={undo}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7L4.5 11.5 9 16M5 11.500h9a5.500 5.500 0 0 1 0 11h-2" transform="translate(0 -2)" /></svg>
        </button>
        <button type="button" className="cursive-sign__tool" aria-label="Replay signature" title="Replay" onClick={replay}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.500v13l10.500-6.500z" /></svg>
        </button>
        <button type="button" className="cursive-sign__tool" aria-label="Clear signature" title="Clear" onClick={clear}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500M10 10.500v5.500M14 10.500v5.500" /></svg>
        </button>
      </div>}
      {name && <input type="hidden" name={name} value={strokes.length ? svgOf({ strokes, ...size })?.text || '' : ''} />}
    </div>
  )
})
