import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { REMOVED_ACCOUNT, login, useSession } from '../auth/session'
import { AuthArt } from '../ui/AuthArt'
import { Brand } from '../ui/Brand'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const justRegistered = Boolean(
    (location.state as { registered?: boolean } | null)?.registered,
  )
  const { removed } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const result = await login(email, password)
    if (!result.ok) {
      setError(result.error)
      return
    }
    navigate('/', { replace: true })
  }

  return (
    <main className="auth-page">
      <AuthArt>
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <img className="cold-box emoji-pop" src="/emoji/ice.png" alt="" />
        <Brand />
        <h1>Log in</h1>
        <p className="subtitle">Staff, drivers, and the owner use this same page.</p>

        {justRegistered ? (
          <p className="form-success">Account created. You can log in now.</p>
        ) : null}
        {removed ? <p className="form-error">{REMOVED_ACCOUNT}</p> : null}
        {!removed && error ? <p className="form-error">{error}</p> : null}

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

        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <button type="submit">Log in</button>

        <p className="auth-links">
          <Link to="/forgot-password">Forgot password?</Link>
          <Link to="/register">Create an owner account</Link>
        </p>
      </form>
      </AuthArt>
    </main>
  )
}
