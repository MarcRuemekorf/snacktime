import { Bookmark, Check, Plus } from 'lucide-react'
import { fmt, fmtAmount, macrosFor, sumMacros } from '../lib/nutrition'
import type { Food, SavedMeal, UnitChoice } from '../lib/types'

/**
 * A food in a list: tap the row to choose an amount, tap + to add instantly.
 * Once added, it says so, and its green check adds another.
 */
export function FoodRow({
  food,
  grams,
  unit = null,
  lastTime = false,
  added = false,
  onOpen,
  onQuickAdd,
}: {
  food: Food
  /** In the food's base unit (g or ml). */
  grams: number
  /** When the amount is in a unit, such as "1 bowl". */
  unit?: UnitChoice
  /** Say the amount is the one you used last time (in search results). */
  lastTime?: boolean
  /** Added to the meal while on this page. */
  added?: boolean
  onOpen: () => void
  onQuickAdd?: () => void
}) {
  const kcal = macrosFor(food, grams).kcal
  const amount = fmtAmount(grams, food.base_unit, unit)
  return (
    <div className="row">
      <button type="button" className="row-main" onClick={onOpen}>
        <span className="row-name">{food.name}</span>
        <span className="row-sub">
          {added ? <span className="row-tag">Added</span> : food.brand}
          {added || food.brand ? ' · ' : ''}
          {lastTime && !added ? 'last time ' : ''}
          {amount} · {fmt(kcal, 'kcal')} kcal
        </span>
      </button>
      {onQuickAdd && (
        <button
          type="button"
          className={added ? 'quick-add quick-add-accent' : 'quick-add'}
          onClick={onQuickAdd}
          aria-label={added ? `${amount} ${food.name} added. Add another` : `Add ${amount} ${food.name}`}
        >
          {added ? <Check strokeWidth={2.8} /> : <Plus />}
        </button>
      )}
    </div>
  )
}

/** A saved meal: one tap on + adds the whole combination. */
export function SavedMealRow({
  saved,
  added = false,
  onAdd,
}: {
  saved: SavedMeal
  /** Added to the meal while on this page. */
  added?: boolean
  onAdd: () => void
}) {
  const kcal = sumMacros(saved.items.map((i) => macrosFor(i.food, i.grams))).kcal
  return (
    <div className="row">
      <span className="row-main">
        <span className="row-name">{saved.name}</span>
        <span className="row-sub">
          <span className="row-tag">
            {added ? (
              'Added'
            ) : (
              <>
                <Bookmark size="0.625rem" />
                Saved meal
              </>
            )}
          </span>{' '}
          · {saved.items.length} item{saved.items.length === 1 ? '' : 's'} · {fmt(kcal, 'kcal')} kcal
        </span>
      </span>
      <button
        type="button"
        className="quick-add quick-add-accent"
        onClick={onAdd}
        aria-label={added ? `${saved.name} added. Add another` : `Add ${saved.name}`}
      >
        {added ? <Check strokeWidth={2.8} /> : <Plus />}
      </button>
    </div>
  )
}
