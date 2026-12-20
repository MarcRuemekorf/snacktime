import { useCallback, useEffect, useState } from 'react'

/** Tiny "Added!" message at the bottom of the screen that fades after 2.5 s. Green with `success`. */
export function useToast() {
  const [message, setMessage] = useState<{ text: string; success: boolean } | null>(null)

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), 2500)
    return () => clearTimeout(timer)
  }, [message])

  const show = useCallback((text: string, { success = false } = {}) => setMessage({ text, success }), [])
  const element = message ? (
    <div ref={showPopover} popover="manual" className={`toast ${message.success ? 'toast-success' : ''}`} role="status">
      {message.text}
    </div>
  ) : null
  return [element, show] as const
}

/**
 * Show a toast as a popover as soon as it's on the page (also when a page swaps
 * and it mounts anew). A popover sits in the top layer, so the message also shows
 * over an open sheet, such as an error while saving from it; a z-index can't get
 * above a modal dialog.
 */
function showPopover(element: HTMLElement | null) {
  if (element && !element.matches(':popover-open')) element.showPopover()
}
