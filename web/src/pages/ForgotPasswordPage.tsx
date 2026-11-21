import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { requestPasswordReset } from '../auth/session'
import { Brand } from '../ui/Brand'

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
    <main className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <Brand />
        <h1>Reset password</h1>
        <p className="subtitle">
          Enter your email. Practice mode does not send a real email.
        </p>

        {error ? <p className="form-error">{error}</p> : null}
        {sent ? (
          <p className="form-success">
            This practice database does not email a reset link. Use the password you chose when you
            registered.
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

        <button type="submit">Send reset link</button>

        <p className="auth-links">
          <Link to="/login">Back to log in</Link>
        </p>
      </form>
    </main>
  )
}
