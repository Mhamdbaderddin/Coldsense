import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { REMOVED_ACCOUNT, login, useSession } from '../auth/session'
import { AuthLayout } from '../ui/AuthArt'
import { ErrorMessage } from '../ui/Status'
import { emailLink } from '../lib/supabase'

const OLD_LINK =
  'This email link is old or was already used. If you confirmed your email before, log in here.'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const notice = String((location.state as { notice?: string } | null)?.notice ?? '')
  const { removed } = useSession()
  const oldLink = !notice && emailLink?.kind === 'confirm' && emailLink.failed ? OLD_LINK : ''
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setWorking(true)
    const result = await login(email, password)
    setWorking(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    navigate('/', { replace: true })
  }

  return (
    <AuthLayout
      title="Log in"
      intro="Owners, warehouse staff and drivers all log in here."
      onSubmit={handleSubmit}
    >

        {notice ? <p className="message message-ok">{notice}</p> : null}
        <ErrorMessage text={removed ? REMOVED_ACCOUNT : error || oldLink} />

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

        <button type="submit" className="button" disabled={working}>
          {working ? 'Logging in' : 'Log in'}
        </button>

        <p className="auth-links">
          <Link to="/forgot-password">I forgot my password</Link>
          <Link to="/register">Create an owner account</Link>
        </p>
    </AuthLayout>
  )
}
