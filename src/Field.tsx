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
  type ReactNode,
} from 'react'

export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'children'> {
  /** What the field is for. It sits inside and rises when you type. */
  label: string
  /** A line of help under the field. */
  hint?: ReactNode
  /** A problem to show, from your server for example. */
  error?: string
  /** Your own rule: return a message when the text will not do. */
  validate?: (value: string) => string | undefined | null | false
  /** A button that empties the field. Not for passwords. */
  clearable?: boolean
  /** A meter showing how strong a new password is. */
  strength?: boolean
  /** Colour of the drawn line. */
  color?: string
  /** Class and style of the whole field; `inputClassName` reaches the input. */
  inputClassName?: string
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

// Placed first in the page, so your own classes override it.
const STYLES = `
.cursive-field{--cursive-field:#141414;--cursive-ink:#f2f2f2;--cursive-muted:#8a8a8a;--cursive-edge:#2a2a2a;--cursive-bad:#ff6b6b;--cursive-good:#34c759;display:block;width:100%;color:var(--cursive-ink);font:inherit;text-align:left}
.cursive-field *{box-sizing:border-box}
.cursive-field__box{position:relative;display:flex;align-items:center;height:58px;padding:0 8px 0 0;border:1px solid var(--cursive-edge);border-radius:16px;background:var(--cursive-field);cursor:text;transition:box-shadow .3s ease}
.cursive-field__box:focus-within{box-shadow:0 0 30px -12px var(--cursive-line)}
.cursive-field__input{flex:1;min-width:0;height:100%;margin:0;padding:20px 8px 4px 16px;border:0;border-radius:inherit;outline:0;background:transparent;color:inherit;font:inherit;font-size:16px}
.cursive-field__input::placeholder{color:transparent;transition:color .2s}
.cursive-field__input:focus::placeholder{color:var(--cursive-muted)}
.cursive-field__input:-webkit-autofill{-webkit-text-fill-color:var(--cursive-ink);-webkit-box-shadow:0 0 0 40px var(--cursive-field) inset;caret-color:var(--cursive-ink)}
.cursive-field__label{position:absolute;top:50%;left:16px;max-width:calc(100% - 64px);overflow:hidden;color:var(--cursive-muted);font-size:16px;line-height:20px;white-space:nowrap;text-overflow:ellipsis;pointer-events:none;transform-origin:0 50%;translate:0 -50%;transition:translate .28s cubic-bezier(.3,1.5,.5,1),scale .28s cubic-bezier(.3,1.5,.5,1),color .2s}
.cursive-field__input:focus~.cursive-field__label,.cursive-field__input:not(:placeholder-shown)~.cursive-field__label{translate:0 -113%;scale:.74}
.cursive-field__input:-webkit-autofill~.cursive-field__label{translate:0 -113%;scale:.74}
.cursive-field__input:focus~.cursive-field__label{color:var(--cursive-line)}
.cursive-field__line{position:absolute;inset:-1px;width:calc(100% + 2px);height:calc(100% + 2px);overflow:visible;pointer-events:none}
.cursive-field__line rect{width:calc(100% - 2px);height:calc(100% - 2px);fill:none;stroke:var(--cursive-line);stroke-width:1.8;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1;opacity:0;transition:stroke-dashoffset .65s cubic-bezier(.6,0,.2,1),opacity .25s ease .35s,stroke .2s}
.cursive-field__box:focus-within .cursive-field__line rect,.cursive-field[data-state="bad"] .cursive-field__line rect{stroke-dashoffset:0;opacity:1;transition:stroke-dashoffset .65s cubic-bezier(.6,0,.2,1),opacity 0s,stroke .2s}
.cursive-field[data-state="bad"] .cursive-field__line rect{stroke:var(--cursive-bad)}
.cursive-field[data-state="bad"] .cursive-field__label{color:var(--cursive-bad)}
.cursive-field[data-state="bad"] .cursive-field__box{animation:cursive-field-shake .4s ease}
.cursive-field[data-state="good"] .cursive-field__line rect{stroke:var(--cursive-good)}
.cursive-field[data-disabled]{opacity:.55}
.cursive-field[data-disabled] .cursive-field__box{cursor:default}
.cursive-field .cursive-field__button{display:grid;flex:none;place-items:center;width:36px;height:36px;margin:0;padding:0;border:0;border-radius:11px;background:transparent;color:var(--cursive-muted);cursor:pointer;animation:cursive-field-pop .3s cubic-bezier(.3,1.6,.5,1);transition:background-color .18s,color .18s,scale .18s}
.cursive-field .cursive-field__button:hover{background:rgba(127,127,127,.16);color:var(--cursive-ink)}
.cursive-field .cursive-field__button:active{scale:.9}
.cursive-field .cursive-field__button:focus-visible{outline:2px solid var(--cursive-line);outline-offset:-2px}
.cursive-field svg.cursive-field__icon{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.cursive-field__slash{stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset .35s ease}
.cursive-field__button[aria-pressed="true"] .cursive-field__slash{stroke-dashoffset:0}
.cursive-field__tick{display:grid;flex:none;place-items:center;width:30px;height:36px;color:var(--cursive-good)}
.cursive-field__tick path{stroke-dasharray:1;animation:cursive-field-draw .45s ease both}
.cursive-field__meter{display:flex;align-items:center;gap:5px;margin:9px 4px 0}
.cursive-field__meter i{flex:1;height:4px;overflow:hidden;border-radius:4px;background:rgba(127,127,127,.22)}
.cursive-field__meter i::after{content:"";display:block;height:100%;border-radius:inherit;background:var(--cursive-level);scale:0 1;transform-origin:0;transition:scale .35s cubic-bezier(.3,1.4,.5,1),background-color .25s}
.cursive-field__meter i[data-on]::after{scale:1 1}
.cursive-field__meter small{min-width:52px;color:var(--cursive-muted);font-size:12px;text-align:right}
.cursive-field__note{margin:7px 4px 0;color:var(--cursive-muted);font-size:12.5px;line-height:1.45}
.cursive-field__note[data-bad]{color:var(--cursive-bad);animation:cursive-field-in .25s ease}
.cursive-field__note[data-warn]{color:#ffbe1a}
.cursive-field .cursive-field__fix{margin:0 2px;padding:0;border:0;background:transparent;color:var(--cursive-line);font:inherit;font-weight:600;text-decoration:underline;cursor:pointer}
@keyframes cursive-field-shake{20%,60%{translate:-6px 0}40%,80%{translate:5px 0}}
@keyframes cursive-field-pop{from{opacity:0;scale:.5}}
@keyframes cursive-field-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes cursive-field-in{from{opacity:0;translate:0 -4px}}
@media (prefers-reduced-motion:reduce){.cursive-field *{animation:none!important;transition:none!important}}
`

function addStyles() {
  if (document.querySelector('style[data-cursive="field"]')) return
  const style = document.createElement('style')
  style.dataset.cursive = 'field'
  style.textContent = STYLES
  document.head.prepend(style)
}

const DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'live.com', 'proton.me']

