import { forwardRef, useCallback } from 'react'
import { Backdrop, type BackdropProps, type Painter } from './backdrop'

export interface CursorSwarmProps extends BackdropProps {
  /** How many cursors are at work. */
  count?: number
  /** Their colours, used in turn. */
  colors?: string[]
  /** The name beside each cursor. An empty list hides the names. */
  names?: string[]
  /** How fast they work. 1 is normal. */
  speed?: number
  /** How strongly what they build shows, from 0 to 1. */
  opacity?: number
  /** Keep the middle free, so that your words stay easy to read. */
  clearCenter?: boolean
  /**
   * Something particular to build. Given the picture's size, list its pieces in
   * the order to make them, containers before what goes inside. The cursors
   * build it, admire it, clear it and start again. Define it outside your
   * component, or memoise it.
   */
  blueprint?: (size: { width: number; height: number }) => BlueprintPiece[]
}

export type PieceKind = 'card' | 'button' | 'profile' | 'toggle' | 'chart' | 'field' | 'panel' | 'lines' | 'image'

export interface BlueprintPiece {
  kind: PieceKind
  /** Where it goes, in pixels from the top left. */
  x: number
  y: number
  w: number
  h: number
  /** Otherwise it takes the colour of the cursor that builds it. */
  color?: string
}

const COLORS = ['#4f9dff', '#d77bf2', '#ffbe1a', '#34c759', '#ff7a59', '#2dd4bf']
const NAMES = ['Mia', 'Omar', 'Lina', 'Sam', 'Noor', 'Alex']
const BUILD = 0.55 // seconds for a drawn box to become a finished piece
const LIFE = 3.4 // seconds a finished piece stays
const SHY = 100 // pixels: how close the mouse may come before they step aside
const HOLD = 6 // seconds a finished blueprint stays
const CLEAR = 1.2 // seconds it takes to fade away

type Point = { x: number; y: number }
type Loose = 'card' | 'button' | 'profile' | 'toggle' | 'chart' | 'field' // what they make when left to themselves
type Box = { x: number; y: number; w: number; h: number }
type Piece = { box: Box; kind: PieceKind; color: string; age: number; seed: number }
type Worker = {
  color: string
  slot: number // which blueprint piece it is making, or -1
  at: Point
  from: Point
  bow: Point // pulls the path into a curve
  piece: Piece
  phase: 'travel' | 'press' | 'draw'
  t: number
  length: number
  nudge: Point
  lean: number
}

// Width and height of each kind, before scaling to the picture.
const SIZES: Record<Loose, [number, number]> = { card: [150, 120], button: [116, 38], profile: [150, 48], toggle: [58, 30], chart: [140, 92], field: [168, 40] }
const KINDS = Object.keys(SIZES) as Loose[]

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))
const between = (a: number, b: number) => a + Math.random() * (b - a)
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const back = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2 // lands a touch past, then settles
const touches = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

function rounded(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  context.beginPath()
  context.moveTo(x + radius, y)
  context.arcTo(x + w, y, x + w, y + h, radius)
  context.arcTo(x + w, y + h, x, y + h, radius)
  context.arcTo(x, y + h, x, y, radius)
  context.arcTo(x, y, x + w, y, radius)
  context.closePath()
}

