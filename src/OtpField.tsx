import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
} from 'react'

export interface OtpFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'children' | 'value' | 'defaultValue' | 'onChange' | 'type' | 'size' | 'maxLength'> {
  /** What the code is for. Screen readers read it, and it shows above the boxes. */
  label?: string
  /** How many characters the code has. */
  length?: number
  /** Digits only, or letters as well. */
  mode?: 'digits' | 'letters'
  value?: string
  defaultValue?: string
  onChange?: (code: string) => void
  /**
   * Called once every box is full. Return (or resolve to) true to show success,
   * false to shake and start again. A rejected promise counts as false.
   */
  onComplete?: (code: string) => void | boolean | Promise<void | boolean>
  /** A problem to show, from your server for example. */
  error?: string
  /** Hide what is typed behind dots. */
  mask?: boolean
  /** Put a dash after every this many boxes. */
  group?: number
  /** Shown while the code is checked. Empty by default: checking is silent. */
  checkingText?: string
  successText?: string
  errorText?: string
  /** Colour of the drawn line. */
  color?: string
}

type State = 'idle' | 'checking' | 'good' | 'bad'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

// Placed first in the page, so your own classes override it.
const STYLES = `
.cursive-otp{--cursive-field:#141414;--cursive-ink:#f2f2f2;--cursive-muted:#8a8a8a;--cursive-edge:#2a2a2a;--cursive-bad:#ff6b6b;--cursive-good:#34c759;display:inline-block;max-width:100%;color:var(--cursive-ink);font:inherit;text-align:center}
.cursive-otp *{box-sizing:border-box}
.cursive-otp__label{display:block;margin:0 0 10px;color:var(--cursive-muted);font-size:13.5px}
.cursive-otp__row{position:relative;display:flex;align-items:center;justify-content:center;gap:8px}
.cursive-otp .cursive-otp__input{position:absolute;z-index:1;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;outline:0;background:transparent;color:transparent;caret-color:transparent;font-size:16px;letter-spacing:-.5em;cursor:text}
.cursive-otp .cursive-otp__input::selection{background:transparent;color:transparent}
.cursive-otp .cursive-otp__input:-webkit-autofill{-webkit-text-fill-color:transparent;transition:background-color 99999s}
.cursive-otp__box{position:relative;display:grid;flex:0 1 48px;place-items:center;width:48px;min-width:0;height:58px;border:1px solid var(--cursive-edge);border-radius:15px;background:var(--cursive-field);font-size:24px;font-weight:600;font-variant-numeric:tabular-nums;transition:translate .25s cubic-bezier(.3,1.6,.5,1),box-shadow .3s,border-color .3s}
.cursive-otp__box[data-active]{translate:0 -3px;box-shadow:0 8px 26px -12px var(--cursive-line)}
.cursive-otp__line{position:absolute;inset:-1px;width:calc(100% + 2px);height:calc(100% + 2px);overflow:visible;pointer-events:none}
.cursive-otp__line rect{width:calc(100% - 2px);height:calc(100% - 2px);fill:none;stroke:var(--cursive-line);stroke-width:1.8;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1;opacity:0;transition:stroke-dashoffset .3s,opacity .2s}
.cursive-otp__box[data-active] .cursive-otp__line rect,.cursive-otp:not([data-state="idle"]) .cursive-otp__line rect{stroke-dashoffset:0;opacity:1;transition:stroke-dashoffset .5s cubic-bezier(.6,0,.2,1) var(--wait,0s),opacity 0s var(--wait,0s),stroke .25s}
.cursive-otp__char{animation:cursive-otp-in .35s cubic-bezier(.3,1.8,.5,1)}
.cursive-otp__char[data-dot]{width:11px;height:11px;border-radius:50%;background:currentColor}
.cursive-otp__caret{width:2px;height:24px;border-radius:2px;background:var(--cursive-line);animation:cursive-otp-blink 1.1s steps(1) infinite}
.cursive-otp__dash{flex:0 0 10px;height:2px;border-radius:2px;background:var(--cursive-edge)}
.cursive-otp[data-state="checking"] .cursive-otp__line rect{opacity:0}
.cursive-otp__dash{transition:opacity .2s}
.cursive-otp[data-state="good"] .cursive-otp__dash{opacity:0}
.cursive-otp[data-state="good"] .cursive-otp__box{--wait:calc(var(--i) * .04s);translate:var(--to,0) 0;opacity:0;transition:translate .45s cubic-bezier(.7,0,.3,1) .35s,opacity .15s linear .72s}
.cursive-otp[data-state="good"] .cursive-otp__line rect{stroke:var(--cursive-good)}
.cursive-otp__done{position:absolute;z-index:2;top:0;left:50%;display:flex;align-items:center;justify-content:center;width:210px;max-width:100%;height:100%;border-radius:99px;background:var(--cursive-good);color:#052e12;font-size:17px;font-weight:700;translate:-50% 0;pointer-events:none;animation:cursive-otp-merge .55s cubic-bezier(.3,1.45,.4,1) .68s backwards}
.cursive-otp__done::before,.cursive-otp__done::after{content:"";position:absolute;inset:0;border:2px solid var(--cursive-good);border-radius:inherit;opacity:0;animation:cursive-otp-ripple 1.1s ease-out 1.05s}
.cursive-otp__done::after{animation-delay:1.3s}
.cursive-otp__done>span{display:flex;align-items:center;justify-content:center;gap:8px;min-width:0;overflow:hidden;padding:8px 4px;white-space:pre}
.cursive-otp__done svg{flex:none;width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round}
.cursive-otp__done path{stroke-dasharray:1;animation:cursive-otp-draw .4s ease .95s backwards}
.cursive-otp[data-state="bad"] .cursive-otp__row{animation:cursive-otp-shake .42s ease}
.cursive-otp[data-state="bad"] .cursive-otp__line rect{stroke:var(--cursive-bad)}
.cursive-otp[data-disabled]{opacity:.55}
.cursive-otp[data-disabled] .cursive-otp__input{cursor:default}
.cursive-otp__note{min-height:20px;margin:10px 0 0;color:var(--cursive-muted);font-size:13px}
.cursive-otp[data-state="good"] .cursive-otp__note{color:transparent;user-select:none}
.cursive-otp[data-state="bad"] .cursive-otp__note{color:var(--cursive-bad)}
@keyframes cursive-otp-in{from{opacity:0;translate:0 10px;scale:.5}}
@keyframes cursive-otp-blink{50%{opacity:0}}
@keyframes cursive-otp-merge{from{width:48px;opacity:0}}
@keyframes cursive-otp-ripple{0%{opacity:.8;inset:0}100%{opacity:0;inset:-18px -26px}}
@keyframes cursive-otp-shake{20%,60%{translate:-8px 0}40%,80%{translate:6px 0}}
@keyframes cursive-otp-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@media (prefers-reduced-motion:reduce){.cursive-otp *,.cursive-otp *::before,.cursive-otp *::after{animation:none!important;transition:none!important}}
`

