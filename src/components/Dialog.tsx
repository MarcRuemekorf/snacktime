import { type MouseEvent, type ReactNode, type SyntheticEvent, useLayoutEffect, useRef, useState } from 'react'

/**
 * The base for every popup, built on the browser's own <dialog>.
 * Opened with showModal(), so the browser:
 *   - makes the page behind inert (no tabbing or screen-reader swiping into it)
 *   - closes it on Escape (we route that through onClose, so React stays in charge)
 * On top of that we move focus in on open and give it back to the opener on close.
 *
 * Put `data-autofocus` on the element that should get focus first. React's
 * autoFocus doesn't work here: it fires while the dialog is still closed.
 */
export default function Dialog({
  className,
  role = 'dialog',
  labelledBy,
  describedBy,
  onClose,
  children,
}: {
  className: string
  role?: 'dialog' | 'alertdialog'
  labelledBy: string
  describedBy?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  // Remembered during the first render, before anything inside takes focus.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  const pressStartedOnBackdrop = useRef(false)

  // useLayoutEffect: its cleanup runs while the <dialog> is still in the page,
  // so close() can hand focus back properly.
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      dialog.close()
      opener?.focus()
    }
  }, [opener])

  // A phone keyboard only shrinks the visual viewport: the layout viewport (and so
  // this full-screen dialog) keeps its height, and the bottom of the sheet ends up
  // behind the keyboard. Fit the dialog to the visible area instead. Written straight
  // to the element, not React state, so viewport events don't re-render the popup.
  // Without visualViewport (old browsers) the CSS falls back to the full screen.
  useLayoutEffect(() => {
    const dialog = ref.current
    const viewport = window.visualViewport
    if (!dialog || !viewport) return

    const fit = () => {
      dialog.style.setProperty('--vv-top', `${viewport.offsetTop}px`)
      dialog.style.setProperty('--vv-height', `${viewport.height}px`)
    }
    // When the keyboard opens the sheet shrinks: keep the field being typed in visible.
    const fitAndKeepFocusInView = () => {
      fit()
      const focused = document.activeElement
      if (focused instanceof HTMLElement && dialog.contains(focused)) scrollIntoBox(focused, dialog)
    }

    fit()
    viewport.addEventListener('resize', fitAndKeepFocusInView)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fitAndKeepFocusInView)
      viewport.removeEventListener('scroll', fit)
    }
  }, [])

  function handleCancel(event: SyntheticEvent) {
    event.preventDefault() // Escape: don't let the browser close it behind React's back
    onClose()
  }

  // Close only when the press both starts and ends on the dark area, so
  // selecting text in an input and releasing outside doesn't close it.
  function handleClick(event: MouseEvent) {
    if (pressStartedOnBackdrop.current && event.target === event.currentTarget) onClose()
  }

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard way to close is Escape (onCancel); the click only handles taps on the dark backdrop
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      role={role === 'alertdialog' ? 'alertdialog' : undefined}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={handleCancel}
      onPointerDown={(e) => (pressStartedOnBackdrop.current = e.target === e.currentTarget)}
      onClick={handleClick}
    >
      {children}
    </dialog>
  )
}

/**
 * Scroll the nearest scrolling box inside the dialog (such as .sheet-body) just far
 * enough to show `element`. Not element.scrollIntoView(): that also scrolls the page
 * behind the popup, which would have moved when the popup closes.
 */
function scrollIntoBox(element: HTMLElement, dialog: HTMLElement) {
  let box = element.parentElement
  while (box && box !== dialog && box.scrollHeight <= box.clientHeight) box = box.parentElement
  if (!box || box === dialog) return
  const boxRect = box.getBoundingClientRect()
  const rect = element.getBoundingClientRect()
  if (rect.top < boxRect.top) box.scrollTop -= boxRect.top - rect.top
  else if (rect.bottom > boxRect.bottom) box.scrollTop += rect.bottom - boxRect.bottom
}
