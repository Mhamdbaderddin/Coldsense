import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { requestPasswordReset } from '../auth/session'
import { AuthLayout } from '../ui/AuthArt'
import { ErrorMessage } from '../ui/Status'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const result = await requestPasswordReset(email)
    if (!result.ok) {
      setError(result.error)
      setSent(false)
      return
    }
    setError('')
    setSent(true)
  }

  return (
    <AuthLayout
      title="Reset your password"
      intro="Enter your email and we send you a link to choose a new one."
      onSubmit={handleSubmit}
    >

        <ErrorMessage text={error} />
        {sent ? (
          <p className="message message-ok">
            If an account uses that email, a reset link is sent. Check your inbox.
          </p>
        ) : null}

        <label>
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <button type="submit" className="button">Send reset link</button>

        <p className="auth-links">
          <Link to="/login">Back to log in</Link>
        </p>
    </AuthLayout>
  )
}
