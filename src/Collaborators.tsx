import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'

export interface Person {
  id: string
  name: string
  /** A picture. Without one they get a glowing orb of their own colours. */
  image?: string
  /** Two colours for the orb: the middle and the edge. */
  colors?: [string, string]
  /** What they are doing, shown under their name. */
  note?: string
  status?: 'active' | 'idle' | 'away'
  typing?: boolean
}

export interface CollaboratorsProps {
  people: Person[]
  /** Faces shown while closed; the rest are counted. */
  max?: number
  /** Size of a face, in pixels. */
  size?: number
  /** Which edge stays put as it opens. */
  align?: 'start' | 'center' | 'end'
  /** Width of the open list, in pixels. */
  width?: number
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  /** The id of the person being followed. */
  following?: string | null
  /** With this, each person has a follow button. It receives the id, or null to stop. */
  onFollow?: (id: string | null) => void
  /** With this, an invite button sits at the bottom. */
  onInvite?: () => void
  inviteLabel?: string
  /** Title of the open list, and what screen readers call the control. */
  title?: string
  className?: string
  style?: CSSProperties
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

const ORBS: [string, string][] = [
  ['#e748ff', '#ffb25c'], ['#5668ff', '#7fe7ff'], ['#00b78a', '#d9ff72'], ['#ff3d71', '#ffc46b'], ['#7b3ff2', '#ff9ad5'], ['#0a84ff', '#8dffc8'],
]
const STATUS = { active: '#34c759', idle: '#ffbe1a', away: '#8a8a8a' }
const ROW = 54
const FOOT = 56
const PAD = 8
const CHEVRON = 34

// Placed first in the page, so your own classes override it.
const STYLES = `
.cursive-collab{--cursive-surface:#1c1c1c;--cursive-ink:#f2f2f2;--cursive-muted:#8d8d8d;--cursive-edge:transparent;position:relative;display:inline-block;vertical-align:middle;color:var(--cursive-ink);font:inherit;text-align:left}
.cursive-collab *{box-sizing:border-box}
.cursive-collab__panel{position:absolute;z-index:30;top:0;overflow:hidden;border:1px solid var(--cursive-edge);background:var(--cursive-surface);transition:width .46s cubic-bezier(.3,1.25,.4,1),height .46s cubic-bezier(.3,1.2,.4,1),border-radius .35s ease,box-shadow .35s ease,border-color .3s}
.cursive-collab[data-open] .cursive-collab__panel{box-shadow:0 22px 60px rgba(0,0,0,.45)}
.cursive-collab button{margin:0;border:0;font:inherit;cursor:pointer}
.cursive-collab button:focus-visible{outline:2px solid #4f9dff;outline-offset:-3px}
.cursive-collab .cursive-collab__toggle{position:absolute;z-index:1;top:0;left:0;display:flex;align-items:center;justify-content:flex-end;width:100%;padding:0 ${PAD}px;border-radius:inherit;background:transparent;color:var(--cursive-muted)}
.cursive-collab__title{position:absolute;left:18px;overflow:hidden;color:var(--cursive-ink);font-size:14px;font-weight:600;white-space:nowrap;opacity:0;translate:-8px 0;transition:opacity .2s,translate .3s}
.cursive-collab[data-open] .cursive-collab__title{opacity:1;translate:0 0;transition:opacity .3s .14s,translate .4s .14s}
.cursive-collab__chevron{display:grid;flex:none;place-items:center;width:${CHEVRON}px;height:${CHEVRON}px;border-radius:50%;transition:rotate .4s cubic-bezier(.3,1.5,.5,1),background-color .2s,color .2s}
.cursive-collab__toggle:hover .cursive-collab__chevron{background:rgba(127,127,127,.16);color:var(--cursive-ink)}
.cursive-collab[data-open] .cursive-collab__chevron{rotate:180deg}
.cursive-collab__chevron svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.cursive-collab__face{position:absolute;z-index:2;top:0;left:0;border-radius:50%;pointer-events:none;transition:translate .5s cubic-bezier(.3,1.25,.4,1),opacity .25s,scale .3s cubic-bezier(.3,1.6,.5,1)}
.cursive-collab__orb{display:block;width:100%;height:100%;overflow:hidden;border-radius:50%;box-shadow:0 0 0 2px var(--cursive-surface);object-fit:cover}
.cursive-collab__orb[data-orb]{background:radial-gradient(circle at 50% 50%,var(--a) 0%,color-mix(in srgb,var(--a) 62%,var(--b)) 34%,var(--b) 76%);animation:cursive-collab-glow 6s ease-in-out infinite}
.cursive-collab__dot{position:absolute;right:-1px;bottom:-1px;width:11px;height:11px;border:2px solid var(--cursive-surface);border-radius:50%;opacity:0;scale:.3;transition:opacity .2s,scale .35s cubic-bezier(.3,1.8,.5,1)}
.cursive-collab[data-open] .cursive-collab__dot{opacity:1;scale:1;transition-delay:.25s}
.cursive-collab__ring{position:absolute;inset:-5px;width:calc(100% + 10px);height:calc(100% + 10px);overflow:visible;animation:cursive-collab-turn 7s linear infinite;pointer-events:none}
.cursive-collab__ring circle{fill:none;stroke:var(--a);stroke-width:1.8;stroke-dasharray:5 4;stroke-linecap:round}
.cursive-collab__more{position:absolute;top:0;left:0;display:grid;place-items:center;border-radius:50%;background:#333;box-shadow:0 0 0 2px var(--cursive-surface);font-size:12px;font-weight:700;pointer-events:none;transition:translate .5s cubic-bezier(.3,1.25,.4,1),opacity .2s}
.cursive-collab__list{margin:0;padding:0;list-style:none}
.cursive-collab__row{position:absolute;right:${PAD}px;display:flex;align-items:center;gap:10px;height:${ROW}px;margin:0;opacity:0;translate:0 10px;transition:opacity .15s,translate .3s}
.cursive-collab[data-open] .cursive-collab__row{opacity:1;translate:0 0;transition:opacity .3s calc(.12s + var(--i) * .05s),translate .45s cubic-bezier(.3,1.4,.5,1) calc(.12s + var(--i) * .05s)}
.cursive-collab__who{flex:1;min-width:0;line-height:1.35}
.cursive-collab__who span,.cursive-collab__who small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cursive-collab__who span{font-size:14px;font-weight:600}
.cursive-collab__who small{color:var(--cursive-muted);font-size:12px}
.cursive-collab .cursive-collab__follow{flex:none;height:30px;padding:0 12px;border-radius:99px;background:rgba(127,127,127,.16);color:var(--cursive-ink);font-size:12.5px;font-weight:600;transition:background-color .2s,color .2s,scale .2s}
.cursive-collab .cursive-collab__follow:hover{background:rgba(127,127,127,.28)}
.cursive-collab .cursive-collab__follow[aria-pressed="true"]{background:var(--a);color:#0b0b0b}
.cursive-collab .cursive-collab__follow:active,.cursive-collab .cursive-collab__invite:active{scale:.94}
.cursive-collab .cursive-collab__invite{position:absolute;left:${PAD}px;right:${PAD}px;height:40px;border-radius:99px;background:var(--cursive-ink);color:var(--cursive-surface);font-size:13.5px;font-weight:600;opacity:0;transition:opacity .15s,scale .2s}
.cursive-collab[data-open] .cursive-collab__invite{opacity:1;transition:opacity .3s .3s,scale .2s}
@keyframes cursive-collab-glow{50%{filter:hue-rotate(22deg) saturate(1.15)}}
@keyframes cursive-collab-turn{to{rotate:360deg}}
@media (prefers-reduced-motion:reduce){.cursive-collab *{animation:none!important;transition:none!important}}
`

function addStyles() {
  if (document.querySelector('style[data-cursive="collab"]')) return
  const style = document.createElement('style')
  style.dataset.cursive = 'collab'
  style.textContent = STYLES
  document.head.prepend(style)
}

// The same name always gets the same colours.
function orbOf(person: Person) {
  if (person.colors) return person.colors
  let total = 0
  for (const letter of person.id) total = (total * 31 + letter.charCodeAt(0)) >>> 0
  return ORBS[total % ORBS.length]
}

/**
 * Who is here with you: a small stack of faces that opens into a list. The very
 * same faces travel from the stack to their rows, so you never lose track of
 * who is who. Follow someone and a drawn ring circles them.
 */
export function Collaborators({
  people, max = 3, size = 32, align = 'start', width = 280, open: given, defaultOpen = false, onOpenChange,
  following = null, onFollow, onInvite, inviteLabel = 'Invite people', title = 'Here now', className, style,
}: CollaboratorsProps) {
  const [own, setOwn] = useState(defaultOpen)
  const open = given ?? own
  const [spread, setSpread] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const list = useId()
  const change = (next: boolean) => { setOwn(next); onOpenChange?.(next) }
  const latest = useRef(change)
  latest.current = change

  useBeforePaint(addStyles, [])

  // Escape, or a click anywhere else, closes it.
  useEffect(() => {
    if (!open) return undefined
    const away = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) latest.current(false) }
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Only this list closes, not a dialog around it.
      event.preventDefault()
      event.stopPropagation()
      latest.current(false)
      toggle.current?.focus()
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', key, true)
    }
  }, [open])

  const head = size + PAD * 2
  const faces = Math.min(people.length, Math.max(1, max))
  const hidden = people.length - faces
  // How far apart the faces sit: a little further when pointed at.
  const step = Math.round(size * (spread && !open ? 0.82 : 0.62))
  const stack = faces + (hidden > 0 ? 1 : 0)
  // The count sits on top, so it stands aside to leave the last face in view.
  const gap = hidden > 0 ? Math.round(size * 0.34) : 0
  const closedWidth = PAD + size + Math.max(0, stack - 1) * step + gap + 6 + CHEVRON + PAD
  const restWidth = PAD + size + Math.max(0, stack - 1) * Math.round(size * 0.62) + gap + 6 + CHEVRON + PAD
  const openWidth = Math.max(width, restWidth)
  const openHeight = head + people.length * ROW + (onInvite ? FOOT : PAD)
  const place: CSSProperties = align === 'end' ? { right: 0 } : align === 'center' ? { left: '50%', translate: '-50% 0' } : { left: 0 }
  const followed = people.find((person) => person.id === following)

  return (
    <div
      ref={root}
      className={className ? `cursive-collab ${className}` : 'cursive-collab'}
      // It takes the room of the closed stack; the list opens over what is below.
      style={{ width: restWidth + 2, height: head + 2, ...style }}
      data-open={open || undefined}
    >
      <div
        className="cursive-collab__panel"
        style={{
          ...place,
          width: (open ? openWidth : closedWidth) + 2,
          height: (open ? openHeight : head) + 2,
          borderRadius: open ? 24 : head / 2 + 1,
          borderColor: followed ? orbOf(followed)[0] : undefined,
        }}
        onPointerEnter={(event) => { if (event.pointerType !== 'touch') setSpread(true) }}
        onPointerLeave={() => setSpread(false)}
      >
        <button ref={toggle} type="button" className="cursive-collab__toggle" style={{ height: head }} aria-expanded={open} aria-controls={list}
          aria-label={`${title}: ${people.map((person) => person.name).join(', ') || 'nobody'}`} onClick={() => change(!open)}>
          <span className="cursive-collab__title" aria-hidden="true">{title} · {people.length}</span>
          <span className="cursive-collab__chevron" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6" /></svg></span>
        </button>

        {people.map((person, index) => {
          const [a, b] = orbOf(person)
          const shown = index < faces
          const x = open ? PAD + 6 : PAD + (shown ? index * step : faces * step + gap)
          const y = open ? head + index * ROW + (ROW - size) / 2 : PAD
          return <span key={person.id} className="cursive-collab__face" aria-hidden="true"
            style={{ width: size, height: size, translate: `${x}px ${y}px`, opacity: open || shown ? 1 : 0, zIndex: 2 + people.length - index, '--a': a, '--b': b } as CSSProperties}>
            {person.image
              ? <img className="cursive-collab__orb" src={person.image} alt="" />
              : <span className="cursive-collab__orb" data-orb="" style={{ animationDelay: `${index * -1.7}s` }} />}
            <span className="cursive-collab__dot" style={{ background: STATUS[person.status || 'active'] }} />
            {person.id === following && <svg className="cursive-collab__ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.5" /></svg>}
          </span>
        })}
        {hidden > 0 && <span className="cursive-collab__more" aria-hidden="true"
          style={{ width: size, height: size, translate: `${PAD + faces * step + gap}px ${PAD}px`, opacity: open ? 0 : 1, zIndex: 3 + people.length }}>+{hidden}</span>}

        {/* Out of reach until it is open. */}
        <div id={list} ref={(node) => { node?.toggleAttribute('inert', !open) }} aria-hidden={!open || undefined}>
          <ul className="cursive-collab__list" aria-label={title}>
            {people.map((person, index) => <li key={person.id} className="cursive-collab__row"
              style={{ top: head + index * ROW, left: PAD + size + 20, '--i': index, '--a': orbOf(person)[0] } as CSSProperties}>
              <span className="cursive-collab__who">
                <span>{person.name}</span>
                <small>{person.typing ? 'Typing...' : person.note || (person.status === 'idle' ? 'Idle' : person.status === 'away' ? 'Away' : 'Active now')}</small>
              </span>
              {onFollow && <button type="button" className="cursive-collab__follow" aria-pressed={person.id === following}
                aria-label={`${person.id === following ? 'Stop following' : 'Follow'} ${person.name}`}
                onClick={() => onFollow(person.id === following ? null : person.id)}>{person.id === following ? 'Following' : 'Follow'}</button>}
            </li>)}
          </ul>
          {onInvite && <button type="button" className="cursive-collab__invite" style={{ top: head + people.length * ROW + 8 }} onClick={onInvite}>{inviteLabel}</button>}
        </div>
      </div>
    </div>
  )
}
