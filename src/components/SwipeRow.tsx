import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

/** Where an open row rests: shifted by the width of its Remove button. */
const OPEN_AT = -91
/** Let go past this and the row is removed without tapping Remove. */
const REMOVE_AT = -220
/** The furthest a row follows the finger. */
const MAX_DRAG = -358
/** How far a press moves before it counts as a slide (or, mostly up or down, a scroll). */
const SLOP = 8
const MOTION_MS = 200

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Moves the row. Animated for a snap or the slide-out; without, it follows the finger. */
function place(row: HTMLElement | null, transform: string, animated: boolean) {
  if (!row) return
  row.style.transition = animated ? `transform ${MOTION_MS}ms ease-out` : 'none'
  row.style.transform = transform
}

/**
 * A list row that slides left to reveal a red Remove button; a long slide removes it
 * straight away. Tapping it still runs `onClick`. Keyboard and screen-reader users remove
 * through whatever `onClick` opens, since Remove only exists while the row is open.
 */
export default function SwipeRow({
  label,
  removeLabel,
  open,
  onTouch,
  onOpenChange,
  onClick,
  onRemove,
  children,
}: {
  /** The row's accessible name. */
  label: string
  removeLabel: string
  open: boolean
  /** Pressed: the parent closes any other open row. */
  onTouch: () => void
  onOpenChange: (open: boolean) => void
  onClick: () => void
  /** Removes it for real; false (after telling the user why) puts the row back. */
  onRemove: () => Promise<boolean>
  children: ReactNode
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLButtonElement>(null)
  // The press in progress: where it started, and whether it turned into a slide
  const press = useRef<{ id: number; x: number; y: number; from: number; sliding: boolean } | null>(null)
  // Where the row is now, in px. Moved through the ref, not state, so a slide doesn't re-render.
  const x = useRef(0)
  // Set by a slide, so the click that ends it doesn't also open the row
  const slid = useRef(false)
  const hideTimer = useRef<number>(undefined)
  // Remove only exists while it can be seen, so closed rows keep it out of the tab order
  const [revealed, setRevealed] = useState(false)
  const [removing, setRemoving] = useState(false)
  // Also a ref: a quick second tap on Remove comes before the re-render
  const removingNow = useRef(false)

  const snap = useCallback((toOpen: boolean) => {
    const to = toOpen ? OPEN_AT : 0
    const moving = x.current !== to
    x.current = to
    place(rowRef.current, `translateX(${to}px)`, true)
    wrapRef.current?.classList.remove('swipe-row-armed')
    window.clearTimeout(hideTimer.current)
    if (toOpen) setRevealed(true)
    // Drop the button once the row has slid back over it
    else hideTimer.current = window.setTimeout(() => setRevealed(false), moving && !reducedMotion() ? MOTION_MS : 0)
  }, [])

  // Follow `open` when the parent changes it: another row was touched, an edit sheet opened
  useEffect(() => {
    if (!press.current?.sliding && x.current !== (open ? OPEN_AT : 0)) snap(open)
  }, [open, snap])
  useEffect(() => () => window.clearTimeout(hideTimer.current), [])

  async function remove() {
    if (removingNow.current) return
    removingNow.current = true
    setRemoving(true)
    press.current = null
    window.clearTimeout(hideTimer.current)
    // Slide out while the wrapper collapses (CSS), then remove it for real
    place(rowRef.current, 'translateX(-100%)', true)
    await new Promise((done) => window.setTimeout(done, reducedMotion() ? 0 : MOTION_MS))
    if (await onRemove()) return
    // It failed: put it back, closed
    removingNow.current = false
    setRemoving(false)
    snap(false)
    onOpenChange(false)
  }

  function release(pointerId: number, cancelled: boolean) {
    const p = press.current
    if (!p || p.id !== pointerId) return
    press.current = null
    if (!p.sliding) return
    if (cancelled) return snap(open)
    if (x.current < REMOVE_AT) return void remove()
    const toOpen = x.current < OPEN_AT / 2
    snap(toOpen)
    if (toOpen !== open) onOpenChange(toOpen)
  }

  return (
    <div ref={wrapRef} className={removing ? 'swipe-row swipe-row-removing' : 'swipe-row'}>
      {(revealed || removing) && (
        <button type="button" className="swipe-remove" aria-label={removeLabel} onClick={() => void remove()}>
          <span>Remove</span>
        </button>
      )}
      <button
        ref={rowRef}
        type="button"
        className="swipe-row-front"
        aria-label={label}
        onPointerDown={(e) => {
          if (removing || !e.isPrimary || e.button !== 0) return
          onTouch()
          slid.current = false
          press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: x.current, sliding: false }
        }}
        onPointerMove={(e) => {
          const p = press.current
          if (!p || p.id !== e.pointerId) return
          const dx = e.clientX - p.x
          const dy = e.clientY - p.y
          if (!p.sliding) {
            if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return
            // Mostly up or down: a scroll, which the page handles (touch-action: pan-y)
            if (Math.abs(dx) < Math.abs(dy)) {
              press.current = null
              return
            }
            p.sliding = true
            slid.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
            window.clearTimeout(hideTimer.current)
            setRevealed(true)
          }
          x.current = Math.min(0, Math.max(MAX_DRAG, p.from + dx))
          place(rowRef.current, `translateX(${x.current}px)`, false)
          // Past the point where letting go removes it, the pill grows to say so
          wrapRef.current?.classList.toggle('swipe-row-armed', x.current < REMOVE_AT)
        }}
        onPointerUp={(e) => release(e.pointerId, false)}
        onPointerCancel={(e) => release(e.pointerId, true)}
        onClick={() => {
          if (slid.current) {
            slid.current = false
            return
          }
          // Tapping an open row closes it instead
          if (open) onOpenChange(false)
          else onClick()
        }}
      >
        {children}
      </button>
    </div>
  )
}
