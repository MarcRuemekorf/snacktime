// Shared data types. The row types come from database.types.ts, which is generated
// from the database (npm run db:types), so they can't drift from the schema.

import type { Database } from './database.types'

type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']

export type MealType = Database['public']['Enums']['meal_type']

export const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack']

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
}

/** Shorter labels where four have to fit side by side, such as the meal switch. */
export const MEAL_SHORT_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
}

/** The four numbers we track everywhere. */
export interface Macros {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

/** What a food is measured in: grams, or millilitres for drinks. */
export type BaseUnit = 'g' | 'ml'

/**
 * A way to count a food other than in grams: { name: 'Bowl', amount: 60 } is 60 g (or ml).
 * A type, not an interface, so it fits the database's JSON column.
 */
export type FoodUnit = {
  name: string
  amount: number
}

/**
 * A product or ingredient, owned by the user who saved it. Values are per 100
 * of its base unit. `serving_g` is the old single portion, replaced by `units`.
 */
export type Food = Omit<Row<'foods'>, 'created_at' | 'serving_g' | 'base_unit' | 'units' | 'created_by'> & {
  base_unit: BaseUnit
  units: FoodUnit[]
  /** Who added it: only they can delete it. Not set on foods that aren't saved yet. */
  created_by?: string | null
}

/** A food that hasn't been saved yet (e.g. fresh from Open Food Facts). */
export type NewFood = Omit<Food, 'id'>

/** How an amount was entered: "1½ piece" is { name: 'Piece', count: 1.5 }. Null means in grams (or ml). */
export type UnitChoice = { name: string; count: number } | null

/**
 * One line in the diary. Macros are a snapshot for `grams` of the food, in its
 * base unit, which is part of the snapshot too.
 */
export type DiaryEntry = Omit<Row<'diary_entries'>, 'user_id' | 'meal' | 'base_unit'> & {
  meal: MealType
  base_unit: BaseUnit
}

export type Profile = Row<'profiles'>

/** One weigh-in: at most one per day. */
export type Weight = Pick<Row<'weights'>, 'day' | 'kg'>

export interface SavedMealItem {
  id: string
  food_id: string
  grams: number
  food: Food
}

export interface SavedMeal {
  id: string
  name: string
  meal: MealType | null
  /** When it was last logged, or null if never: the Log page suggests the latest first. */
  last_logged_at: string | null
  items: SavedMealItem[]
}

/** A food you recently logged for a meal, plus the amount you used last time. */
export interface RecentFood {
  food: Food
  lastGrams: number
  lastUnit: UnitChoice
}
