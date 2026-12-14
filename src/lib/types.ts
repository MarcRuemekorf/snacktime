// Shared data types. These mirror the tables in supabase/schema.sql.

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'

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
export interface Food {
  id: string
  name: string
  brand: string | null
  barcode: string | null
  kcal_100g: number
  protein_100g: number
  carbs_100g: number
  fat_100g: number
  serving_g: number | null
}

/** A food that hasn't been saved yet (e.g. fresh from Open Food Facts). */
export type NewFood = Omit<Food, 'id'>

/** One line in the diary. Macros are a snapshot for `grams` of the food. */
export interface DiaryEntry extends Macros {
  id: string
  day: string // 'YYYY-MM-DD'
  meal: MealType
  food_id: string | null
  food_name: string
  grams: number
  created_at: string
}

export interface Profile {
  id: string
  display_name: string | null
  target_kcal: number
  target_protein: number
  target_carbs: number
  target_fat: number
}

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
