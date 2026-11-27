<p align="center">
  <img src="https://api.voai.us/images/IMG-d46125ee7d7dfe4f36b507da4cb06a27" alt="Cursive" width="420">
</p>

# Cursive UI

React interfaces that draw themselves, by VOAI.

## Preview

**[Try them live at voai.us/UI](https://voai.us/UI)**

<table>
<tr>
<td align="center" width="50%">
<a href="#wheelnav"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/wheel.webp" alt="WheelNav in use" width="420"></a><br>
<a href="#wheelnav"><b>WheelNav</b></a>
</td>
<td align="center" width="50%">
<a href="#backgrounds"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/swarm.webp" alt="CursorSwarm in use" width="420"></a><br>
<a href="#backgrounds"><b>CursorSwarm</b></a>
</td>
</tr>
<tr>
<td align="center" width="50%">
<a href="#backgrounds"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/grid.webp" alt="SketchGrid in use" width="420"></a><br>
<a href="#backgrounds"><b>SketchGrid</b></a>
</td>
<td align="center" width="50%">
<a href="#toaster"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/toast.webp" alt="Toaster in use" width="420"></a><br>
<a href="#toaster"><b>Toaster</b></a>
</td>
</tr>
<tr>
<td align="center" width="50%">
<a href="#blobface"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/blob.webp" alt="BlobFace in use" width="420"></a><br>
<a href="#blobface"><b>BlobFace</b></a>
</td>
<td align="center" width="50%">
<a href="#signaturepad"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/sign.webp" alt="SignaturePad in use" width="420"></a><br>
<a href="#signaturepad"><b>SignaturePad</b></a>
</td>
</tr>
<tr>
<td align="center" width="50%">
<a href="#tabs"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/tabs.webp" alt="Tabs in use" width="420"></a><br>
<a href="#tabs"><b>Tabs</b></a>
</td>
<td align="center" width="50%">
<a href="#otpfield"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/otp.webp" alt="OtpField in use" width="420"></a><br>
<a href="#otpfield"><b>OtpField</b></a>
</td>
</tr>
<tr>
<td align="center" width="50%">
<a href="#collaborators"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/collab.webp" alt="Collaborators in use" width="420"></a><br>
<a href="#collaborators"><b>Collaborators</b></a>
</td>
<td align="center" width="50%">
<a href="#field"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/field.webp" alt="Field in use" width="420"></a><br>
<a href="#field"><b>Field</b></a>
</td>
</tr>
<tr>
<td align="center" width="50%">
<a href="#promptbar"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/prompt.webp" alt="PromptBar in use" width="420"></a><br>
<a href="#promptbar"><b>PromptBar</b></a>
</td>
<td align="center" width="50%">
<a href="#drawin"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/drawin.webp" alt="DrawIn in use" width="420"></a><br>
<a href="#drawin"><b>DrawIn</b></a>
</td>
</tr>
<tr>
<td align="center" width="50%">
<a href="#magnetbutton"><img src="https://raw.githubusercontent.com/voai-llc/cursive-ui/main/media/magnet.webp" alt="MagnetButton in use" width="420"></a><br>
<a href="#magnetbutton"><b>MagnetButton</b></a>
</td>
</tr>
</table>

## Install

```sh
npm install cursive-ui
```

Works with React 18 and newer. There is no CSS file to import and there are no
other dependencies.

## Components

| Component | What it is |
|---|---|
| [DrawIn](#drawin) | A pointer draws your content into place |
| [MagnetButton](#magnetbutton) | A button that leans towards the pointer |
| [PromptBar](#promptbar) | A prompt box that types out suggestions |
| [Field](#field) | Text, email and password fields |
| [Collaborators](#collaborators) | Who is here with you |
| [OtpField](#otpfield) | One-time code boxes |
| [Toaster](#toaster) | Short messages that stack |
| [Tabs](#tabs) | Tabs and segmented controls |
| [WheelNav](#wheelnav) | Navigation that spins like a wheel |
| [BlobFace](#blobface) | Two cute eyes in a square |
| [SignaturePad](#signaturepad) | A pad to sign on |
| [SketchGrid and CursorSwarm](#backgrounds) | Animated backgrounds |

## DrawIn

A pointer drags a box around your content and it appears behind it.

```jsx
import { DrawIn } from 'cursive-ui'

export default function Hero() {
  return (
    <DrawIn style={{ display: 'inline-block' }}>
      <h1>Hello</h1>
    </DrawIn>
  )
}
```

Draw several things one after another:

```jsx
<DrawIn mode="each" contentStyle={{ display: 'grid', gap: 16 }}>
  <h2>Title</h2>
  <p>Words.</p>
  <button>Go</button>
</DrawIn>
```

Replay it:

```jsx
const drawing = useRef(null)

<DrawIn ref={drawing}>...</DrawIn>
<button onClick={() => drawing.current.replay()}>Again</button>
```

| Prop | Type | Default | |
|---|---|---|---|
| `mode` | `'whole' \| 'each'` | `'whole'` | One box, or one per child |
| `trigger` | `'view' \| 'mount'` | `'view'` | When scrolled into view, or at once |
| `duration` | number (ms) | `900` | Time to drag out one box |
| `delay` | number (ms) | `0` | Wait before starting |
| `color` | CSS colour | `#4f9dff` | Box colour |
| `cursor` | boolean | `true` | Show the pointer |
| `onDone` | function | | Called when finished |
| `contentClassName`, `contentStyle` | | | The element holding the children |

Other `div` props, such as `className` and `style`, go on the outer element.

- With reduced motion turned on, content appears immediately.
- Content is always in the page, so screen readers and search engines see it.
- In `each` mode, wrap loose text in an element; only elements are drawn one by one.

## MagnetButton

A button that leans toward the pointer and springs back when it leaves.

```jsx
import { MagnetButton } from 'cursive-ui'

<MagnetButton onClick={start}>Get started</MagnetButton>
<MagnetButton outline href="/docs">Read the docs</MagnetButton>
```

| Prop | Type | Default | |
|---|---|---|---|
| `strength` | 0 to 1 | `0.35` | How far toward the pointer it leans |
| `range` | number (px) | `70` | How close the pointer must come |
| `maxShift` | number (px) | `16` | The furthest it moves |
| `outline` | boolean | `false` | Draw a line around it on hover and focus |
| `href`, `target`, `rel` | | | With `href` it is a link |

All other `button` props work, and `ref` gives the element.

- Restyle it with your own `className`. Load your stylesheet as usual; its
  classes override the defaults. Set `--cursive-line` for the outline colour.
- It stays still for touch screens and for reduced motion.

## PromptBar

The box people type their prompt into.

```jsx
import { PromptBar } from 'cursive-ui'

<PromptBar
  suggestions={['Plan a trip to Amman', 'Draw me a logo']}
  tools={[{ id: 'search', label: 'Search' }]}
  onSubmit={async ({ text, files, tools }) => {
    await ask(text, files, tools)
  }}
/>
```

Enter sends and Shift+Enter makes a new line. The right arrow key takes the
suggestion being shown (or tap "Tap to use" on touch screens). Files come from the button, drag and drop, or paste.

| Prop | Type | Default | |
|---|---|---|---|
| `onSubmit` | `({ text, files, tools }) => unknown` | | Return a promise to show it working; `false` or a rejection puts the prompt back |
| `onStop` | function | | Shows a stop button while working |
| `busy` | boolean | `false` | Working, if you track it yourself |
| `value`, `defaultValue`, `onValueChange` | | | The text |
| `placeholder` | string | `Ask anything...` | Used without suggestions |
| `suggestions` | string[] | `[]` | Ideas typed out while empty |
| `tools` | `{ id, label, icon? }[]` | `[]` | Switches under the text |
| `attachments` | boolean | `true` | Allow files |
| `accept`, `maxFiles` | | any, `6` | Which files, how many |
| `maxRows` | number | `8` | Lines before it scrolls |
| `disabled`, `autoFocus`, `label` | | | |
| `color` | CSS colour | `#4f9dff` | The drawn line and switched-on tools |

Restyle it through `className` and the variables `--cursive-bar`,
`--cursive-ink`, `--cursive-muted` and `--cursive-edge`.

## Field

A text, email or password field.

```jsx
import { Field } from 'cursive-ui'

<form onSubmit={signUp}>
  <Field label="Email" type="email" name="email" autoComplete="email" required />
  <Field label="Password" type="password" name="password" autoComplete="new-password"
    minLength={8} strength required />
  <button>Create account</button>
</form>
```

- The label sits inside and rises as you type; a line draws around the field.
- It checks itself after you leave it, or when its form is sent, and draws a tick
  when all is well. An invalid field stops the form from sending.
- Email: suggests a fix for mistyped domains such as `gmial.com`.
- Password: show or hide, a Caps Lock warning, and an optional strength meter.
  The meter is a rough guide, so check passwords on your server too.

| Prop | Type | Default | |
|---|---|---|---|
| `label` | string | required | |
| `hint` | node | | Help under the field |
| `error` | string | | A problem to show, such as from your server |
| `validate` | `(value) => string \| undefined` | | Your own rule. Define it outside the component, or memoise it |
| `clearable` | boolean | `false` | A button that empties it |
| `strength` | boolean | `false` | Strength meter for passwords |
| `color` | CSS colour | `#4f9dff` | The drawn line |

All other `input` props work, and `ref` gives the input. Restyle it through
`className` and the variables `--cursive-field`, `--cursive-ink`,
`--cursive-muted`, `--cursive-edge`, `--cursive-bad` and `--cursive-good`.

## Collaborators

Who is here with you: a stack of faces that opens into a list.

```jsx
import { Collaborators } from 'cursive-ui'

const [following, setFollowing] = useState(null)

<Collaborators
  people={[
    { id: 'mia', name: 'Mia', note: 'Editing the header' },
    { id: 'omar', name: 'Omar', typing: true },
  ]}
  following={following}
  onFollow={setFollowing}
  onInvite={copyInviteLink}
/>
```

| Prop | Type | Default | |
|---|---|---|---|
| `people` | `{ id, name, image?, colors?, note?, status?, typing? }[]` | required | `status`: `active`, `idle` or `away` |
| `max` | number | `3` | Faces shown while closed |
| `size` | number (px) | `32` | Size of a face |
| `align` | `start`, `center`, `end` | `start` | Which edge stays put as it opens |
| `width` | number (px) | `280` | Width of the open list |
| `open`, `defaultOpen`, `onOpenChange` | | | Control it yourself |
| `following`, `onFollow` | id, `(id \| null) => void` | | Follow buttons |
| `onInvite`, `inviteLabel` | function, string | | An invite button |
| `title` | string | `Here now` | |

The list opens over the content below. A box with hidden overflow around it will
cut the list off. Restyle it with `--cursive-surface`, `--cursive-ink`,
`--cursive-muted` and `--cursive-edge`.

## OtpField

A field for one-time codes.

```jsx
import { OtpField } from 'cursive-ui'

<OtpField
  label="Enter the code we sent you"
  group={3}
  onComplete={async (code) => {
    const reply = await fetch('/verify', { method: 'POST', body: code })
    return reply.ok
  }}
/>
```

- A line draws around the box you are on. Pasted and auto-filled codes spread
  across the boxes, spaces and dashes removed.
- `onComplete` runs quietly in the background. `true` draws the boxes together
  into one green pill showing the success word, with a wave around it; `false` shakes
  them red and empties them. Returning nothing shows neither.
- It is one real `input` underneath, so it works in forms and with
  `autocomplete="one-time-code"`.
- Always check codes, and limit attempts, on your server.

| Prop | Type | Default | |
|---|---|---|---|
| `length` | number | `6` | Characters in the code |
| `mode` | `digits`, `letters` | `digits` | `letters` allows digits too |
| `value`, `defaultValue`, `onChange` | string, `(code) => void` | | Control it yourself |
| `onComplete` | `(code) => boolean \| void \| Promise` | | Called when every box is full |
| `error` | string | | A problem to show, such as from your server |
| `mask` | boolean | `false` | Dots instead of characters |
| `group` | number | `0` | A dash after every this many boxes |
| `label` | string | | Text above the boxes |
| `successText`, `errorText` | string | | The word in the pill, and the message under the boxes |
| `checkingText` | string | empty | A message while checking, if you want one |
| `color` | CSS colour | `#4f9dff` | The drawn line |

Other `input` props work, and `ref` gives the input. Restyle it with the same
variables as `Field`.

## Toaster

Short messages that stack in a corner.

```jsx
import { Toaster, toast } from 'cursive-ui'

// once, near the root
<Toaster position="bottom-right" />

// anywhere
toast.success('Changes saved')
toast('Message archived', { action: { label: 'Undo', onClick: restore } })
toast.promise(upload(file), {
  loading: 'Uploading...',
  success: 'Uploaded',
  error: 'Upload failed',
})
```

- Toasts stack like cards and open out when pointed at or focused. Their clocks
  wait while open, and while the browser tab is hidden.
- Swipe one sideways, press its button, or press Escape on it to close it.
- Success and error icons draw themselves.

| `Toaster` prop | Type | Default | |
|---|---|---|---|
| `position` | `top-` or `bottom-` with `left`, `center`, `right` | `bottom-right` | |
| `duration` | number (ms) | `4000` | How long each stays |
| `visible` | number | `3` | How many are seen at once |
| `contained` | boolean | `false` | Stay inside the nearest positioned parent |
| `store` | from `createToasts()` | shared | A separate list |

`toast(title, options)` returns an id. Options: `id`, `type`, `description`,
`duration`, `action`. Also `toast.success`, `.error`, `.loading`, `.promise` and
`.dismiss(id?)`. A modal `dialog` covers the page, so put a `Toaster` with its
own store inside it if you need toasts there. Restyle with `--cursive-surface`,
`--cursive-ink`, `--cursive-muted`, `--cursive-edge`, `--cursive-good`,
`--cursive-bad` and `--cursive-line`.

## Tabs

Tabs, or a segmented control, with a marker that stretches to the new choice.

```jsx
import { Tabs } from 'cursive-ui'

<Tabs aria-label="Billing" defaultValue="month" onChange={setPlan}
  items={[
    { id: 'month', label: 'Monthly' },
    { id: 'year', label: 'Yearly', badge: '-20%' },
  ]} />
```

- Click, use the arrow keys, or drag the marker.
- Give items `content` and they become real tabs with panels; without it they are
  a group of radio buttons.
- Too many to fit? The row scrolls.

| Prop | Type | Default | |
|---|---|---|---|
| `items` | `{ id, label, icon?, badge?, disabled?, content? }[]` | required | |
| `value`, `defaultValue`, `onChange` | id, `(id) => void` | first | |
| `variant` | `pill`, `line` | `pill` | |
| `stretch` | boolean | `false` | Share the full width |
| `color` | CSS colour | `#f2f2f2` | The marker. Set `--cursive-on` for the text on a pill |

Restyle with `--cursive-surface`, `--cursive-ink`, `--cursive-muted` and
`--cursive-edge`.

## WheelNav

Navigation as a wheel: the current item in the middle with one on each side.
Point at it and a glass pill opens to show more.

```jsx
import { WheelNav } from 'cursive-ui'

<WheelNav aria-label="Main" value="docs" items={[
  { id: 'home', label: 'Home', href: '/' },
  { id: 'docs', label: 'Docs', href: '/docs' },
  { id: 'blog', label: 'Blog', href: '/blog' },
  { id: 'about', label: 'About', href: '/about' },
]} />
```

- Scroll over it or swipe it: it glides freely, further the harder you go, and
  comes to rest on an item. The page does not scroll.
- Click an item to choose it. The arrow keys move along, and Escape closes it.
- Items with `href` are links; without it they are buttons.
- It is as wide as three places and opens over its neighbours, so nothing moves.
  To centre it in a header, position it with your own class.
- It is made for dark backgrounds. Use three items or more; five or more fill it.

| Prop | Type | Default | |
|---|---|---|---|
| `items` | `{ id, label, icon?, href?, target?, rel? }[]` | required | |
| `value`, `defaultValue` | id | first | The item that rests in the middle |
| `onChange` | `(id, event) => void` | | Call `event.preventDefault()` to route a link yourself |
| `itemWidth` | number (px) | `80` to `102` | Width of one place |
| `color` | CSS colour | faint white | Behind the middle place |

Restyle with `--cursive-slot`, `--cursive-surface`, `--cursive-ink`,
`--cursive-edge` and `--cursive-line`. Other `nav` props are passed on.

## BlobFace

Two cute eyes in a soft square, for an assistant, an empty state or a mascot.

```jsx
import { BlobFace } from 'cursive-ui'

<BlobFace size={200} />
<BlobFace mood="sad" />
<BlobFace talking={isSpeaking} />
```

- Left alone with no `mood`, it is just two eyes that follow the pointer and
  blink. A small mouth pops out when it is pointed at, and it dozes off when
  nothing happens.
- Press it and it squishes with joy.

| Prop | Type | Default | |
|---|---|---|---|
| `size` | number (px) | `200` | |
| `mood` | `idle`, `happy`, `surprised`, `sad`, `sleepy`, `joy` | automatic | Hold one expression |
| `talking` | boolean | `false` | Moves the mouth |
| `follow` | boolean | `true` | Eyes follow the pointer |
| `sleepAfter` | number (ms) | `9000` | `0` never sleeps |
| `color` | CSS colour | `#262626` | The square |
| `ink` | CSS colour | `#fff` | The eyes and mouth |
| `label` | string | `A cute face` | For screen readers |

Other `button` props work.

## SignaturePad

A pad to sign on, with ink that behaves like ink.

```jsx
import { SignaturePad } from 'cursive-ui'

const pad = useRef(null)

<SignaturePad ref={pad} onChange={setSignature} />

const picture = await pad.current.toDataURL({ background: '#fff' })
```

- Quick strokes thin out and slow ones swell; a pressure pen sets the width.
- Undo a stroke, replay the whole signature as a pen draws it, or clear it.
- Drawing needs a pointer. Offer another way to sign, such as typing a name, to
  people who cannot draw.

| Prop | Type | Default | |
|---|---|---|---|
| `height` | number (px) | `200` | The width fills the space |
| `penSize` | number | `3.2` | |
| `color` | CSS colour | `#f2f2f2` | Ink on screen |
| `placeholder` | string | `Sign here` | |
| `defaultValue`, `onChange` | `Signature`, `(signature \| null) => void` | | Save and restore |
| `name` | string | | A hidden input holding the SVG |
| `disabled` | boolean | `false` | |
| `controls` | boolean | `true` | The three buttons |

The `ref` gives `clear`, `undo`, `replay`, `isEmpty`, `value`, `toSVG` and
`toDataURL`. Exports are cropped to the ink and dark unless you pass a `color`.
Restyle with `--cursive-surface`, `--cursive-ink`, `--cursive-muted`,
`--cursive-edge` and `--cursive-line`.

## Backgrounds

Animated backgrounds wrap your content and fill their own box, so give them a
size. They rest while off screen and show one still picture for reduced motion.

```jsx
import { SketchGrid, CursorSwarm } from 'cursive-ui'

<SketchGrid style={{ minHeight: 400 }}>
  <h1>Hello</h1>
</SketchGrid>

<CursorSwarm count={8} style={{ minHeight: 400 }}>
  <h1>Made together</h1>
</CursorSwarm>
```

| `SketchGrid` | Default | |
|---|---|---|
| `cell` | `44` | Size of one square, in pixels |
| `color` | `#4f9dff` | Lit squares and drawing pointers |
| `lineColor` | faint white | Grid lines |
| `speed` | `1` | How fast it moves |
| `glow` | `220` | Reach of the light around the mouse, `0` for none |
| `warp` | `9` | How far lines bend away from the mouse |
| `guide` | `true` | A wandering cursor while your mouse is away |

Click or tap to send a wave across the grid.

| `CursorSwarm` | Default | |
|---|---|---|
| `count` | `5` | How many cursors |
| `colors` | six colours | Used in turn |
| `names` | six names | Shown by each cursor, `[]` for none |
| `speed` | `1` | How fast they work |
| `opacity` | `0.8` | How strongly their work shows |
| `clearCenter` | `true` | Keeps the middle free for your words |

### Building something in particular

Give `CursorSwarm` a `blueprint` and the cursors build it piece by piece, hold
it, clear it and start again. List containers before what goes inside them.

```jsx
const page = ({ width }) => [
  { kind: 'panel', x: 24, y: 24, w: width - 48, h: 56 },
  { kind: 'profile', x: 34, y: 32, w: 150, h: 40 },
  { kind: 'button', x: width - 150, y: 32, w: 116, h: 40 },
  { kind: 'image', x: 24, y: 100, w: 260, h: 150 },
]

<CursorSwarm blueprint={page} style={{ minHeight: 400 }} />
```

Kinds: `panel`, `profile`, `button`, `field`, `toggle`, `chart`, `card`, `image`
and `lines`. Define the function outside your component, or memoise it.

Click or tap to ask the nearest cursor to build there.

Both accept other `div` props, and `ref` gives the element.

## Licence

[MIT](./LICENSE), © 2026 VOAI.
