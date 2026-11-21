export function ConfirmBox({
  title,
  confirmLabel = 'Remove',
  onConfirm,
  onCancel,
}: {
  title: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div className="confirm-backdrop" onClick={onCancel}>
      <div
        className="confirm-box"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <p>{title}</p>
        <div className="row-actions">
          <button type="button" onClick={onConfirm}>
            {confirmLabel}
          </button>
          <button type="button" className="button-quiet" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
