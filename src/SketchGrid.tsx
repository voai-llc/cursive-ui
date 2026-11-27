import { forwardRef, useCallback } from 'react'
import { Backdrop, type BackdropProps, type Painter } from './backdrop'

export interface SketchGridProps extends BackdropProps {
  /** Size of one square, in pixels. */
  cell?: number
  /** Colour of the light, the lit squares and the pens. */
  color?: string
  /** Colour of the grid lines. */
  lineColor?: string
  /** How fast it draws and flickers. 1 is normal. */
  speed?: number
  /** How far the light around the mouse reaches, in pixels. 0 turns it off. */
  glow?: number
  /** How far the lines bend away from the mouse, in pixels. */
  warp?: number
  /** A cursor that wanders and lights the grid while your mouse is away. */
  guide?: boolean
}

type Point = { x: number; y: number }
type Comet = { upright: boolean; line: number; head: number; way: 1 | -1 }

const DRAW = 1.1 // seconds for one line
const SPREAD = 1.4 // the lines start over this many seconds
const FADE = 1.2 // seconds a lit square takes to go out
const WAVE_SPEED = 460 // pixels a second
const WAVE_LIFE = 1.3
const TAIL = 120 // length of the streaks that run along the lines

// The same "random" number for the same place every frame, so nothing shimmers.
const noise = (a: number, b: number) => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return value - Math.floor(value)
}
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

function arrow(context: CanvasRenderingContext2D, x: number, y: number, color: string, scale: number) {
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.beginPath()
  context.moveTo(0, 0)
  context.lineTo(5.5, 15)
  context.lineTo(8, 8.5)
  context.lineTo(15, 6.5)
  context.closePath()
  context.shadowColor = color
  context.shadowBlur = 14
  context.fillStyle = color
  context.fill()
  context.shadowBlur = 0
  context.lineJoin = 'round'
  context.lineWidth = 1
  context.strokeStyle = 'rgba(255,255,255,0.85)'
  context.stroke()
  context.restore()
}

/**
 * A grid that sketches itself with a slightly unsteady hand. Light follows the
 * mouse, the lines bend around it, squares glow along its path, streaks run
 * down the lines, and a click sends a wave across the page.
 */