function addStyles() {
  if (document.querySelector('style[data-cursive="otp"]')) return
  const style = document.createElement('style')
  style.dataset.cursive = 'otp'
  style.textContent = STYLES
  document.head.prepend(style)
}

/**
 * A field for one-time codes. A line draws around the box you are on, and pasted
 * and auto-filled codes spread across the boxes. The code is checked quietly in
 * the background: a right one draws the boxes together into one green pill that
 * sends out a wave, a wrong one shakes in red. Underneath it is one real
 * input, so keyboards, password managers and screen readers treat it as one.
 * The ref gives that input.
 */
export const OtpField = forwardRef<HTMLInputElement, OtpFieldProps>(function OtpField(
  {
    label, length = 6, mode = 'digits', value, defaultValue = '', onChange, onComplete, error, mask = false, group = 0,
    checkingText = '', successText = 'Verified', errorText = 'That code is not right', color = '#4f9dff',
    className, style, id, disabled, readOnly, onFocus, onBlur, onKeyDown, onPaste, onClick, onSelect, ...rest
  },
  ref,
) {
  const clean = (text: string) => text.replace(mode === 'digits' ? /\D/g : /[^a-z0-9]/gi, '').slice(0, length)
  const [own, setOwn] = useState(() => clean(defaultValue))
  const code = clean(value ?? own)
  const [state, setState] = useState<State>('idle')
  const [focused, setFocused] = useState(false)
  const [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const wanted = useRef<number | null>(null)
  const sent = useRef('')
  const ticket = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const made = useId()
  const own_id = id || made
  useImperativeHandle(ref, () => input.current as HTMLInputElement)
  useBeforePaint(addStyles, [])

  // Puts the cursor on one box, selecting its character so typing replaces it.
  const place = (index: number, text = code) => {
    const node = input.current
    if (!node) return
    const spot = Math.max(0, Math.min(index, text.length, length - 1))
    node.setSelectionRange(spot, spot < text.length ? spot + 1 : spot)
    setAt(spot)
  }

  const set = (next: string) => {
    setOwn(next)
    if (next !== code) onChange?.(next)
  }

  const latest = useRef({ onComplete, set })
  latest.current = { onComplete, set }

  useBeforePaint(() => {
    if (wanted.current === null) return
    place(wanted.current)
    wanted.current = null
  })

  // A full code is sent once; changing it makes it ready to be sent again.
  useEffect(() => {
    if (code.length < length) {
      sent.current = ''
      ticket.current += 1
      setState((now) => (now === 'bad' ? now : 'idle'))
      return
    }
    if (code === sent.current) return
    sent.current = code
    clearTimeout(timer.current)
    const mine = (ticket.current += 1)
    const settle = (right: void | boolean) => {
      if (mine !== ticket.current) return
      if (right === true) setState('good')
      else if (right === false) {
        setState('bad')
        // Long enough to see what went wrong, then the boxes empty.
        timer.current = setTimeout(() => {
          wanted.current = 0
          latest.current.set('')
        }, 900)
      } else setState('idle')
    }
    let answer: ReturnType<NonNullable<typeof onComplete>>
    try { answer = latest.current.onComplete?.(code) } catch { answer = false }
    if (answer && typeof (answer as Promise<boolean>).then === 'function') {
      setState('checking')
      ;(answer as Promise<void | boolean>).then(settle, () => settle(false))
    } else settle(answer as void | boolean)
  }, [code, length])

  useEffect(() => () => clearTimeout(timer.current), [])

  const shown: State = error ? 'bad' : state

  // How far each box must travel to meet the others in the middle.
  useBeforePaint(() => {
    const line = row.current
    if (shown !== 'good' || !line) return
    line.querySelectorAll<HTMLElement>('.cursive-otp__box').forEach((box) => {
      box.style.setProperty('--to', `${line.clientWidth / 2 - box.offsetLeft - box.offsetWidth / 2}px`)
    })
  }, [shown])
  const locked = shown === 'checking' || shown === 'good'
  const note = error || (shown === 'checking' ? checkingText : shown === 'good' ? successText : shown === 'bad' ? errorText : '')

  const type = (text: string, caret: number) => {
    clearTimeout(timer.current)
    setState('idle')
    wanted.current = caret
    set(text)
  }

  return (
    <div
      className={className ? `cursive-otp ${className}` : 'cursive-otp'}
      style={{ '--cursive-line': color, ...style } as CSSProperties}
      data-state={shown}
      data-disabled={disabled || undefined}
    >
      {label && <label className="cursive-otp__label" htmlFor={own_id}>{label}</label>}
      <div ref={row} className="cursive-otp__row">
        <input
          {...rest}
          ref={input}
          id={own_id}
          className="cursive-otp__input"
          type={mask ? 'password' : 'text'}
          inputMode={mode === 'digits' ? 'numeric' : 'text'}
          pattern={mode === 'digits' ? `\\d{${length}}` : `[A-Za-z0-9]{${length}}`}
          autoComplete={rest.autoComplete || 'one-time-code'}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label={label ? undefined : rest['aria-label'] || `${length}-character code`}
          aria-invalid={shown === 'bad' || undefined}
          aria-describedby={`${own_id}-note`}
          disabled={disabled}
          readOnly={readOnly || locked}
          value={code}
          onChange={(event) => {
            const raw = event.target.value
            const caret = event.target.selectionStart ?? raw.length
            type(clean(raw), clean(raw.slice(0, caret)).length)
          }}
          onPaste={(event) => {
            onPaste?.(event)
            if (event.defaultPrevented) return
            event.preventDefault()
            if (disabled || readOnly || locked) return
            // "123 456" and "123-456" paste as well as "123456".
            const text = clean(event.clipboardData.getData('text'))
            if (!text) return
            const start = text.length === length ? 0 : event.currentTarget.selectionStart ?? code.length
            const next = clean(code.slice(0, start) + text + code.slice(start + text.length))
            type(next, start + text.length)
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event)
            if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
            const move = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: 0, Home: 0, ArrowDown: length, End: length }[event.key]
            if (move === undefined) return
            event.preventDefault()
            place(move)
          }}
          onClick={(event) => {
            onClick?.(event)
            // The box that was clicked, or the nearest one.
            const boxes = Array.from(row.current?.querySelectorAll('.cursive-otp__box') || [])
            const hit = boxes.findIndex((box) => event.clientX <= box.getBoundingClientRect().right + 4)
            place(hit < 0 ? length : hit)
          }}
          onSelect={(event) => {
            onSelect?.(event)
            const node = event.currentTarget
            setAt(Math.min(node.selectionStart ?? 0, length - 1))
          }}
          onFocus={(event) => { setFocused(true); place(code.length); onFocus?.(event) }}
          onBlur={(event) => { setFocused(false); onBlur?.(event) }}
        />
        {Array.from({ length }, (_, index) => [
          group > 0 && index > 0 && index % group === 0 && <span key={`dash-${index}`} className="cursive-otp__dash" aria-hidden="true" />,
          <span key={index} className="cursive-otp__box" aria-hidden="true" data-active={(focused && !locked && at === index) || undefined}
            style={{ '--i': index } as CSSProperties}>
            {code[index]
              ? <span key={code[index]} className="cursive-otp__char" data-dot={mask || undefined}>{mask ? '' : code[index]}</span>
              : focused && !locked && at === index && <span className="cursive-otp__caret" />}
            <svg className="cursive-otp__line"><rect x="1" y="1" rx="14" pathLength="1" /></svg>
          </span>,
        ])}
        {shown === 'good' && <span className="cursive-otp__done" aria-hidden="true">
          <span>
            <svg viewBox="0 0 24 24"><path pathLength="1" d="M4.5 12.5l5 5 10-11" /></svg>
            {successText}
          </span>
        </span>}
      </div>
      <p id={`${own_id}-note`} className="cursive-otp__note" role="status">
        {note}
      </p>
    </div>
  )
})
