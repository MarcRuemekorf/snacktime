// All reads and writes to the database live in this file, so the screens
// never talk to Supabase directly. Row Level Security (see schema.sql)
// makes sure every query only sees the signed-in user's own diary.

import { supabase } from './supabase'
import { macrosFor, scaleMacros } from './nutrition'
import type { DiaryEntry, Food, MealType, NewFood, Profile, RecentFood, SavedMeal } from './types'

/**
 * Throw Supabase errors so screens can use plain try/catch, and give the data
 * the type we expect (the result type comes from where it's used).
 */
function unwrap<T>({ data, error }: { data: unknown; error: unknown }): T {
  if (error) throw error
  return data as T
}

// ---------------------------------------------------------------- profile

export async function getProfile(): Promise<Profile> {
  return unwrap(await supabase.from('profiles').select('*').single())
}

export async function updateProfile(id: string, patch: Partial<Omit<Profile, 'id'>>): Promise<void> {
  unwrap(await supabase.from('profiles').update(patch).eq('id', id))
}

// ---------------------------------------------------------------- diary

export async function getEntries(day: string): Promise<DiaryEntry[]> {
  return unwrap(
    await supabase.from('diary_entries').select('*').eq('day', day).order('created_at'),
  )
}

/** What's needed to log one food. */
export interface NewEntry {
  day: string
  meal: MealType
  food: Food
  grams: number
}

/** Log one or more foods. Macros are calculated here and stored as a snapshot. */
export async function addEntries(entries: NewEntry[]): Promise<void> {
  const rows = entries.map(({ day, meal, food, grams }) => ({
    day,
    meal,
    grams,
    food_id: food.id,
    food_name: food.brand ? `${food.name} (${food.brand})` : food.name,
    ...macrosFor(food, grams),
  }))
  unwrap(await supabase.from('diary_entries').insert(rows))
}

export async function addEntry(entry: NewEntry): Promise<void> {
  return addEntries([entry])
}

/** Change the amount of a logged food; macros scale along. */
export async function updateEntryGrams(entry: DiaryEntry, grams: number): Promise<void> {
  const macros = scaleMacros(entry, grams / entry.grams)
  unwrap(await supabase.from('diary_entries').update({ grams, ...macros }).eq('id', entry.id))
}

export async function deleteEntry(id: string): Promise<void> {
  unwrap(await supabase.from('diary_entries').delete().eq('id', id))
}

/** Copy all entries of one meal to another day (e.g. "same breakfast as yesterday"). */
export async function copyMeal(fromDay: string, toDay: string, meal: MealType): Promise<number> {
  const source: DiaryEntry[] = unwrap(
    await supabase.from('diary_entries').select('*').eq('day', fromDay).eq('meal', meal),
  )
  if (source.length === 0) return 0

  const copies = source.map(({ food_id, food_name, grams, kcal, protein, carbs, fat }) => ({
    day: toDay,
    meal,
    food_id,
    food_name,
    grams,
    kcal,
    protein,
    carbs,
    fat,
  }))
  unwrap(await supabase.from('diary_entries').insert(copies))
  return copies.length
}

/**
 * Foods you recently logged for THIS meal type, newest first, each only once,
 * with the amount you used last time. This is what makes re-adding fast.
 */
export async function getRecentFoods(meal: MealType, limit = 20): Promise<RecentFood[]> {
  const rows: { grams: number; food: Food | null }[] = unwrap(
    await supabase
      .from('diary_entries')
      .select('grams, food:foods(*)')
      .eq('meal', meal)
      .not('food_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(200),
  )

  const seen = new Set<string>()
  const recents: RecentFood[] = []
  for (const row of rows) {
    if (!row.food || seen.has(row.food.id)) continue
    seen.add(row.food.id)
    recents.push({ food: row.food, lastGrams: row.grams })
    if (recents.length >= limit) break
  }
  return recents
}

// ---------------------------------------------------------------- foods (shared library)

export async function searchMyFoods(query: string): Promise<Food[]> {
  // Remove characters that have a special meaning in Supabase filters.
  const q = query.replace(/[,()%*]/g, ' ').trim()
  if (!q) return []
  return unwrap(
    await supabase
      .from('foods')
      .select('*')
      .or(`name.ilike.%${q}%,brand.ilike.%${q}%`)
      .order('name')
      .limit(30),
  )
}

export async function findFoodByBarcode(barcode: string): Promise<Food | null> {
  return unwrap(await supabase.from('foods').select('*').eq('barcode', barcode).maybeSingle())
}

/** Create a new food, or update an existing one when `id` is given. */
export async function saveFood(food: NewFood, id?: string): Promise<Food> {
  const query = id
    ? supabase.from('foods').update(food).eq('id', id)
    : supabase.from('foods').insert(food)
  return unwrap(await query.select().single())
}

// ---------------------------------------------------------------- saved meals

export async function getSavedMeals(): Promise<SavedMeal[]> {
  return unwrap(
    await supabase
      .from('saved_meals')
      .select('id, name, meal, items:saved_meal_items(id, food_id, grams, food:foods(*))')
      .order('name'),
  )
}

/** Turn what you logged for a meal into a reusable saved meal. */
export async function saveMealFromEntries(name: string, meal: MealType, entries: DiaryEntry[]): Promise<void> {
  const saved: { id: string } = unwrap(
    await supabase.from('saved_meals').insert({ name, meal }).select('id').single(),
  )
  const items = entries
    .filter((e) => e.food_id) // skip foods that were deleted from the library
    .map((e) => ({ saved_meal_id: saved.id, food_id: e.food_id, grams: e.grams }))
  unwrap(await supabase.from('saved_meal_items').insert(items))
}

export async function deleteSavedMeal(id: string): Promise<void> {
  unwrap(await supabase.from('saved_meals').delete().eq('id', id))
}

export async function addSavedMealToDiary(saved: SavedMeal, day: string, meal: MealType): Promise<void> {
  await addEntries(saved.items.map((item) => ({ day, meal, food: item.food, grams: item.grams })))
}