// How many single letters must change, or swap places, to turn one word into the other.
function distance(a: string, b: string) {
  const grid = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)))
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      grid[i][j] = Math.min(grid[i - 1][j] + 1, grid[i][j - 1] + 1, grid[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) grid[i][j] = Math.min(grid[i][j], grid[i - 2][j - 2] + 1)
    }
  }
  return grid[a.length][b.length]
}

/** A likely correction for a mistyped email domain, such as gmial.com. */
function fixEmail(value: string) {
  const at = value.lastIndexOf('@')
  if (at < 1) return ''
  const domain = value.slice(at + 1).toLowerCase()
  if (domain.length < 4 || DOMAINS.includes(domain)) return ''
  const near = DOMAINS.find((known) => distance(domain, known) === 1)
  return near ? value.slice(0, at + 1) + near : ''
}

const LEVELS = [
  { name: 'Weak', color: '#ff6b6b' },
  { name: 'Weak', color: '#ff6b6b' },
  { name: 'Fair', color: '#ffbe1a' },
  { name: 'Good', color: '#4f9dff' },
  { name: 'Strong', color: '#34c759' },
]

/** A rough score from 1 to 4: length counts most, then variety. Not a guarantee. */
function score(password: string) {
  if (!password) return 0
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((kind) => kind.test(password)).length
  let points = (password.length >= 8 ? 1 : 0) + (password.length >= 12 ? 1 : 0) + (password.length >= 16 ? 1 : 0) + (kinds >= 3 ? 1 : 0) + (kinds === 4 ? 1 : 0)
  // Common words, runs and repeats are the first things anyone tries.
  if (/^(password|qwerty|letmein|welcome|admin|iloveyou)|12345|(.)\2{3,}/i.test(password)) points = Math.min(points, 1)
  if (password.length < 8) points = 0
  return Math.min(4, Math.max(1, points))
}

