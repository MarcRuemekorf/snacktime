import { useCallback, useId, useState } from 'react'
import Dialog from './Dialog'

interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel: string
}

/**
 * Our own "Are you sure?", instead of the browser's confirm().
 * Use it like useToast:  const [confirmDialog, confirm] = useConfirm()
 *                        if (!(await confirm({ ... }))) return
 */
export function useConfirm() {
  const [request, setRequest] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null)

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setRequest({ ...options, resolve })),
    [],
  )

  function answer(ok: boolean) {
    request?.resolve(ok)
    setRequest(null)
  }

  const element = request ? <ConfirmDialog {...request} onAnswer={answer} /> : null
  return [element, confirm] as const
}

/**
 * A small card above the bottom of the screen. Escape and tapping outside
 * mean "Cancel", and Cancel gets focus first: the safe choice for a delete.
 */
function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onAnswer,
}: ConfirmOptions & { onAnswer: (ok: boolean) => void }) {
  const id = useId()

  return (
    <Dialog
      className="confirm-dialog"
      role="alertdialog"
      labelledBy={`${id}-title`}
      describedBy={message ? `${id}-message` : undefined}
      onClose={() => onAnswer(false)}
    >
      <div className="confirm">
        <h2 id={`${id}-title`}>{title}</h2>
        {message && <p id={`${id}-message`}>{message}</p>}
        <button type="button" className="primary danger-fill" onClick={() => onAnswer(true)}>
          {confirmLabel}
        </button>
        <button type="button" className="secondary" onClick={() => onAnswer(false)} data-autofocus>
          Cancel
        </button>
      </div>
    </Dialog>
  )
}
