import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { register } from '../auth/session'
import { AuthLayout } from '../ui/AuthArt'
import { ErrorMessage } from '../ui/Status'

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
        state: { notice: 'Account created. Open the link in your email and you go straight in.' },
      })
      return
    }
    navigate('/', { replace: true })
  }

  return (
    <AuthLayout
      title="Create your company"
      intro="You become the owner. You add drivers and warehouse staff after this."
      onSubmit={handleSubmit}
    >

        <ErrorMessage text={error} />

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

        <button type="submit" className="button">Create account</button>

        <p className="auth-links">
          <Link to="/login">Already have an account? Log in</Link>
        </p>
    </AuthLayout>
  )
}
