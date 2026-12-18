import { fmtLarge, fmtThousands } from '../lib/nutrition'
import type { Macros, Profile } from '../lib/types'

/** Today's totals vs targets. Calories lead; the three macros sit underneath. */
export default function MacroSummary({ totals, profile }: { totals: Macros; profile: Profile }) {
  // Rounded like the number on screen, so "0" always reads "Goal reached"
  const left = profile.target_kcal - Math.round(totals.kcal)
  const over = left < 0

  return (
    <>
      <section className={`hero ${over ? 'over' : ''}`}>
        <div className="hero-top">
          <span className="hero-label">{over ? 'Calories over' : left === 0 ? 'Goal reached' : 'Calories left'}</span>
          <span className="pill pill-ink">{fmtThousands(totals.kcal)} eaten</span>
        </div>
        <span className="display hero-number">{fmtThousands(Math.abs(left))}</span>
        <span className="hero-sub">of {fmtThousands(profile.target_kcal)} kcal daily goal</span>
        <Bar value={Math.round(totals.kcal)} target={profile.target_kcal} className="bar-hero" />
      </section>

      <section className="macro-grid">
        <MacroCard label="Protein" value={totals.protein} target={profile.target_protein} />
        <MacroCard label="Carbs" value={totals.carbs} target={profile.target_carbs} />
        <MacroCard label="Fat" value={totals.fat} target={profile.target_fat} />
      </section>
    </>
  )
}

export function MacroCard({ label, value, target }: { label: string; value: number; target: number }) {
  return (
    <div className="macro">
      <span className="macro-label">{label}</span>
      <span className="display macro-value">
        {fmtLarge(value)}
        <small> /{target} g</small>
      </span>
      <Bar value={value} target={target} />
    </div>
  )
}

function Bar({ value, target, className = '' }: { value: number; target: number; className?: string }) {
  if (target > 0 && value > target) {
    // The fill shows the target's share of what was eaten; the end piece is the extra
    return (
      <div className={`bar over ${className}`}>
        <div className="bar-fill" style={{ width: `${(target / value) * 100}%` }} />
        <div className="bar-end" />
      </div>
    )
  }
  const percent = target > 0 ? (value / target) * 100 : 0
  return (
    <div className={`bar ${className}`}>
      <div className="bar-fill" style={{ width: `${percent}%` }} />
    </div>
  )
}
