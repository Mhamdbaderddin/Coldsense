export function Loading({ text = 'Loading...' }: { text?: string }) {
  return (
    <div className="loading-bars" role="status" aria-label={text}>
      <span />
      <span />
    </div>
  )
}

export function ErrorMessage({ text }: { text: string }) {
  if (!text) {
    return null
  }
  return <p className="form-error">{text}</p>
}

export function Empty({ text }: { text: string }) {
  return <p>{text}</p>
}
