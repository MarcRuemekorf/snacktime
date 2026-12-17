import { Check } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

export interface Added {
  /** "Added to breakfast" */
  title: string
  /** "Havermout · 60 g · 223 kcal" */
  detail: string
  undo: () => void
}

/**
 * The bar at the bottom after adding food: what was added, and Undo. It stays
 * 5 s, longer than the plain toast, so there's time to reach the button.
 * A new one replaces the last; only the latest can be undone.
 */
export function useAddedToast() {
  const [added, setAdded] = useState<(Added & { key: number }) | null>(null)

  useEffect(() => {
    if (!added) return
    const timer = setTimeout(() => setAdded(null), 5000)
    return () => clearTimeout(timer)
  }, [added])

  // The key restarts the timer when the same food is added twice in a row.
  const show = useCallback((next: Added | null) => setAdded(next && { ...next, key: Date.now() }), [])
  const element = added ? (
    <div className="added-toast" role="status" key={added.key}>
      <span className="added-toast-check" aria-hidden="true">
        <Check size="1rem" strokeWidth={3} />
      </span>
      <span className="added-toast-text">
        <strong>{added.title}</strong>
        <span>{added.detail}</span>
      </span>
      <button
        type="button"
        onClick={() => {
          setAdded(null)
          added.undo()
        }}
      >
        Undo
      </button>
    </div>
  ) : null
  return [element, show] as const
}
