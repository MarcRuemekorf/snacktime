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

/** The four numbers we track everywhere. */
export interface Macros {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

/** A product or ingredient in the shared library. Values are per 100 g. */
export type Food = Omit<Row<'foods'>, 'created_by' | 'created_at'>

/** A food that hasn't been saved yet (e.g. fresh from Open Food Facts). */
export type NewFood = Omit<Food, 'id'>

/** One line in the diary. Macros are a snapshot for `grams` of the food. */
export type DiaryEntry = Omit<Row<'diary_entries'>, 'user_id' | 'meal'> & { meal: MealType }

export type Profile = Row<'profiles'>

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
  items: SavedMealItem[]
}

/** A food you recently logged for a meal, plus the amount you used last time. */
export interface RecentFood {
  food: Food
  lastGrams: number
}
