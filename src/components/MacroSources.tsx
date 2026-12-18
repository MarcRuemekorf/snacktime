import { useState } from 'react'
import { dayTitle, today } from '../lib/dates'
import { fmt, fmtLarge, fmtThousands } from '../lib/nutrition'
import { type DiaryEntry, type Macros, MEAL_LABELS, MEAL_TYPES, type MealType, type Profile } from '../lib/types'
import { SwitchOption } from './AmountSheet'
import Sheet from './Sheet'

export type Nutrient = keyof Macros

const NUTRIENTS: { key: Nutrient; label: string }[] = [
  { key: 'kcal', label: 'Kcal' },
  { key: 'protein', label: 'Protein' },
  { key: 'carbs', label: 'Carbs' },
  { key: 'fat', label: 'Fat' },
]

/** Which foods a day's calories or macros came from, biggest share first. */
export default function MacroSources({
  day,
  entries,
  profile,
  initial,
  onClose,
}: {
  day: string
  entries: DiaryEntry[]
  profile: Profile
  initial: Nutrient
  onClose: () => void
}) {
  const [nutrient, setNutrient] = useState(initial)
  const isKcal = nutrient === 'kcal'
  const label = NUTRIENTS.find((n) => n.key === nutrient)?.label ?? ''
  const target = profile[`target_${nutrient}`]
  const total = entries.reduce((sum, e) => sum + e[nutrient], 0)
  const sources = bySource(entries, nutrient)
  const isToday = day === today()

  return (
    <Sheet
      title={isToday ? "Today's sources" : 'Sources'}
      subtitle={isToday ? undefined : dayTitle(day)}
      onClose={onClose}
    >
      <div className="switch" role="radiogroup" aria-label="Show">
        {NUTRIENTS.map((n) => (
          <SwitchOption key={n.key} label={n.label} checked={n.key === nutrient} onClick={() => setNutrient(n.key)} />
        ))}
      </div>

      <div className="sources-total">
        <span className="display">
          {isKcal ? fmtThousands(total) : fmtLarge(total)}
          <small> {isKcal ? 'kcal' : 'g'}</small>
        </span>
        <span>{isKcal ? `of ${fmtThousands(target)} kcal` : `of ${target} g ${label.toLowerCase()}`}</span>
      </div>

      {sources.length === 0 ? (
        <p className="sources-empty">No {label.toLowerCase()} logged yet</p>
      ) : (
        <ul className="sources">
          {sources.map((s) => {
            const share = (s.value / total) * 100
            return (
              <li key={s.key}>
                <div className="sources-row">
                  <span className="sources-food">
                    <span>{s.name}</span>
                    <small>{mealsText(s.meals)}</small>
                  </span>
                  <span className="sources-value">
                    {fmt(s.value, isKcal ? 'kcal' : 'g')} {isKcal ? 'kcal' : 'g'} <small>{Math.round(share)}%</small>
                  </span>
                </div>
                <div className="bar" aria-hidden="true">
                  {/* Stretch the gradient over the whole bar, so short bars show only its start */}
                  <div className="bar-fill" style={{ width: `${share}%`, backgroundSize: `${10000 / share}% 100%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Sheet>
  )
}

/** One row per food, however often and in how many meals it was eaten. */
function bySource(entries: DiaryEntry[], nutrient: Nutrient) {
  const sources = new Map<string, { key: string; name: string; meals: Set<MealType>; value: number }>()
  for (const e of entries) {
    // Foods deleted from the library keep their name in the diary
    const key = e.food_id ?? e.food_name
    const source = sources.get(key) ?? { key, name: e.food_name, meals: new Set(), value: 0 }
    source.value += e[nutrient]
    source.meals.add(e.meal)
    sources.set(key, source)
  }
  return [...sources.values()].filter((s) => s.value > 0).sort((a, b) => b.value - a.value)
}

/** "Breakfast, lunch" */
function mealsText(meals: Set<MealType>): string {
  const text = MEAL_TYPES.filter((m) => meals.has(m))
    .map((m) => MEAL_LABELS[m].toLowerCase())
    .join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