/** A small piece of an interface, `made` going from 0 to 1 as it comes together. */
function paintPiece(context: CanvasRenderingContext2D, piece: Piece, made: number, strength: number, time: number) {
  const { box, kind, color, seed } = piece
  const { x, y, w, h } = box
  const part = (from: number) => clamp((made - from) / (1 - from), 0, 1)
  const block = (bx: number, by: number, bw: number, bh: number, r: number, fill: string, alpha: number) => {
    if (bw <= 0 || bh <= 0 || alpha <= 0) return
    context.globalAlpha = strength * alpha
    context.fillStyle = fill
    rounded(context, bx, by, bw, bh, r)
    context.fill()
  }
  const round = kind === 'button' || kind === 'toggle' ? h / 2 : Math.min(12, h / 3)
  // Lines of writing stand on their own, with no box around them.
  if (kind === 'lines') {
    const rows = Math.max(1, Math.floor((h + 8) / 17))
    for (let i = 0; i < rows; i += 1) {
      const length = i === 0 ? 0.62 : 0.55 + 0.45 * Math.abs(Math.sin(seed * 7 + i * 2.3))
      block(x, y + i * 17, w * length * part(i * (0.6 / rows)), i === 0 ? 9 : 7, 4, '#fff', i === 0 ? 0.7 : 0.3)
    }
    context.globalAlpha = 1
    return
  }
  // A container is quieter than the things inside it.
  if (kind === 'panel') {
    block(x, y, w, h, round, color, 0.045 * made)
    context.globalAlpha = strength * 0.38 * made
    context.strokeStyle = color
    context.lineWidth = 1.2
    rounded(context, x, y, w, h, round)
    context.stroke()
    context.globalAlpha = 1
    return
  }

  // Its surface and edge.
  block(x, y, w, h, round, color, 0.1 * made)
  context.globalAlpha = strength * 0.7 * made
  context.strokeStyle = color
  context.lineWidth = 1.2
  rounded(context, x, y, w, h, round)
  context.stroke()

  const pad = Math.max(6, h * 0.1)
  if (kind === 'image') {
    // A sun rises over two hills.
    context.save()
    rounded(context, x, y, w, h, round)
    context.clip()
    context.globalAlpha = strength * 0.9 * part(0.2)
    context.fillStyle = '#fff'
    context.beginPath()
    context.arc(x + w * 0.74, y + h * (0.62 - 0.32 * part(0.2)), Math.min(w, h) * 0.1, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = color
    for (const [peak, tall, wide, alpha] of [[0.3, 0.58, 0.46, 0.75], [0.68, 0.4, 0.4, 0.45]]) {
      context.globalAlpha = strength * alpha * part(0.35)
      context.beginPath()
      context.moveTo(x + w * (peak - wide), y + h)
      context.lineTo(x + w * peak, y + h - h * tall * back(part(0.35)))
      context.lineTo(x + w * (peak + wide), y + h)
      context.closePath()
      context.fill()
    }
    context.restore()
  } else if (kind === 'card') {
    const art = h * 0.52
    const shade = context.createLinearGradient(x, y, x + w, y + art)
    shade.addColorStop(0, color)
    shade.addColorStop(1, 'transparent')
    context.globalAlpha = strength * 0.65 * part(0.1)
    context.fillStyle = shade
    rounded(context, x + pad, y + pad, (w - pad * 2) * back(part(0.1)), art, 8)
    context.fill()
    block(x + pad, y + art + pad * 2, (w - pad * 2) * 0.72 * part(0.4), h * 0.07, 4, '#fff', 0.75)
    block(x + pad, y + art + pad * 2 + h * 0.13, (w - pad * 2) * 0.5 * part(0.6), h * 0.055, 4, '#fff', 0.35)
  } else if (kind === 'button') {
    block(x, y, w * back(part(0)), h, h / 2, color, 0.85 * made)
    block(x + w * 0.28, y + h * 0.43, w * 0.44 * part(0.55), h * 0.14, 4, '#fff', 0.95)
  } else if (kind === 'profile') {
    const radius = (h - pad * 2) / 2
    context.globalAlpha = strength * 0.9 * part(0.1)
    context.fillStyle = color
    context.beginPath()
    context.arc(x + pad + radius, y + h / 2, radius * Math.max(0, back(part(0.1))), 0, Math.PI * 2)
    context.fill()
    const left = x + pad * 2 + radius * 2
    block(left, y + h * 0.3, (x + w - pad - left) * 0.8 * part(0.35), h * 0.13, 4, '#fff', 0.75)
    block(left, y + h * 0.56, (x + w - pad - left) * 0.55 * part(0.55), h * 0.11, 4, '#fff', 0.35)
  } else if (kind === 'toggle') {
    block(x, y, w, h, h / 2, color, 0.75 * part(0.45))
    const knob = h / 2 - 4
    // It switches itself on.
    context.globalAlpha = strength * made
    context.fillStyle = '#fff'
    context.beginPath()
    context.arc(x + 4 + knob + (w - 8 - knob * 2) * back(part(0.45)), y + h / 2, knob, 0, Math.PI * 2)
    context.fill()
  } else if (kind === 'chart') {
    const bars = 6
    const each = (w - pad * 2) / bars
    for (let i = 0; i < bars; i += 1) {
      const full = (h - pad * 2) * (0.3 + 0.7 * Math.abs(Math.sin(seed * 9 + i * 1.7)))
      const breathing = 1 + Math.sin(time * 2 + i + seed * 6) * 0.05
      const tall = full * Math.max(0, back(part(i * 0.08))) * breathing
      block(x + pad + i * each + each * 0.18, y + h - pad - tall, each * 0.64, tall, 4, color, 0.8)
    }
  } else {
    block(x + pad * 1.5, y + h * 0.42, (w - pad * 3) * 0.55 * part(0.2), h * 0.16, 4, '#fff', 0.45)
    // A blinking caret after the words.
    if (made >= 1 && Math.floor(time * 2.2) % 2 === 0) block(x + pad * 1.5 + (w - pad * 3) * 0.55 + 4, y + h * 0.26, 2, h * 0.48, 1, color, 1)
  }
  context.globalAlpha = 1
}

/**
 * A team of cursors building an interface behind your content. Each glides to a
 * spot, drags out a box, and it becomes a card, a button, a chart or a switch
 * before fading away. They step aside for your mouse, and a click asks the
 * nearest one to build right there. Give them a `blueprint` and they build that
 * instead, piece by piece.
 */
export const CursorSwarm = forwardRef<HTMLDivElement, CursorSwarmProps>(function CursorSwarm(
  { count = 5, colors = COLORS, names = NAMES, speed = 1, opacity = 0.8, clearCenter = true, blueprint, ...rest },
  ref,
) {
  // Compared by value, so a new array with the same words changes nothing.
  const palette = colors.join('|')
  const people = names.join('|')

  const painter: Painter = useCallback(() => {
    const shades = palette.split('|')
    const labels = people ? people.split('|') : []
    const workers: Worker[] = []
    let pieces: Piece[] = []
    let ripples: (Point & { age: number; color: string })[] = []
    let turn = 0
    // The blueprint being worked on, and how far along it is.
    let sheet: BlueprintPiece[] = []
    let made: (Piece | null)[] = []
    let sheetSize = ''
    let next = 0
    let held = 0

    return ({ context, width, height, time, passed, pointer, clicks, still }) => {
      const narrow = width < 520
      const scale = clamp(Math.min(width / 620, height / 400), narrow ? 0.5 : 0.62, 1.1)
      const step = still ? 0 : passed * speed
      // On a narrow picture the words span it, so the work goes above and below.
      const middle: Box = narrow
        ? { x: 0, y: height * 0.35, w: width, h: height * 0.3 }
        : { x: width * 0.24, y: height * 0.34, w: width * 0.52, h: height * 0.32 }

      // The next piece of work: clear of the middle and of other work if it can be.
      const plan = (color: string, here?: Point): Piece => {
        const kind = KINDS[(turn += 1 + Math.floor(Math.random() * 2)) % KINDS.length]
        const w = SIZES[kind][0] * scale
        const h = SIZES[kind][1] * scale
        const busy = [...pieces.map((piece) => piece.box), ...workers.map((worker) => worker.piece.box)]
        let box: Box = { x: 0, y: 0, w, h }
        for (let attempt = 0; attempt < 60; attempt += 1) {
          box = { x: between(10, Math.max(11, width - w - 16)), y: between(10, Math.max(11, height - h - 30)), w, h }
          const free = !busy.some((other) => touches(box, other, attempt < 40 ? 14 : -4))
          // Staying off the words matters more than staying off other work.
          const covered = clearCenter && touches(box, middle, 0)
          if (free && !covered) break
          if (attempt === 59 && covered) box = { ...box, y: Math.random() > 0.5 ? 6 : Math.max(6, height - h - 24) }
        }
        if (here) box = { x: clamp(here.x - w / 2, 4, Math.max(5, width - w - 4)), y: clamp(here.y - h / 2, 4, Math.max(5, height - h - 4)), w, h }
        return { box, kind, color, age: 0, seed: Math.random() }
      }
      const send = (worker: Worker, here?: Point) => {
        worker.slot = -1
        worker.piece = plan(worker.color, here)
        worker.from = worker.at
        worker.bow = { x: between(-90, 90), y: between(-70, 70) }
        worker.phase = 'travel'
        worker.t = 0
        worker.length = here ? 0.42 : between(0.75, 1.35)
      }
      // The next piece on the blueprint, or a look over what is already there.
      const assign = (worker: Worker) => {
        worker.slot = next < sheet.length ? next++ : -1
        const spec = worker.slot >= 0 ? sheet[worker.slot] : sheet[Math.floor(Math.random() * sheet.length)]
        const box = spec ? { x: spec.x, y: spec.y, w: spec.w, h: spec.h } : { x: width / 2, y: height / 2, w: 0, h: 0 }
        // Looking over: it goes to a spot on a finished piece and taps it.
        if (worker.slot < 0) Object.assign(box, { x: box.x + box.w * between(0.2, 0.9), y: box.y + box.h * between(0.3, 0.9), w: 0, h: 0 })
        worker.piece = { box, kind: spec?.kind || 'card', color: spec?.color || worker.color, age: 0, seed: ((worker.slot + 1) * 0.37) % 1 }
        worker.from = worker.at
        worker.bow = { x: between(-40, 40), y: between(-30, 30) }
        worker.phase = 'travel'
        worker.t = 0
        worker.length = worker.slot >= 0 ? between(0.45, 0.75) : between(1, 1.8)
      }
      const restart = () => {
        made = sheet.map(() => null)
        next = 0
        held = 0
        workers.forEach(assign)
      }
      const go = (worker: Worker) => (blueprint ? assign(worker) : send(worker))

      while (workers.length < count) {
        const color = shades[workers.length % shades.length]
        const at = { x: between(0, width), y: between(0, height) }
        const worker: Worker = { color, slot: -1, at, from: at, bow: { x: 0, y: 0 }, piece: { box: { x: 0, y: 0, w: 0, h: 0 }, kind: 'card', color, age: 0, seed: 0 }, phase: 'travel', t: 0, length: 1, nudge: { x: 0, y: 0 }, lean: 0 }
        if (!blueprint) {
          send(worker)
          // They start at different moments, so they never move as one.
          worker.t = -workers.length * 0.35
        }
        workers.push(worker)
      }

      // A new size means a new layout, built from the beginning.
      if (blueprint && sheetSize !== `${width}x${height}`) {
        sheetSize = `${width}x${height}`
        sheet = blueprint({ width, height })
        restart()
        workers.forEach((worker, index) => { worker.t = -index * 0.3 })
      }
      let showing = 1
      if (blueprint && sheet.length) {
        if (made.every(Boolean)) {
          held += step
          showing = clamp(1 - (held - HOLD) / CLEAR, 0, 1)
          if (showing <= 0) {
            restart()
            showing = 1
          }
        }
        // Painted in blueprint order, so containers stay underneath.
        made.forEach((piece, index) => {
          if (still) {
            const spec = sheet[index]
            paintPiece(context, { box: spec, kind: spec.kind, color: spec.color || shades[index % shades.length], age: BUILD, seed: ((index + 1) * 0.37) % 1 }, 1, opacity, 0)
          } else if (piece) {
            piece.age += step
            paintPiece(context, piece, clamp(piece.age / BUILD, 0, 1), opacity * showing, time)
          }
        })
      }

      if (!still) {
        for (const click of clicks) {
          const distance = (worker: Worker) => Math.hypot(worker.at.x - click.x, worker.at.y - click.y)
          const nearest = [...workers].sort((a, b) => distance(a) - distance(b))[0]
          // With a blueprint they keep to the plan; the click only ripples.
          if (nearest && !blueprint) send(nearest, click)
          ripples.push({ ...click, age: 0, color: nearest?.color || shades[0] })
        }
      }

      // Finished pieces rise a little and fade.
      pieces = pieces.filter((piece) => piece.age < LIFE)
      for (const piece of pieces) {
        piece.age += step
        const leaving = clamp((piece.age - (LIFE - 0.9)) / 0.9, 0, 1)
        context.save()
        context.translate(0, -piece.age * 3 - leaving * 8)
        paintPiece(context, piece, clamp(piece.age / BUILD, 0, 1), opacity * (1 - leaving), time)
        context.restore()
      }

      ripples = ripples.filter((ripple) => ripple.age < 0.6)
      for (const ripple of ripples) {
        ripple.age += step
        context.beginPath()
        context.arc(ripple.x, ripple.y, 4 + ripple.age * 70, 0, Math.PI * 2)
        context.strokeStyle = ripple.color
        context.globalAlpha = Math.max(0, 1 - ripple.age / 0.6)
        context.lineWidth = 2
        context.stroke()
        context.globalAlpha = 1
      }

      workers.forEach((worker, index) => {
        const { box } = worker.piece
        const { color } = worker
        let pressed = 0

        if (still) {
          const spec = blueprint ? sheet[(index * 3 + 1) % Math.max(1, sheet.length)] : undefined
          worker.at = spec ? { x: spec.x + spec.w, y: spec.y + spec.h } : { x: box.x + box.w, y: box.y + box.h }
          if (!blueprint) paintPiece(context, worker.piece, 1, opacity, 0)
        } else {
          worker.t += step
          const done = clamp(worker.t / worker.length, 0, 1)
          const before = worker.at.x
          if (worker.phase === 'travel') {
            const p = ease(done)
            const curve = Math.sin(p * Math.PI)
            worker.at = {
              x: worker.from.x + (box.x - worker.from.x) * p + worker.bow.x * curve,
              y: worker.from.y + (box.y - worker.from.y) * p + worker.bow.y * curve,
            }
            if (done >= 1) {
              ripples.push({ x: box.x, y: box.y, age: 0.32, color })
              Object.assign(worker, { phase: 'press', t: 0, length: 0.16 })
            }
          } else if (worker.phase === 'press') {
            pressed = Math.sin(done * Math.PI)
            if (done >= 1) {
              if (blueprint && worker.slot < 0) assign(worker)
              else Object.assign(worker, { phase: 'draw', t: 0, length: blueprint ? between(0.45, 0.7) : between(0.6, 0.95) })
            }
          } else {
            const p = ease(done)
            const w = box.w * p
            const h = box.h * p
            worker.at = { x: box.x + w, y: box.y + h }
            pressed = 1 - done
            // The box being dragged: wash, dashes, corner handles and its size.
            context.globalAlpha = opacity * 0.1
            context.fillStyle = color
            context.fillRect(box.x, box.y, w, h)
            context.globalAlpha = opacity
            context.strokeStyle = color
            context.lineWidth = 1.3
            context.setLineDash([6, 4])
            context.lineDashOffset = -time * 24
            context.strokeRect(box.x, box.y, w, h)
            context.setLineDash([])
            context.fillStyle = '#fff'
            for (const [cx, cy] of [[box.x, box.y], [box.x + w, box.y], [box.x, box.y + h], [box.x + w, box.y + h]]) {
              context.fillRect(cx - 3, cy - 3, 6, 6)
              context.strokeRect(cx - 3, cy - 3, 6, 6)
            }
            const label = `${Math.round(w)} × ${Math.round(h)}`
            context.font = '600 10px ui-sans-serif, system-ui, sans-serif'
            const wide = context.measureText(label).width + 10
            context.fillStyle = color
            rounded(context, box.x + w / 2 - wide / 2, box.y - 20, wide, 15, 4)
            context.fill()
            context.fillStyle = '#0b0b0b'
            context.textBaseline = 'middle'
            context.fillText(label, box.x + w / 2 - wide / 2 + 5, box.y - 12)
            context.globalAlpha = 1
            if (done >= 1) {
              if (blueprint) made[worker.slot] = { ...worker.piece, age: 0 }
              else pieces.push({ ...worker.piece, age: 0 })
              go(worker)
            }
          }
          const sway = clamp((worker.at.x - before) / Math.max(passed, 0.001) / 1600, -0.35, 0.35)
          worker.lean += (sway - worker.lean) * Math.min(1, passed * 10)
        }

        // Step away from the mouse, and drift back once it has gone.
        let push = { x: 0, y: 0 }
        if (pointer && !still && worker.phase === 'travel') {
          const dx = worker.at.x - pointer.x
          const dy = worker.at.y - pointer.y
          const distance = Math.hypot(dx, dy) || 1
          if (distance < SHY) {
            const amount = (1 - distance / SHY) * 56
            push = { x: (dx / distance) * amount, y: (dy / distance) * amount }
          }
        }
        const blend = Math.min(1, passed * 8)
        worker.nudge = { x: worker.nudge.x + (push.x - worker.nudge.x) * blend, y: worker.nudge.y + (push.y - worker.nudge.y) * blend }

        const x = worker.at.x + worker.nudge.x
        const y = worker.at.y + worker.nudge.y
        context.save()
        context.translate(x, y)
        context.rotate(worker.lean)
        const size = 1.15 * (1 - pressed * 0.14)
        context.scale(size, size)
        context.beginPath()
        context.moveTo(0, 0)
        context.lineTo(5.5, 16)
        context.lineTo(8.5, 9)
        context.lineTo(16, 6.5)
        context.closePath()
        context.shadowColor = 'rgba(0,0,0,0.5)'
        context.shadowBlur = 8
        context.shadowOffsetY = 3
        context.fillStyle = color
        context.fill()
        context.shadowColor = 'transparent'
        context.lineJoin = 'round'
        context.lineWidth = 1.1
        context.strokeStyle = '#fff'
        context.stroke()
        context.restore()

        const name = labels.length ? labels[index % labels.length] : ''
        if (name) {
          context.font = '600 11px ui-sans-serif, system-ui, sans-serif'
          context.textBaseline = 'middle'
          const wide = context.measureText(name).width + 14
          context.fillStyle = color
          rounded(context, x + 13, y + 17, wide, 19, 9.5)
          context.fill()
          context.fillStyle = '#0b0b0b'
          context.fillText(name, x + 20, y + 27)
        }
      })
    }
  }, [count, palette, people, speed, opacity, clearCenter, blueprint])

  return <Backdrop ref={ref} painter={painter} {...rest} />
})
