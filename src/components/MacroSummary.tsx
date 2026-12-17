import type { ReactNode } from 'react'
import { fmt } from '../lib/nutrition'
import type { Macros, Profile } from '../lib/types'

/** "1,406": big numbers get a thousands separator. */
const big = (n: number) => Math.round(n).toLocaleString('en-GB')

/**
 * Today's totals vs targets. Calories lead; the three macros sit underneath.
 * `children` go in between (the diary's "Log with AI").
 */
export default function MacroSummary({
  totals,
  profile,
  children,
}: {
  totals: Macros
  profile: Profile
  children?: ReactNode
}) {
  const left = profile.target_kcal - totals.kcal
  const over = left < 0

  return (
    <>
      <section className={`hero ${over ? 'over' : ''}`}>
        <div className="hero-top">
          <span className="hero-label">{over ? 'Calories over' : 'Calories left'}</span>
          <span className="pill pill-ink">{big(totals.kcal)} eaten</span>
        </div>
        <span className="display hero-number">{big(Math.abs(left))}</span>
        <span className="hero-sub">of {big(profile.target_kcal)} kcal daily goal</span>
        <Bar value={totals.kcal} target={profile.target_kcal} className="bar-hero" />
      </section>

      {children}

      <section className="macro-grid">
        <MacroCard label="Protein" value={totals.protein} target={profile.target_protein} />
        <MacroCard label="Carbs" value={totals.carbs} target={profile.target_carbs} />
        <MacroCard label="Fat" value={totals.fat} target={profile.target_fat} />
      </section>
    </>
  )
}

function MacroCard({ label, value, target }: { label: string; value: number; target: number }) {
  return (
    <div className="macro">
      <span className="macro-label">{label}</span>
      <span className="display macro-value">
        {fmt(value)}
        <small> /{target} g</small>
      </span>
      <Bar value={value} target={target} />
    </div>
  )
}

function Bar({ value, target, className = '' }: { value: number; target: number; className?: string }) {
  const percent = target > 0 ? Math.min(100, (value / target) * 100) : 0
  const over = value > target
  return (
    <div className={`bar ${className}`}>
      <div className={`bar-fill ${over ? 'bar-over' : ''}`} style={{ width: `${percent}%` }} />
    </div>
  )
}
