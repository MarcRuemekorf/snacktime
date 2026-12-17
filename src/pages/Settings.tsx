import { type FormEvent, useEffect, useState } from 'react'
import { useToast } from '../components/useToast'
import { updateProfile } from '../lib/api'
import { fmtThousands, kcalFromMacros, parseNumber } from '../lib/nutrition'
import { useProfile } from '../lib/profileContext'
import { supabase } from '../lib/supabase'

export default function Settings() {
  const { profile, reloadProfile } = useProfile()
  const [kcal, setKcal] = useState(String(profile.target_kcal))
  const [protein, setProtein] = useState(String(profile.target_protein))
  const [carbs, setCarbs] = useState(String(profile.target_carbs))
  const [fat, setFat] = useState(String(profile.target_fat))
  const [error, setError] = useState<string | null>(null)
  const [toast, showToast] = useToast()
  const [email, setEmail] = useState<string | null>(null)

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
    await updateProfile(profile.id, { target_kcal, target_protein, target_carbs, target_fat })
    await reloadProfile()
    setError(null)
    showToast('Saved', { success: true })
  }

  return (
    <>
      <h1 className="page-title">Daily targets</h1>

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
