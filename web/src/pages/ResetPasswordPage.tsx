import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { updatePassword } from '../auth/session'
import { Brand } from '../ui/Brand'
import { supabase } from '../lib/supabase'

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [ready, setReady] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancel = false
    void supabase.auth.getSession().then(({ data }) => {
      if (!cancel && data.session) {
        setReady(true)
      }
    })
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancel) {
        return
      }
      if (event === 'PASSWORD_RECOVERY' || session) {
        setReady(true)
      }
    })
    return () => {
      cancel = true
      data.subscription.unsubscribe()
    }
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    const result = await updatePassword(password, confirmPassword)
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    await supabase.auth.signOut()
    navigate('/login', {
      replace: true,
      state: { notice: 'Password updated. Log in with the new password.' },
    })
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <Brand />
        <h1>Choose a new password</h1>
        <p className="subtitle">
          {ready
            ? 'Enter a new password for this account.'
            : 'Open the reset link from your email to continue.'}
        </p>

        {error ? <p className="form-error">{error}</p> : null}

        {ready ? (
          <>
            <label>
              New password
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label>
              Confirm password
              <input
                type="password"
                name="confirmPassword"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save password'}
            </button>
          </>
        ) : null}

        <p className="auth-links">
          <Link to="/login">Back to log in</Link>
        </p>
      </form>
    </main>
  )
}
