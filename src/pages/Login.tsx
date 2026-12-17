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
          <BrandMark />
          snacktime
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

/** The app icon's three bars, cut out of a black tile so the card shows through. */
function BrandMark() {
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" fillRule="evenodd">
      <path d="M50 0H150A50 50 0 0 1 200 50V150A50 50 0 0 1 150 200H50A50 50 0 0 1 0 150V50A50 50 0 0 1 50 0ZM91.75 52.75H141.25A12.75 12.75 0 0 1 141.25 78.25H91.75A12.75 12.75 0 0 1 91.75 52.75ZM58.75 87.25H141.25A12.75 12.75 0 0 1 141.25 112.75H58.75A12.75 12.75 0 0 1 58.75 87.25ZM58.75 121.75H108.25A12.75 12.75 0 0 1 108.25 147.25H58.75A12.75 12.75 0 0 1 58.75 121.75Z" />
    </svg>
  )
}
