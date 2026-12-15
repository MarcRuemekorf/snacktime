import { useCallback, useEffect, useState } from 'react'
import { HashRouter, NavLink, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { isConfigured, supabase } from './lib/supabase'
import { getProfile } from './lib/api'
import type { Profile } from './lib/types'
import { ProfileContext } from './lib/profileContext'
import Login from './pages/Login'
import Diary from './pages/Diary'
import AddFood from './pages/AddFood'
import SavedMeals from './pages/SavedMeals'
import Settings from './pages/Settings'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [profile, setProfile] = useState<Profile | null>(null)

  // Keep track of whether someone is signed in.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setCheckingSession(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => setSession(newSession))
    return () => data.subscription.unsubscribe()
  }, [])

  const reloadProfile = useCallback(async () => {
    setProfile(await getProfile())
  }, [])

  // Load the profile (daily targets) once signed in.
  const userId = session?.user.id
  useEffect(() => {
    if (userId) reloadProfile().catch(console.error)
    else setProfile(null)
  }, [userId, reloadProfile])

  if (!isConfigured) return <NotConfigured />
  if (checkingSession) return null
  if (!session) return <Login />
  if (!profile) return <div className="center muted">Loading…</div>

  return (
    <ProfileContext.Provider value={{ profile, reloadProfile }}>
      {/* HashRouter (#/path) works on any static host without extra config. */}
      <HashRouter>
        <main className="app">
          <Routes>
            <Route path="/" element={<Diary />} />
            {/* No meal = the diary's "Log with AI" button; you pick one on the page. */}
            <Route path="/add/:meal?" element={<AddFood />} />
            <Route path="/meals" element={<SavedMeals />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
        <nav className="tabbar" aria-label="Main">
          <NavLink to="/" end>
            Log
          </NavLink>
          <NavLink to="/meals">Meals</NavLink>
          <NavLink to="/settings">Settings</NavLink>
        </nav>
      </HashRouter>
    </ProfileContext.Provider>
  )
}

function NotConfigured() {
  return (
    <div className="center">
      <div className="card">
        <h1>Almost there</h1>
        <p>
          Copy <code>.env.example</code> to <code>.env.local</code>, fill in your Supabase URL and key, and restart{' '}
          <code>npm run dev</code>.
        </p>
      </div>
    </div>
  )
}