function Icon({ children }: { children: ReactNode }) {
  return <svg className="cursive-field__icon" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
}

/**
 * A text, email or password field. Its label rises as you type and a line draws
 * around it. It checks itself once you leave it, draws a tick when all is well,
 * spots mistyped email domains, shows and hides passwords, warns about Caps
 * Lock and can rate a new password. The ref gives the input itself.
 */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  {
    label, hint, error, validate, clearable = false, strength = false, color = '#4f9dff', className, style, inputClassName,
    id, type = 'text', value, defaultValue, placeholder, disabled, readOnly, onChange, onBlur, onKeyDown, onKeyUp, onInvalid, ...rest
  },
  ref,
) {
  const made = useId()
  const name = id || `cursive-field-${made}`
  const input = useRef<HTMLInputElement>(null)
  const line = useRef<SVGRectElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [own, setOwn] = useState(String(defaultValue ?? ''))
  const text = value !== undefined ? String(value ?? '') : own
  const [touched, setTouched] = useState(false)
  const [shown, setShown] = useState(false)
  const [caps, setCaps] = useState(false)
  const [problem, setProblem] = useState('')

  useImperativeHandle(ref, () => input.current as HTMLInputElement, [])
  useBeforePaint(addStyles, [])

  const secret = type === 'password'

  // What is wrong with the text, in words. The browser's own rules come too.
  useEffect(() => {
    const element = input.current
    if (!element) return
    element.setCustomValidity('')
    let message = ''
    if (element.validity.valueMissing) message = 'This field is required.'
    else if (type === 'email' && text && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) message = 'Enter a full email address, like name@example.com.'
    else if (!element.validity.valid) message = element.validationMessage
    else if (validate && text) message = validate(text) || ''
    // So that a form will not send what the field says is wrong.
    element.setCustomValidity(error || message)
    setProblem(message)
  }, [text, type, validate, error, rest.required, rest.pattern, rest.minLength, rest.min, rest.max])

  // Emptied along with its form.
  useEffect(() => {
    const form = input.current?.form
    if (!form) return undefined
    const reset = () => { setOwn(String(defaultValue ?? '')); setTouched(false); setShown(false) }
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [defaultValue])

  // The drawn line follows the field's corners, even if you restyle them.
  useEffect(() => {
    if (!box.current) return
    const corner = String(parseFloat(getComputedStyle(box.current).borderTopLeftRadius) || 0)
    line.current?.setAttribute('rx', corner)
    line.current?.setAttribute('ry', corner)
  }, [className, style])

  const bad = error || (touched ? problem : '')
  const rules = type === 'email' || validate || rest.required || rest.pattern || rest.minLength
  const suggestion = type === 'email' && touched ? fixEmail(text) : ''
  // No tick while it is still asking whether you meant something else.
  const good = !bad && !suggestion && touched && Boolean(text) && !problem && Boolean(rules)
  const level = strength && secret ? score(text) : 0

  const set = (next: string) => {
    // Writes through the browser's own setter, so your onChange hears of it.
    const element = input.current
    if (!element) return
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, next)
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.focus()
  }

  const note = bad
    ? { text: bad as ReactNode, kind: 'bad' }
    : caps
      ? { text: 'Caps Lock is on.' as ReactNode, kind: 'warn' }
      : suggestion
        ? { text: <>Did you mean <button type="button" className="cursive-field__fix" onClick={() => set(suggestion)}>{suggestion}</button>?</> as ReactNode, kind: '' }
        : hint
          ? { text: hint, kind: '' }
          : null

  return (
    <div
      className={className ? `cursive-field ${className}` : 'cursive-field'}
      style={{ '--cursive-line': color, ...style } as CSSProperties}
      data-state={bad ? 'bad' : good ? 'good' : undefined}
      data-disabled={disabled || undefined}
    >
      <div ref={box} className="cursive-field__box" onMouseDown={(event) => {
        // The whole box is the field's to click.
        if (event.target === event.currentTarget) { event.preventDefault(); input.current?.focus() }
      }}>
        <input
          {...rest}
          ref={input}
          id={name}
          className={inputClassName ? `cursive-field__input ${inputClassName}` : 'cursive-field__input'}
          type={secret && shown ? 'text' : type}
          {...(value !== undefined ? { value } : { defaultValue })}
          // Never empty: the styles use it to know whether there is any text.
          placeholder={placeholder || ' '}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={bad ? true : undefined}
          aria-describedby={[rest['aria-describedby'], note ? `${name}-note` : ''].filter(Boolean).join(' ') || undefined}
          autoCapitalize={secret || type === 'email' ? 'none' : rest.autoCapitalize}
          spellCheck={secret || type === 'email' ? false : rest.spellCheck}
          onChange={(event) => { setOwn(event.target.value); onChange?.(event) }}
          onBlur={(event) => {
            // An untouched, empty field is not scolded for being passed over.
            if (event.target.value) setTouched(true)
            setCaps(false)
            onBlur?.(event)
          }}
          onKeyDown={(event) => { if (secret) setCaps(Boolean(event.getModifierState?.('CapsLock'))); onKeyDown?.(event) }}
          onKeyUp={(event) => { if (secret) setCaps(Boolean(event.getModifierState?.('CapsLock'))); onKeyUp?.(event) }}
          onInvalid={(event) => {
            // The field shows the message itself, in place of the browser's bubble.
            event.preventDefault()
            setTouched(true)
            onInvalid?.(event)
          }}
        />
        <label className="cursive-field__label" htmlFor={name}>{label}</label>
        {good && <span className="cursive-field__tick"><Icon><path d="M5 13l4.5 4.5L19 7" pathLength={1} /></Icon></span>}
        {clearable && !secret && text && !disabled && !readOnly &&
          <button type="button" className="cursive-field__button" onClick={() => set('')} aria-label={`Clear ${label}`}><Icon><path d="M7 7l10 10M17 7L7 17" /></Icon></button>}
        {secret && !disabled &&
          <button type="button" className="cursive-field__button" aria-pressed={shown} aria-label={shown ? 'Hide password' : 'Show password'} aria-controls={name}
            // Pressing it must not take the cursor out of the field.
            onMouseDown={(event) => event.preventDefault()} onClick={() => setShown((now) => !now)}>
            <Icon>
              <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
              <circle cx="12" cy="12" r="3" />
              <path className="cursive-field__slash" d="M4 4l16 16" pathLength={1} />
            </Icon>
          </button>}
        <svg className="cursive-field__line" aria-hidden="true" focusable="false"><rect ref={line} x="1" y="1" rx="16" ry="16" pathLength={1} /></svg>
      </div>
      {strength && secret && text && <div className="cursive-field__meter" style={{ '--cursive-level': LEVELS[level].color } as CSSProperties}>
        {[1, 2, 3, 4].map((step) => <i key={step} data-on={step <= level || undefined} />)}
        <small role="status" aria-label={`Password strength: ${LEVELS[level].name}`}>{LEVELS[level].name}</small>
      </div>}
      {note && <p key={note.kind} className="cursive-field__note" id={`${name}-note`} data-bad={note.kind === 'bad' || undefined} data-warn={note.kind === 'warn' || undefined}
        role={note.kind === 'bad' ? 'alert' : undefined}>{note.text}</p>}
    </div>
  )
})
