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
    <div className={`toast ${message.success ? 'toast-success' : ''}`} role="status">
      {message.text}
    </div>
  ) : null
  return [element, show] as const
}
