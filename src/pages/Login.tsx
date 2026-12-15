import { type FormEvent, useState } from 'react'
import { supabase } from '../lib/supabase'

// Email + password on purpose: on iPhone, a home-screen app has its own storage,
// separate from Safari. A "magic link" email would log you in to Safari instead
// of the app.
//
// There's no sign-up form: accounts are created in the Supabase dashboard,
// so nobody else can register.
export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError(error.message)
    setBusy(false)
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <h1 className="wordmark">
          Snack
          <br />
          time<span>.</span>
        </h1>
        <form className="login" onSubmit={handleSubmit}>
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
