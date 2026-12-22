import { type FormEvent, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useToast } from '../components/useToast'
import { updateProfile } from '../lib/api'
import { type Goal, type Pace, summaryLine } from '../lib/calculator'
import { fmtThousands, kcalFromMacros, parseNumber } from '../lib/nutrition'
import { useProfile } from '../lib/profileContext'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'

export default function Settings() {
  const { profile, reloadProfile } = useProfile()
  const [kcal, setKcal] = useState(String(profile.target_kcal))
  const [protein, setProtein] = useState(String(profile.target_protein))
  const [carbs, setCarbs] = useState(String(profile.target_carbs))
  const [fat, setFat] = useState(String(profile.target_fat))
  const [error, setError] = useState<string | null>(null)
  const [toast, showToast] = useToast()
  const [email, setEmail] = useState<string | null>(null)
  const location = useLocation()
  const navigate = useNavigate()

  // The calculator can change the targets while this page is closed, so follow the profile.
  useEffect(() => {
    setKcal(String(profile.target_kcal))
    setProtein(String(profile.target_protein))
    setCarbs(String(profile.target_carbs))
    setFat(String(profile.target_fat))
  }, [profile.target_kcal, profile.target_protein, profile.target_carbs, profile.target_fat])

  // A message handed over by the page that sent us here, such as the calculator's "Targets saved".
  // Cleared right away so going back and forth doesn't show it again.
  useEffect(() => {
    const message = (location.state as { toast?: string } | null)?.toast
    if (!message) return
    showToast(message, { success: true })
    navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate, showToast])

  // The session is stored on the phone, so this doesn't hit the network.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null))
  }, [])

  const macroKcal = kcalFromMacros(parseNumber(protein) || 0, parseNumber(carbs) || 0, parseNumber(fat) || 0)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const values = [kcal, protein, carbs, fat].map((v) => Math.round(parseNumber(v)))
    if (values.some((v) => !(v >= 0))) return setError('Please fill in all four targets.')

    const [target_kcal, target_protein, target_carbs, target_fat] = values
    // Targets set by hand are no longer the calculator's, so Settings shows the invite again.
    // The answers stay, so Calculate starts from them.
    await updateProfile(profile.id, { target_kcal, target_protein, target_carbs, target_fat, calc_at: null })
    await reloadProfile()
    setError(null)
    showToast('Saved', { success: true })
  }

  return (
    <>
      <h1 className="page-title">Daily targets</h1>
      <CalculatorCard profile={profile} />

      <form className="targets" onSubmit={handleSubmit}>
        <TargetField className="target-kcal" label="Calories" unit="kcal" value={kcal} onChange={setKcal} />
        <div className="targets-grid">
          <TargetField label="Protein" unit="g" value={protein} onChange={setProtein} />
          <TargetField label="Carbs" unit="g" value={carbs} onChange={setCarbs} />
          <TargetField label="Fat" unit="g" value={fat} onChange={setFat} />
        </div>
        <p className="targets-sum">
          <span className="pill">{fmtThousands(macroKcal)} kcal</span>
          is what these macros add up to
        </p>
        {error && <p className="small error">{error}</p>}
        <button type="submit" className="primary">
          Save targets
        </button>
      </form>

      <section className="account">
        <span>{email ? `Signed in as ${email}` : 'Signed in'}</span>
        <button type="button" className="secondary" onClick={() => supabase.auth.signOut()}>
          Sign out
        </button>
      </section>
      {toast}
    </>
  )
}

/** Leads to the calculator: an invite, or what it last worked out. */
function CalculatorCard({ profile }: { profile: Profile }) {
  const navigate = useNavigate()
  const calculated = profile.calc_at != null && profile.calc_goal != null && profile.calc_weight_kg != null
  return (
    <section className="calc-card">
      <span className="calc-card-text">
        <span className="calc-card-title">{calculated ? 'Calculated for you' : 'Not sure what to aim for?'}</span>
        <span className="calc-card-line">
          {calculated
            ? summaryLine(
                profile.calc_at as string,
                profile.calc_goal as Goal,
                profile.calc_weight_kg as number,
                profile.calc_target_kg,
                (profile.calc_pace ?? 'steady') as Pace,
              )
            : 'Work out your targets in three steps.'}
        </span>
      </span>
      <button
        type="button"
        className="secondary"
        onClick={() => navigate('/settings/calculator/1', { state: { fromApp: true } })}
      >
        {calculated ? 'Recalculate' : 'Calculate'}
      </button>
    </section>
  )
}

function TargetField({
  label,
  unit,
  value,
  onChange,
  className = '',
}: {
  label: string
  unit: string
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  return (
    <label className={`target ${className}`}>
      <span className="target-label">{label}</span>
      <span className="target-value">
        <input inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} />
        <span className="target-unit">{unit}</span>
      </span>
    </label>
  )
}
