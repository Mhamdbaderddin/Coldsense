import { useEffect, useRef } from 'react'

export function ConfirmBox({
  title,
  detail,
  confirmLabel = 'Remove',
  safe = false,
  onConfirm,
  onCancel,
}: {
  title: string
  detail?: string
  confirmLabel?: string
  /** For actions that delete nothing. */
  safe?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const box = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = box.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={box}
      className="confirm"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      onClick={(event) => {
        if (event.target === box.current) {
          onCancel()
        }
      }}
    >
      <div className="confirm-body">
        <h2>{title}</h2>
        {detail ? <p>{detail}</p> : null}
        <div className="row-actions">
          <button type="button" className={safe ? 'button' : 'button button-danger'} onClick={onConfirm}>
            {confirmLabel}
          </button>
          <button type="button" className="button button-quiet" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  )
}
