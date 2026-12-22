import type { Session } from '@supabase/supabase-js'
import { Bookmark, ChartNoAxesColumn, SlidersHorizontal, TextAlignStart } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { getProfile } from './lib/api'
import { ProfileContext } from './lib/profileContext'
import { isConfigured, supabase } from './lib/supabase'
import type { Profile } from './lib/types'
import AddFood from './pages/AddFood'
import Calculator from './pages/Calculator'
import Diary from './pages/Diary'
import Login from './pages/Login'
import MyFoods from './pages/MyFoods'
import SavedMeals from './pages/SavedMeals'
import Settings from './pages/Settings'
import Stats from './pages/Stats'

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
        <Screens />
      </HashRouter>
    </ProfileContext.Provider>
  )
}

/** The pages, and the tab bar on all but "Add food", the food form and the calculator, which have their own back button. */
function Screens() {
  const { pathname, search } = useLocation()
  // The food form (?food=) is a page of its own, with a back arrow instead of the tab bar.
  // The calculator's steps have their own back button too.
  const withTabbar =
    !pathname.startsWith('/add') &&
    !pathname.startsWith('/settings/calculator') &&
    !new URLSearchParams(search).has('food')
  return (
    <>
      <main className={withTabbar ? 'app' : 'app app-no-tabbar'}>
        <Routes>
          <Route path="/" element={<Diary />} />
          {/* No meal = the diary's "What did you eat?"; you pick one on the page. */}
          <Route path="/add/:meal?" element={<AddFood />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/foods" element={<MyFoods />} />
          <Route path="/meals" element={<SavedMeals />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/calculator/:step" element={<Calculator />} />
        </Routes>
      </main>
      {withTabbar && (
        <nav className="tabbar" aria-label="Main">
          <NavLink to="/" end>
            <TextAlignStart size="1.25rem" />
            Log
          </NavLink>
          <NavLink to="/stats">
            <ChartNoAxesColumn size="1.25rem" />
            Stats
          </NavLink>
          {/* "My foods" has two views, Foods and Meals; the tab is active on both. */}
          <NavLink to="/foods" className={({ isActive }) => (isActive || pathname === '/meals' ? 'active' : undefined)}>
            <Bookmark size="1.25rem" />
            My foods
          </NavLink>
          <NavLink to="/settings">
            <SlidersHorizontal size="1.25rem" />
            Settings
          </NavLink>
        </nav>
      )}
    </>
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
