import { ChevronDown } from 'lucide-react'
import { MEAL_LABELS, MEAL_TYPES, type MealType } from '../lib/types'

/**
 * The meal pill at the top of Add food: tap it to switch meals.
 * The pill shows its own text; an invisible native <select> lies on top, so
 * the phone's own picker opens and no browser can cut the text off.
 */
export default function MealSelect({
  value,
  onChange,
}: {
  value: MealType | null
  onChange: (meal: MealType) => void
}) {
  return (
    <span className="meal-select">
      <span aria-hidden="true">{value ? MEAL_LABELS[value] : 'Select meal'}</span>
      <ChevronDown size="0.75rem" aria-hidden="true" />
      <select aria-label="Meal" value={value ?? ''} onChange={(e) => onChange(e.target.value as MealType)}>
        <option value="" disabled>
          Select meal
        </option>
        {MEAL_TYPES.map((meal) => (
          <option key={meal} value={meal}>
            {MEAL_LABELS[meal]}
          </option>
        ))}
      </select>
    </span>
  )
}
