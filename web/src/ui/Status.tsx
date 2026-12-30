import type { ReactNode } from 'react'

export function Loading({ text = 'Loading' }: { text?: string }) {
  return (
    <div className="loading" role="status">
      <span className="loading-bar" aria-hidden="true" />
      {text}
    </div>
  )
}

export function ErrorMessage({ text }: { text: string }) {
  if (!text) {
    return null
  }
  return (
    <p className="message message-error" role="alert">
      {text}
    </p>
  )
}

export function Empty({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <p>{text}</p>
      {children}
    </div>
  )
}
