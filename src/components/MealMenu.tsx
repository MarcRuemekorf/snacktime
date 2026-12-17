import { Bookmark, Ellipsis, History, Trash2 } from 'lucide-react'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'

export interface MealMenuItem {
  label: string
  icon: 'copy' | 'save' | 'clear'
  disabled?: boolean
  onSelect: () => void
}

const ICONS = { copy: History, save: Bookmark, clear: Trash2 }

/**
 * The "…" button of a meal and its menu. Opening it focuses the first item;
 * the arrow keys move between items; Escape, Tab or tapping outside close it.
 * `onOpenChange` lets the meal's card come forward, so the menu can float
 * over the next card.
 */
export default function MealMenu({
  label,
  items,
  onOpenChange,
}: {
  label: string
  items: MealMenuItem[]
  onOpenChange: (open: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  function toggle(next: boolean, returnFocus = false) {
    setOpen(next)
    onOpenChange(next)
    if (!next && returnFocus) button.current?.focus()
  }

  // Focus the first item that can be chosen, and close on a tap outside.
  // biome-ignore lint/correctness/useExhaustiveDependencies: toggle is recreated each render; only `open` matters
  useEffect(() => {
    if (!open) return
    enabledItems()[0]?.focus()
    const closeOutside = (e: PointerEvent) => {
      const target = e.target as Node
      if (!menu.current?.contains(target) && !button.current?.contains(target)) toggle(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  function enabledItems() {
    return [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)') ?? [])]
  }

  function onKeyDown(e: KeyboardEvent) {
    const list = enabledItems()
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      list[(at + step + list.length) % list.length]?.focus()
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      list[e.key === 'Home' ? 0 : list.length - 1]?.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      toggle(false, true)
    } else if (e.key === 'Tab') {
      toggle(false)
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="meal-icon-button"
        aria-label="Meal options"
        title="Meal options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Ellipsis size="1.25rem" />
      </button>
      {open && (
        <div ref={menu} className="meal-menu" role="menu" aria-label={label} tabIndex={-1} onKeyDown={onKeyDown}>
          {items.map((item) => {
            const Icon = ICONS[item.icon]
            return (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                className={item.icon === 'clear' ? 'meal-menu-danger' : undefined}
                disabled={item.disabled}
                onClick={() => {
                  toggle(false, true)
                  item.onSelect()
                }}
              >
                <Icon size="1.125rem" />
                {item.label}
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
