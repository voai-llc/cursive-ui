import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react'

export interface Prompt {
  text: string
  files: File[]
  /** The ids of the tools that are switched on. */
  tools: string[]
}

export interface PromptTool {
  id: string
  label: string
  icon?: ReactNode
}

export interface PromptBarProps {
  /**
   * Called when the prompt is sent. The bar empties at once. Return a promise to
   * show it working until it settles; return or resolve `false`, or reject, to
   * put the prompt back.
   */
  onSubmit?: (prompt: Prompt) => unknown
  /** With this, a stop button shows while working. */
  onStop?: () => void
  /** Show it working, when you track that yourself. */
  busy?: boolean
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  /** Ideas typed out in the empty bar. The right arrow key takes the one shown. */
  suggestions?: string[]
  tools?: PromptTool[]
  /** Allow files, by button, drag and drop, or paste. */
  attachments?: boolean
  accept?: string
  maxFiles?: number
  /** Lines of text before it scrolls. */
  maxRows?: number
  disabled?: boolean
  autoFocus?: boolean
  /** What screen readers call the text box. */
  label?: string
  /** Colour of the drawn line and the switched-on tools. */
  color?: string
  className?: string
  style?: CSSProperties
}

export interface PromptBarHandle {
  focus: () => void
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

// Placed first in the page, so your own classes override it. The colours are
// variables: set them on the bar to suit a light page.
const STYLES = `
.cursive-prompt{--cursive-bar:#141414;--cursive-ink:#f2f2f2;--cursive-muted:#8a8a8a;--cursive-edge:#2a2a2a;position:relative;display:flex;flex-direction:column;gap:6px;box-sizing:border-box;width:100%;padding:12px 12px 10px;border:1px solid var(--cursive-edge);border-radius:26px;background:var(--cursive-bar);color:var(--cursive-ink);font:inherit;text-align:left;box-shadow:0 10px 40px rgba(0,0,0,.28);transition:box-shadow .3s ease}
.cursive-prompt *{box-sizing:border-box}
.cursive-prompt:focus-within{box-shadow:0 14px 50px rgba(0,0,0,.38),0 0 34px -12px var(--cursive-line)}
.cursive-prompt[data-disabled]{opacity:.55}
.cursive-prompt__line{position:absolute;inset:-1px;width:calc(100% + 2px);height:calc(100% + 2px);overflow:visible;pointer-events:none}
.cursive-prompt__line rect{width:calc(100% - 2px);height:calc(100% - 2px);fill:none;stroke:var(--cursive-line);stroke-width:1.6;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1;opacity:0;transition:stroke-dashoffset .8s cubic-bezier(.6,0,.2,1),opacity .3s ease .45s}
.cursive-prompt:focus-within .cursive-prompt__line rect{stroke-dashoffset:0;opacity:1;transition:stroke-dashoffset .8s cubic-bezier(.6,0,.2,1),opacity 0s}
.cursive-prompt[data-busy] .cursive-prompt__line rect{opacity:1;stroke-dasharray:.16 .84;animation:cursive-prompt-run 1.5s linear infinite;transition:none}
.cursive-prompt__field{position:relative}
.cursive-prompt__text{display:block;width:100%;min-height:36px;margin:0;padding:6px 8px;border:0;outline:0;resize:none;background:transparent;color:inherit;font:inherit;font-size:16px;line-height:24px}
.cursive-prompt__text::placeholder{color:var(--cursive-muted)}
.cursive-prompt__ghost{position:absolute;inset:6px 8px auto;display:flex;align-items:center;gap:8px;height:24px;overflow:hidden;color:var(--cursive-muted);font-size:16px;line-height:24px;white-space:nowrap;pointer-events:none}
.cursive-prompt__typed{overflow:hidden;text-overflow:ellipsis}
.cursive-prompt__typed::after{content:"";display:inline-block;width:2px;height:1.05em;margin-left:2px;vertical-align:text-bottom;background:var(--cursive-line);animation:cursive-prompt-blink 1s steps(1) infinite}
.cursive-prompt .cursive-prompt__key{height:20px;padding:0 7px;border-radius:6px;background:transparent;box-shadow:inset 0 0 0 1px var(--cursive-edge);color:inherit;font-size:11px;line-height:20px;opacity:0;pointer-events:auto;transition:opacity .2s}
.cursive-prompt:focus-within .cursive-prompt__key{opacity:1}
.cursive-prompt__tap{display:none}
@media (hover:none){.cursive-prompt .cursive-prompt__key{opacity:1}.cursive-prompt__arrow{display:none}.cursive-prompt__tap{display:inline}}
.cursive-prompt__row{display:flex;align-items:center;gap:6px}
.cursive-prompt__tools{display:flex;flex:1;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.cursive-prompt button{display:inline-flex;flex:none;align-items:center;justify-content:center;gap:6px;margin:0;border:0;font:inherit;cursor:pointer}
.cursive-prompt button:disabled{cursor:default}
.cursive-prompt button:focus-visible{outline:2px solid var(--cursive-line);outline-offset:2px}
.cursive-prompt__round{width:36px;height:36px;padding:0;border-radius:50%;background:transparent;color:var(--cursive-muted);transition:background-color .18s,color .18s,scale .18s}
.cursive-prompt__round:not(:disabled):hover{background:rgba(127,127,127,.16);color:var(--cursive-ink)}
.cursive-prompt__tool{height:32px;padding:0 13px;border-radius:99px;background:transparent;box-shadow:inset 0 0 0 1px var(--cursive-edge);color:var(--cursive-muted);font-size:13px!important;transition:background-color .2s,color .2s,box-shadow .2s,scale .18s}
.cursive-prompt__tool:not(:disabled):hover{color:var(--cursive-ink)}
.cursive-prompt__tool[aria-pressed="true"]{background:color-mix(in srgb,var(--cursive-line) 18%,transparent);box-shadow:inset 0 0 0 1px var(--cursive-line);color:var(--cursive-ink)}
.cursive-prompt__tool:active,.cursive-prompt__round:active,.cursive-prompt__send:not(:disabled):active{scale:.92}
.cursive-prompt__send{position:relative;width:38px;height:38px;padding:0;overflow:hidden;border-radius:50%;background:var(--cursive-ink);color:var(--cursive-bar);transition:opacity .2s,scale .25s cubic-bezier(.3,1.7,.5,1)}
.cursive-prompt__send:disabled{opacity:.28;scale:.9}
.cursive-prompt svg.cursive-prompt__icon{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.cursive-prompt__send[data-flying] svg{animation:cursive-prompt-fly .45s cubic-bezier(.5,0,.3,1)}
.cursive-prompt__stop{width:12px;height:12px;border-radius:3px;background:currentColor}
.cursive-prompt__spin{width:16px;height:16px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:cursive-prompt-spin .8s linear infinite}
.cursive-prompt__files{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:2px 4px 4px;list-style:none}
.cursive-prompt__file{position:relative;display:flex;align-items:center;gap:9px;max-width:220px;margin:0;padding:6px 34px 6px 6px;border-radius:14px;background:rgba(127,127,127,.13);animation:cursive-prompt-in .35s cubic-bezier(.3,1.6,.5,1)}
.cursive-prompt__thumb{display:grid;flex:none;place-items:center;width:36px;height:36px;overflow:hidden;border-radius:9px;background:color-mix(in srgb,var(--cursive-line) 22%,transparent);font-size:10px;font-weight:700;text-transform:uppercase}
.cursive-prompt__thumb img{width:100%;height:100%;object-fit:cover}
.cursive-prompt__name{min-width:0;font-size:12.5px;line-height:1.35}
.cursive-prompt__name span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cursive-prompt__name small{color:var(--cursive-muted)}
.cursive-prompt .cursive-prompt__remove{position:absolute;top:50%;right:6px;width:22px;height:22px;margin-top:-11px;padding:0;border-radius:50%;background:transparent;color:var(--cursive-muted)}
.cursive-prompt__remove:hover{background:rgba(127,127,127,.22);color:var(--cursive-ink)}
.cursive-prompt__drop{position:absolute;z-index:2;inset:6px;display:grid;place-items:center;border:2px dashed var(--cursive-line);border-radius:20px;background:color-mix(in srgb,var(--cursive-bar) 88%,var(--cursive-line));font-weight:600;pointer-events:none}
.cursive-prompt__note{margin:0;padding:0 8px;color:var(--cursive-muted);font-size:12px}
@keyframes cursive-prompt-run{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes cursive-prompt-blink{50%{opacity:0}}
@keyframes cursive-prompt-spin{to{rotate:360deg}}
@keyframes cursive-prompt-in{from{opacity:0;scale:.7}}
@keyframes cursive-prompt-fly{45%{translate:0 -30px;opacity:0}46%{translate:0 30px;opacity:0}}
@media (prefers-reduced-motion:reduce){.cursive-prompt *,.cursive-prompt{animation:none!important;transition:none!important}}
`

function addStyles() {
  if (document.querySelector('style[data-cursive="prompt"]')) return
  const style = document.createElement('style')
  style.dataset.cursive = 'prompt'
  style.textContent = STYLES
  document.head.prepend(style)
}

const sizeOf = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`

function Icon({ d }: { d: string }) {
  return <svg className="cursive-prompt__icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
}

function FileChip({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [picture, setPicture] = useState('')
  useEffect(() => {
    if (!file.type.startsWith('image/')) return undefined
    const url = URL.createObjectURL(file)
    setPicture(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <li className="cursive-prompt__file">
    <span className="cursive-prompt__thumb" aria-hidden="true">
      {picture ? <img src={picture} alt="" /> : file.name.includes('.') ? file.name.split('.').pop()!.slice(0, 4) : 'file'}
    </span>
    <span className="cursive-prompt__name"><span>{file.name}</span><small>{sizeOf(file.size)}</small></span>
    <button type="button" className="cursive-prompt__remove" onClick={onRemove} aria-label={`Remove ${file.name}`}><Icon d="M7 7l10 10M17 7L7 17" /></button>
  </li>
}

/** Types each suggestion out, waits, rubs it out and goes on to the next. */
function useTyping(suggestions: string[], on: boolean) {
  const [state, setState] = useState({ index: 0, length: 0, erasing: false })
  const count = suggestions.length
  const index = count ? state.index % count : 0
  const whole = suggestions[index] || ''
  const [still, setStill] = useState(false)
  useEffect(() => setStill(Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)), [])

  useEffect(() => {
    if (!on || !count || still) return undefined
    const full = state.length >= whole.length
    const wait = !state.erasing && full ? 1900 : state.erasing ? 18 : state.length === 0 ? 320 : 34 + Math.random() * 40
    const timer = window.setTimeout(() => {
      setState((now) => {
        if (!now.erasing) return full ? { ...now, erasing: true } : { ...now, length: now.length + 1 }
        return now.length > 0 ? { ...now, length: Math.max(0, now.length - 2) } : { index: now.index + 1, length: 0, erasing: false }
      })
    }, wait)
    return () => window.clearTimeout(timer)
  }, [on, count, still, state, whole])

  return { whole, shown: still ? whole : whole.slice(0, state.length) }
}

/**
 * The box people type their prompt into: it grows with the words, types out
 * ideas while empty, takes files and tools, and draws a line around itself when
 * in use. Enter sends; Shift and Enter makes a new line.
 */
export const PromptBar = forwardRef<PromptBarHandle, PromptBarProps>(function PromptBar(
  {
    onSubmit, onStop, busy = false, value: given, defaultValue = '', onValueChange, placeholder = 'Ask anything...', suggestions = [],
    tools = [], attachments = true, accept, maxFiles = 6, maxRows = 8, disabled = false, autoFocus, label = 'Message', color = '#4f9dff', className, style,
  },
  ref,
) {
  const [own, setOwn] = useState(defaultValue)
  const value = given ?? own
  const setValue = (next: string) => { setOwn(next); onValueChange?.(next) }
  const [files, setFiles] = useState<File[]>([])
  const [chosen, setChosen] = useState<string[]>([])
  const [pending, setPending] = useState(false)
  const [dragging, setDragging] = useState(0)
  const [flying, setFlying] = useState(false)
  const [note, setNote] = useState('')
  const form = useRef<HTMLFormElement>(null)
  const text = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const line = useRef<SVGRectElement>(null)
  const mounted = useRef(true)

  useImperativeHandle(ref, () => ({ focus: () => text.current?.focus() }), [])
  useBeforePaint(addStyles, [])
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const working = busy || pending
  const empty = !value.trim() && !files.length
  const idea = useTyping(suggestions, !value && !working && !disabled)
  const ghost = suggestions.length > 0 && !value

  // As tall as its words, up to the limit.
  const [width, setWidth] = useState(0)
  useBeforePaint(() => {
    const box = text.current
    if (!box) return
    box.style.height = 'auto'
    const limit = maxRows * 24 + 12
    box.style.height = `${Math.min(box.scrollHeight, limit)}px`
    box.style.overflowY = box.scrollHeight > limit ? 'auto' : 'hidden'
  }, [value, maxRows, width])
  // Measured again when the bar changes width, or first comes into view.
  useEffect(() => {
    if (!form.current || typeof ResizeObserver !== 'function') return undefined
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(form.current)
    return () => observer.disconnect()
  }, [])

  // The drawn line follows the bar's corners, even if you restyle them.
  useEffect(() => {
    if (!form.current) return
    const corner = String(parseFloat(getComputedStyle(form.current).borderTopLeftRadius) || 0)
    line.current?.setAttribute('rx', corner)
    line.current?.setAttribute('ry', corner)
  }, [className, style])

  const add = (list: FileList | File[]) => {
    if (!attachments || disabled) return
    const incoming = Array.from(list)
    if (!incoming.length) return
    setNote(files.length + incoming.length > maxFiles ? `Up to ${maxFiles} files.` : '')
    setFiles((now) => [...now, ...incoming].slice(0, maxFiles))
  }

  const send = (event?: FormEvent) => {
    event?.preventDefault()
    if (empty || working || disabled) return
    const prompt: Prompt = { text: value.trim(), files, tools: chosen }
    const result = onSubmit?.(prompt)
    if (result === false) return
    const typed = value
    setValue('')
    setFiles([])
    setNote('')
    setFlying(true)
    if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
      setPending(true)
      const putBack = () => {
        if (!mounted.current) return
        setValue(typed)
        setFiles(prompt.files)
      }
      ;(result as PromiseLike<unknown>).then(
        (answer) => { if (answer === false) putBack(); if (mounted.current) setPending(false) },
        () => { putBack(); if (mounted.current) setPending(false) },
      )
    }
  }

  const hasFiles = (types: readonly string[]) => attachments && !disabled && Array.from(types).includes('Files')

  return (
    <form
      ref={form}
      className={className ? `cursive-prompt ${className}` : 'cursive-prompt'}
      style={{ '--cursive-line': color, ...style } as CSSProperties}
      data-busy={working || undefined}
      data-disabled={disabled || undefined}
      onSubmit={send}
      onDragEnter={(event) => { if (hasFiles(event.dataTransfer.types)) { event.preventDefault(); setDragging((n) => n + 1) } }}
      onDragOver={(event) => { if (hasFiles(event.dataTransfer.types)) event.preventDefault() }}
      onDragLeave={() => setDragging((n) => Math.max(0, n - 1))}
      onDrop={(event) => {
        if (!hasFiles(event.dataTransfer.types)) return
        event.preventDefault()
        event.stopPropagation()
        setDragging(0)
        add(event.dataTransfer.files)
      }}
      // A click on the bar's empty space goes to the text.
      onClick={(event) => { if (event.target === event.currentTarget) text.current?.focus() }}
    >
      <svg className="cursive-prompt__line" aria-hidden="true" focusable="false"><rect ref={line} x="1" y="1" rx="26" ry="26" pathLength={1} /></svg>
      {files.length > 0 && <ul className="cursive-prompt__files" aria-label="Attached files">
        {files.map((file, index) => <FileChip key={`${index}-${file.name}-${file.size}`} file={file}
          onRemove={() => { setFiles((now) => now.filter((_, at) => at !== index)); setNote(''); text.current?.focus() }} />)}
      </ul>}
      <div className="cursive-prompt__field">
        <textarea
          ref={text}
          className="cursive-prompt__text"
          rows={1}
          value={value}
          disabled={disabled}
          autoFocus={autoFocus}
          aria-label={label}
          placeholder={ghost ? '' : placeholder}
          enterKeyHint="send"
          onChange={(event) => setValue(event.target.value)}
          onPaste={(event) => {
            if (!attachments || !event.clipboardData.files.length) return
            event.preventDefault()
            add(event.clipboardData.files)
          }}
          onKeyDown={(event) => {
            // Letters still being composed, as in Japanese or Chinese, are not sent.
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter' && !event.shiftKey) send(event)
            else if (event.key === 'ArrowRight' && ghost && idea.whole) {
              event.preventDefault()
              setValue(idea.whole)
            }
          }}
        />
        {ghost && <div className="cursive-prompt__ghost">
          <span className="cursive-prompt__typed" aria-hidden="true">{working ? 'Working on it...' : idea.shown}</span>
          {!working && !disabled && <button type="button" className="cursive-prompt__key" tabIndex={-1} aria-label={`Use the suggestion: ${idea.whole}`}
            onClick={() => { setValue(idea.whole); text.current?.focus() }}>
            <span className="cursive-prompt__arrow">→ to use</span><span className="cursive-prompt__tap">Tap to use</span>
          </button>}
        </div>}
      </div>
      <div className="cursive-prompt__row">
        <div className="cursive-prompt__tools">
          {attachments && <>
            <button type="button" className="cursive-prompt__round" disabled={disabled} onClick={() => picker.current?.click()} aria-label="Attach files" title="Attach files"><Icon d="M12 5v14M5 12h14" /></button>
            <input ref={picker} type="file" hidden multiple accept={accept} onChange={(event) => { add(event.target.files || []); event.target.value = '' }} />
          </>}
          {tools.map((tool) => <button key={tool.id} type="button" className="cursive-prompt__tool" disabled={disabled} aria-pressed={chosen.includes(tool.id)}
            onClick={() => setChosen((now) => now.includes(tool.id) ? now.filter((id) => id !== tool.id) : [...now, tool.id])}>
            {tool.icon}{tool.label}
          </button>)}
        </div>
        {working && onStop
          ? <button type="button" className="cursive-prompt__send" onClick={() => { onStop(); setPending(false) }} aria-label="Stop" title="Stop"><span className="cursive-prompt__stop" /></button>
          : <button type="submit" className="cursive-prompt__send" disabled={disabled || (!working && empty)} aria-label={working ? 'Working' : 'Send'} title="Send"
            data-flying={flying || undefined} onAnimationEnd={() => setFlying(false)}>
            {working ? <span className="cursive-prompt__spin" /> : <Icon d="M12 19V5M6 11l6-6 6 6" />}
          </button>}
      </div>
      {note && <p className="cursive-prompt__note" role="status">{note}</p>}
      {dragging > 0 && <div className="cursive-prompt__drop" aria-hidden="true">Drop your files here</div>}
    </form>
  )
})
