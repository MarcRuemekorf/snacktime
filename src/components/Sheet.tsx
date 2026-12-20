import { X } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import Dialog from './Dialog'

/** A panel that slides up from the bottom of the screen. Tap outside or press Escape to close. */
export default function Sheet({
  eyebrow,
  title,
  badge,
  subtitle,
  onClose,
  children,
  tall = false,
}: {
  /** A small label above the title, such as "Edit log". */
  eyebrow?: string
  title: string
  badge?: string | null
  subtitle?: ReactNode
  onClose: () => void
  children: ReactNode
  tall?: boolean
}) {
  const id = useId()

  return (
    <Dialog
      className="sheet-dialog"
      labelledBy={`${id}-title`}
      describedBy={subtitle ? `${id}-subtitle` : undefined}
      onClose={onClose}
    >
      <div className={`sheet ${tall ? 'sheet-tall' : ''}`}>
        <div className="sheet-grabber" aria-hidden="true" />
        <header className="sheet-header">
          <div className="sheet-heading">
            {eyebrow && <span className="sheet-eyebrow eyebrow">{eyebrow}</span>}
            <div className="sheet-title">
              <h2 id={`${id}-title`}>{title}</h2>
              {badge && <span className="pill">{badge}</span>}
            </div>
            {subtitle && (
              <span id={`${id}-subtitle`} className="sheet-subtitle">
                {subtitle}
              </span>
            )}
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </Dialog>
  )
}
