import { fmtLarge, fmtThousands } from '../lib/nutrition'
import type { Macros, Profile } from '../lib/types'
import type { Nutrient } from './MacroSources'

/** Today's totals vs targets. Calories lead; the three macros sit underneath. Tap one to see its sources. */
export default function MacroSummary({
  totals,
  profile,
  onShowSources,
}: {
  totals: Macros
  profile: Profile
  onShowSources: (nutrient: Nutrient) => void
}) {
  // Rounded like the number on screen, so "0" always reads "Goal reached"
  const left = profile.target_kcal - Math.round(totals.kcal)
  const over = left < 0

  return (
    <>
      <button
        type="button"
        className={`hero ${over ? 'over' : ''}`}
        aria-haspopup="dialog"
        onClick={() => onShowSources('kcal')}
      >
        <span className="hero-top">
          <span className="hero-label">{over ? 'Calories over' : left === 0 ? 'Goal reached' : 'Calories left'}</span>
          <span className="pill pill-ink">{fmtThousands(totals.kcal)} eaten</span>
        </span>
        <span className="display hero-number">{fmtThousands(Math.abs(left))}</span>
        <span className="hero-sub">of {fmtThousands(profile.target_kcal)} kcal daily goal</span>
        <Bar value={Math.round(totals.kcal)} target={profile.target_kcal} className="bar-hero" />
      </button>

      <section className="macro-grid">
        <MacroCard
          label="Protein"
          value={totals.protein}
          target={profile.target_protein}
          onClick={() => onShowSources('protein')}
        />
        <MacroCard
          label="Carbs"
          value={totals.carbs}
          target={profile.target_carbs}
          onClick={() => onShowSources('carbs')}
        />
        <MacroCard label="Fat" value={totals.fat} target={profile.target_fat} onClick={() => onShowSources('fat')} />
      </section>
    </>
  )
}

/** A macro against its target. With `onClick` it's a button (the diary), without it just a tile (stats). */
export function MacroCard({
  label,
  value,
  target,
  onClick,
}: {
  label: string
  value: number
  target: number
  onClick?: () => void
}) {
  const content = (
    <>
      <span className="macro-label">{label}</span>
      <span className="display macro-value">
        {fmtLarge(value)}
        <small> /{target} g</small>
      </span>
      <Bar value={value} target={target} />
    </>
  )
  return onClick ? (
    <button type="button" className="macro" aria-haspopup="dialog" onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="macro">{content}</div>
  )
}

// Spans, not divs: the bar sits inside the card buttons
function Bar({ value, target, className = '' }: { value: number; target: number; className?: string }) {
  if (target > 0 && value > target) {
    // The fill shows the target's share of what was eaten; the end piece is the extra
    return (
      <span className={`bar over ${className}`}>
        <span className="bar-fill" style={{ width: `${(target / value) * 100}%` }} />
        <span className="bar-end" />
      </span>
    )
  }
  const percent = target > 0 ? (value / target) * 100 : 0
  return (
    <span className={`bar ${className}`}>
      <span className="bar-fill" style={{ width: `${percent}%` }} />
    </span>
  )
}
