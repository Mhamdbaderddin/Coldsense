import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { updatePassword } from '../auth/session'
import { AuthLayout } from '../ui/AuthArt'
import { ErrorMessage } from '../ui/Status'
import { emailLink, supabase } from '../lib/supabase'

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const badLink = emailLink?.kind === 'reset' && emailLink.failed
  const [ready, setReady] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancel = false
    void supabase.auth.getSession().then(({ data }) => {
      if (!cancel && !badLink && data.session) {
        setReady(true)
      }
    })
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancel || badLink) {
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
  }, [badLink])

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
    <AuthLayout
      title="Choose a new password"
      intro={ready ? 'Use at least 6 characters.' : 'Open the reset link from your email to continue.'}
      onSubmit={handleSubmit}
    >

        <ErrorMessage
          text={error || (badLink ? 'This reset link is old or was already used. Ask for a new one.' : '')}
        />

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
            <button type="submit" className="button" disabled={saving}>
              {saving ? 'Saving...' : 'Save password'}
            </button>
          </>
        ) : null}

        <p className="auth-links">
          {ready ? null : <Link to="/forgot-password">Send a new link</Link>}
          <Link to="/login">Back to log in</Link>
        </p>
    </AuthLayout>
  )
}
