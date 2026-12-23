// What the Log page suggests in today's empty meals: what you usually eat then.
// The rules live here, apart from the database calls, so the mock preview runs
// the same rules as the real app.

import { unitOf } from './nutrition'
import { type Food, MEAL_TYPES, type MealType, type SavedMeal, type UnitChoice } from './types'

/** A saved meal, or a food with the amount you used last time. */
export type Suggestion =
  | { kind: 'saved'; saved: SavedMeal }
  | { kind: 'food'; food: Food; grams: number; unit: UnitChoice }

/** One logged food from the last few weeks, as getMealSuggestions reads it. */
export interface LoggedFood {
  meal: MealType
  grams: number
  unit_name: string | null
  unit_count: number | null
  created_at: string
  /** Null when the food has been deleted since. */
  food: Food | null
}

/** How far back food suggestions look, today included. */
export const SUGGESTION_DAYS = 28
const PER_MEAL = 3

/**
 * Per meal type, at most three suggestions: first the saved meals for it (the
 * most recently logged first, then never-logged ones by name), then the foods
 * logged most often for it (ties: the most recent first).
 */
export function buildMealSuggestions(savedMeals: SavedMeal[], logged: LoggedFood[]): Record<MealType, Suggestion[]> {
  const entries = MEAL_TYPES.map((meal) => {
    const saved: Suggestion[] = savedMeals
      .filter((s) => s.meal === meal && s.items.length > 0)
      .sort(bySavedOrder)
      .slice(0, PER_MEAL)
      .map((s) => ({ kind: 'saved', saved: s }))
    const foods = usualFoods(logged.filter((l) => l.meal === meal)).slice(0, PER_MEAL - saved.length)
    return [meal, [...saved, ...foods]] as const
  })
  return Object.fromEntries(entries) as Record<MealType, Suggestion[]>
}

function bySavedOrder(a: SavedMeal, b: SavedMeal): number {
  if (a.last_logged_at && b.last_logged_at) return time(b.last_logged_at) - time(a.last_logged_at)
  if (a.last_logged_at) return -1
  if (b.last_logged_at) return 1
  return a.name.localeCompare(b.name)
}

/** Each food once, the most logged first, with the amount from the last time. */
function usualFoods(logged: LoggedFood[]): Suggestion[] {
  const byFood = new Map<string, { food: Food; count: number; last: LoggedFood }>()
  for (const row of logged) {
    if (!row.food) continue
    const seen = byFood.get(row.food.id)
    if (!seen) byFood.set(row.food.id, { food: row.food, count: 1, last: row })
    else {
      seen.count++
      if (time(row.created_at) > time(seen.last.created_at)) seen.last = row
    }
  }
  return [...byFood.values()]
    .sort((a, b) => b.count - a.count || time(b.last.created_at) - time(a.last.created_at))
    .map(({ food, last }) => ({ kind: 'food', food, grams: last.grams, unit: unitOf(last) }))
}

/** Timestamps compared as moments: the database's strings don't all share one offset. */
function time(timestamp: string): number {
  return Date.parse(timestamp)
}
