import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { register } from '../auth/session'
import { publicUrl } from '../lib/publicUrl'
import { AuthArt } from '../ui/AuthArt'
import { Brand } from '../ui/Brand'

export function RegisterPage() {
  const navigate = useNavigate()
  const [companyName, setCompanyName] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const result = await register({
      companyName,
      name,
      email,
      password,
      confirmPassword,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    if ('needsConfirm' in result && result.needsConfirm) {
      navigate('/login', {
        replace: true,
        state: { notice: 'Account created. Confirm the email, then log in.' },
      })
      return
    }
    navigate('/', { replace: true })
  }

  return (
    <main className="auth-page">
      <AuthArt>
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <img className="cold-box emoji-pop" src={publicUrl('emoji/ice.png')} alt="" />
        <Brand />
        <h1>Create owner account</h1>
        <p className="subtitle">
          Register your company. Driver and staff accounts are added later by
          the owner.
        </p>

        {error ? <p className="form-error">{error}</p> : null}

        <label>
          Company name
          <input
            type="text"
            name="companyName"
            autoComplete="organization"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
          />
        </label>

        <label>
          Owner name
          <input
            type="text"
            name="name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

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

        <button type="submit">Create account</button>

        <p className="auth-links">
          <Link to="/login">Already have an account? Log in</Link>
        </p>
      </form>
      </AuthArt>
    </main>
  )
}