export const SketchGrid = forwardRef<HTMLDivElement, SketchGridProps>(function SketchGrid(
  { cell = 44, color = '#4f9dff', lineColor = 'rgba(255,255,255,0.09)', speed = 1, glow = 220, warp = 9, guide = true, ...rest },
  ref,
) {
  const painter: Painter = useCallback(() => {
    const lit = new Map<string, number>() // "column,row" -> brightness 0 to 1
    let waves: (Point & { age: number })[] = []
    let comets: Comet[] = []
    let focus: Point | null = null // where the light is, easing after its target
    let trail: Point | null = null
    let nextComet = 0.4
    let nextSpark = 0
    const size = Math.max(14, cell)
    const reach = Math.max(1, glow)

    return ({ context, width, height, time, passed, pointer, clicks, still }) => {
      const now = still ? Infinity : time * speed
      const step = still ? 0 : passed * speed
      const sketched = now > SPREAD + DRAW * 0.5

      // The light follows the mouse, or the guide when there is none.
      const wander = guide && sketched && !still
        ? { x: width * (0.5 + 0.38 * Math.sin(now * 0.47)), y: height * (0.5 + 0.34 * Math.sin(now * 0.73 + 1.3)) }
        : null
      const target = still ? null : pointer || wander
      if (target) {
        const blend = Math.min(1, passed * (pointer ? 14 : 4))
        focus = focus ? { x: focus.x + (target.x - focus.x) * blend, y: focus.y + (target.y - focus.y) * blend } : { ...target }
      } else focus = null

      if (!still) {
        for (const click of clicks) waves.push({ ...click, age: 0 })
        waves = waves.filter((wave) => wave.age < WAVE_LIFE)
        for (const wave of waves) wave.age += step
      }

      // Where a point of the grid sits once the mouse and any waves have bent it.
      const bend = (x: number, y: number): Point => {
        let px = x
        let py = y
        if (focus && warp) {
          const dx = x - focus.x
          const dy = y - focus.y
          const distance = Math.hypot(dx, dy)
          if (distance < reach && distance > 0.5) {
            const push = warp * (1 - distance / reach) ** 2 * Math.min(1, distance / 40) * 1.6
            px += (dx / distance) * push
            py += (dy / distance) * push
          }
        }
        for (const wave of waves) {
          const dx = x - wave.x
          const dy = y - wave.y
          const distance = Math.hypot(dx, dy) || 1
          const near = 1 - Math.abs(distance - wave.age * WAVE_SPEED) / 46
          if (near > 0) {
            const push = Math.sin(near * Math.PI * 0.5) * 15 * (1 - wave.age / WAVE_LIFE)
            px += (dx / distance) * push
            py += (dy / distance) * push
          }
        }
        return { x: px, y: py }
      }

      // A point a given distance along one line, with the unsteadiness of a hand.
      const on = (upright: boolean, line: number, along: number): Point => {
        const across = line * size + (noise(line * 7 + (upright ? 1 : 2), Math.round(along / size)) - 0.5) * 1.6
        return upright ? bend(across, along) : bend(along, across)
      }

      // Squares light where the light passes, with no gaps however fast it goes.
      if (focus && !still) {
        const from = trail || focus
        const steps = Math.max(1, Math.ceil(Math.hypot(focus.x - from.x, focus.y - from.y) / (size / 2)))
        for (let i = 1; i <= steps; i += 1) {
          const key = `${Math.floor((from.x + ((focus.x - from.x) * i) / steps) / size)},${Math.floor((from.y + ((focus.y - from.y) * i) / steps) / size)}`
          lit.set(key, Math.max(lit.get(key) || 0, pointer ? 1 : 0.7))
        }
        trail = { ...focus }
      } else trail = null

      if (!still) {
        // A wave leaves some squares glowing behind it.
        for (const wave of waves) {
          const radius = wave.age * WAVE_SPEED
          for (let column = 0; column * size < width; column += 1) {
            for (let row = 0; row * size < height; row += 1) {
              const off = Math.abs(Math.hypot((column + 0.5) * size - wave.x, (row + 0.5) * size - wave.y) - radius)
              if (off < size / 2 && noise(column + wave.x, row + wave.y) > 0.55) lit.set(`${column},${row}`, 0.85 * (1 - wave.age / WAVE_LIFE))
            }
          }
        }
        nextSpark -= step
        if (nextSpark <= 0 && sketched) {
          nextSpark = 0.3 + Math.random() * 0.5
          lit.set(`${Math.floor((Math.random() * width) / size)},${Math.floor((Math.random() * height) / size)}`, 0.55)
        }
      } else {
        for (let i = 0; i < 6; i += 1) lit.set(`${Math.floor((noise(i, 3) * width) / size)},${Math.floor((noise(i, 9) * height) / size)}`, 0.5)
      }

      // Lit squares sit under the lines.
      context.fillStyle = color
      context.strokeStyle = color
      context.lineWidth = 1
      for (const [key, light] of lit) {
        const next = light - step / FADE
        if (next <= 0) { lit.delete(key); continue }
        lit.set(key, next)
        const [column, row] = key.split(',').map(Number)
        const middle = bend((column + 0.5) * size, (row + 0.5) * size)
        const side = (size - 5) * (0.8 + 0.2 * next)
        context.beginPath()
        context.rect(middle.x - side / 2, middle.y - side / 2, side, side)
        context.globalAlpha = next * 0.22
        context.fill()
        context.globalAlpha = next * 0.55
        context.stroke()
      }
      context.globalAlpha = 1

      // The lines, built once and painted twice: plainly, then where light falls.
      const grid = new Path2D()
      const pens: Point[] = []
      const lines = (count: number, length: number, upright: boolean) => {
        for (let line = 1; line <= count; line += 1) {
          const seed = upright ? 1 : 2
          const progress = ease(Math.min(1, Math.max(0, (now - noise(line, seed) * SPREAD) / DRAW)))
          if (!progress) continue
          const backwards = noise(seed, line) > 0.5
          const drawn = length * progress
          let end = { x: 0, y: 0 }
          for (let travelled = 0; ; travelled += size / 3) {
            const at = Math.min(travelled, drawn)
            end = on(upright, line, backwards ? length - at : at)
            if (travelled === 0) grid.moveTo(end.x, end.y)
            else grid.lineTo(end.x, end.y)
            if (travelled >= drawn) break
          }
          if (progress < 1 && line % 3 === (upright ? 1 : 2)) pens.push(end)
        }
      }
      const columns = Math.ceil(width / size) - 1
      const rows = Math.ceil(height / size) - 1
      lines(columns, height, true)
      lines(rows, width, false)

      context.lineCap = 'round'
      context.strokeStyle = lineColor
      context.stroke(grid)
      if (focus && glow) {
        const light = context.createRadialGradient(focus.x, focus.y, 0, focus.x, focus.y, reach)
        light.addColorStop(0, color)
        light.addColorStop(1, 'transparent')
        context.strokeStyle = light
        context.globalAlpha = pointer ? 0.85 : 0.55
        context.stroke(grid)
        context.globalAlpha = 1
        // Bright points where the lit lines cross.
        context.fillStyle = color
        for (let column = 1; column <= columns; column += 1) {
          for (let row = 1; row <= rows; row += 1) {
            const distance = Math.hypot(column * size - focus.x, row * size - focus.y)
            if (distance > reach * 0.65) continue
            const spot = bend(column * size, row * size)
            context.globalAlpha = (1 - distance / (reach * 0.65)) * 0.9
            context.beginPath()
            context.arc(spot.x, spot.y, 1.8, 0, Math.PI * 2)
            context.fill()
          }
        }
        context.globalAlpha = 1
      }

      // Streaks of light running down the lines.
      if (!still && sketched) {
        nextComet -= step
        if (nextComet <= 0 && columns > 0 && rows > 0) {
          nextComet = 0.35 + Math.random() * 0.6
          const upright = Math.random() > 0.5
          const way = Math.random() > 0.5 ? 1 : -1
          comets.push({ upright, way, line: 1 + Math.floor(Math.random() * (upright ? columns : rows)), head: way === 1 ? 0 : upright ? height : width })
        }
        context.lineWidth = 1.6
        comets = comets.filter((comet) => {
          const length = comet.upright ? height : width
          comet.head += comet.way * step * 480
          const tail = comet.head - comet.way * TAIL
          if (comet.way === 1 ? tail > length : tail < 0) return false
          const a = on(comet.upright, comet.line, tail)
          const b = on(comet.upright, comet.line, comet.head)
          const shine = context.createLinearGradient(a.x, a.y, b.x, b.y)
          shine.addColorStop(0, 'transparent')
          shine.addColorStop(1, color)
          context.strokeStyle = shine
          context.beginPath()
          for (let i = 0; i <= 12; i += 1) {
            const point = on(comet.upright, comet.line, tail + ((comet.head - tail) * i) / 12)
            if (i === 0) context.moveTo(point.x, point.y)
            else context.lineTo(point.x, point.y)
          }
          context.stroke()
          return true
        })
      }

      // The edges fall away softly.
      context.save()
      context.globalCompositeOperation = 'destination-in'
      context.translate(width / 2, height / 2)
      context.scale(width / 2 || 1, height / 2 || 1)
      const fade = context.createRadialGradient(0, 0, 0, 0, 0, 1.42)
      fade.addColorStop(0, '#000')
      fade.addColorStop(0.55, '#000')
      fade.addColorStop(1, 'rgba(0,0,0,0.08)')
      context.fillStyle = fade
      context.fillRect(-1, -1, 2, 2)
      context.restore()

      for (const wave of waves) {
        context.beginPath()
        context.arc(wave.x, wave.y, wave.age * WAVE_SPEED, 0, Math.PI * 2)
        context.strokeStyle = color
        context.globalAlpha = 0.45 * (1 - wave.age / WAVE_LIFE)
        context.lineWidth = 1.5
        context.stroke()
        context.globalAlpha = 1
      }
      for (const pen of pens) arrow(context, pen.x, pen.y, color, 0.85)
      if (focus && !pointer && wander) arrow(context, focus.x, focus.y, color, 1.15)
    }
  }, [cell, color, lineColor, speed, glow, warp, guide])

  return <Backdrop ref={ref} painter={painter} {...rest} />
})
