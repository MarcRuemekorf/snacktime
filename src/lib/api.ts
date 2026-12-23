// All reads and writes to the database live in this file, so the screens
// never talk to Supabase directly. Row Level Security (see schema.sql)
// makes sure every query only sees the signed-in user's own diary.

import { addDays, today } from './dates'
import { macrosFor, scaleMacros, unitOf } from './nutrition'
import { buildMealSuggestions, type LoggedFood, SUGGESTION_DAYS, type Suggestion } from './suggestions'
import { supabase } from './supabase'
import type { DiaryEntry, Food, MealType, NewFood, Profile, RecentFood, SavedMeal, UnitChoice, Weight } from './types'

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
  return unwrap(await supabase.from('diary_entries').select('*').eq('day', day).order('created_at'))
}

/** What's needed to log one food. */
export interface NewEntry {
  day: string
  meal: MealType
  food: Food
  /** In the food's base unit (g or ml). */
  grams: number
  /** When entered in a unit, such as "1 bowl". */
  unit?: UnitChoice
}

/**
 * Log one or more foods. Macros are calculated here and stored as a snapshot.
 * Returns the new entries' ids, so "Undo" can remove exactly those.
 */
export async function addEntries(entries: NewEntry[]): Promise<string[]> {
  const rows = entries.map(({ day, meal, food, grams, unit }) => ({
    day,
    meal,
    grams,
    base_unit: food.base_unit,
    unit_name: unit?.name ?? null,
    unit_count: unit?.count ?? null,
    food_id: food.id,
    food_name: food.brand ? `${food.name} (${food.brand})` : food.name,
    ...macrosFor(food, grams),
  }))
  const added: { id: string }[] = unwrap(await supabase.from('diary_entries').insert(rows).select('id'))
  return added.map((row) => row.id)
}

export async function addEntry(entry: NewEntry): Promise<string[]> {
  return addEntries([entry])
}

/**
 * Move a logged food to another meal and/or change its amount. A new amount scales the
 * macros from the entry's snapshot and stores the unit it was entered in ("2 × bowl"), or
 * none for grams; without one, amount, unit and macros stay as logged.
 */
export async function updateEntry(
  entry: DiaryEntry,
  change: { meal?: MealType; grams?: number; unit?: UnitChoice },
): Promise<void> {
  const { meal, grams, unit } = change
  unwrap(
    await supabase
      .from('diary_entries')
      .update({
        ...(meal !== undefined && { meal }),
        ...(grams !== undefined && {
          grams,
          unit_name: unit?.name ?? null,
          unit_count: unit?.count ?? null,
          ...scaleMacros(entry, grams / entry.grams),
        }),
      })
      .eq('id', entry.id),
  )
}

/**
 * Put a removed entry back exactly as it was (for Undo): same id, created_at (its place in
 * the list) and macro snapshot. Not addEntries, which recomputes macros from the food.
 */
export async function restoreEntry(entry: DiaryEntry): Promise<void> {
  // The food may have been deleted since; the entry then keeps its snapshot without a link.
  const food = entry.food_id
    ? unwrap<{ id: string }[]>(await supabase.from('foods').select('id').eq('id', entry.food_id))
    : []
  unwrap(await supabase.from('diary_entries').insert({ ...entry, food_id: food.length ? entry.food_id : null }))
}

export async function deleteEntry(id: string): Promise<void> {
  unwrap(await supabase.from('diary_entries').delete().eq('id', id))
}

export async function deleteEntries(ids: string[]): Promise<void> {
  unwrap(await supabase.from('diary_entries').delete().in('id', ids))
}

/** Copy all entries of one meal to another day (e.g. "same breakfast as yesterday"). */
export async function copyMeal(fromDay: string, toDay: string, meal: MealType): Promise<number> {
  const source: DiaryEntry[] = unwrap(
    await supabase.from('diary_entries').select('*').eq('day', fromDay).eq('meal', meal),
  )
  if (source.length === 0) return 0

  const copies = source.map(
    ({ food_id, food_name, grams, base_unit, unit_name, unit_count, kcal, protein, carbs, fat }) => ({
      day: toDay,
      meal,
      food_id,
      food_name,
      grams,
      base_unit,
      unit_name,
      unit_count,
      kcal,
      protein,
      carbs,
      fat,
    }),
  )
  unwrap(await supabase.from('diary_entries').insert(copies))
  return copies.length
}

/**
 * Foods you recently logged for THIS meal type, newest first, each only once,
 * with the amount you used last time. This is what makes re-adding fast.
 */
export async function getRecentFoods(meal: MealType, limit = 20): Promise<RecentFood[]> {
  const rows: { grams: number; unit_name: string | null; unit_count: number | null; food: Food | null }[] = unwrap(
    await supabase
      .from('diary_entries')
      .select('grams, unit_name, unit_count, food:foods(*)')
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
    const lastUnit = unitOf(row)
    recents.push({ food: row.food, lastGrams: row.grams, lastUnit })
    if (recents.length >= limit) break
  }
  return recents
}

// ---------------------------------------------------------------- foods (your own)

/** Remove characters that have a special meaning in Supabase filters. */
function cleanQuery(query: string) {
  return query.replace(/[,()%*]/g, ' ').trim()
}

export async function searchMyFoods(query: string): Promise<Food[]> {
  const q = cleanQuery(query)
  if (!q) return []
  return unwrap(
    await supabase.from('foods').select('*').or(`name.ilike.%${q}%,brand.ilike.%${q}%`).order('name').limit(30),
  )
}

/**
 * The foods this person created, A–Z, a page at a time, with the total for the
 * count line. Row Level Security already limits foods to their owner; the
 * `created_by` filter keeps the query explicit and uses the owner index.
 */
export async function listMyFoods(
  userId: string,
  { query = '', offset = 0, limit = 30 }: { query?: string; offset?: number; limit?: number } = {},
): Promise<{ foods: Food[]; total: number }> {
  let request = supabase.from('foods').select('*', { count: 'exact' }).eq('created_by', userId)
  const q = cleanQuery(query)
  if (q) request = request.or(`name.ilike.%${q}%,brand.ilike.%${q}%`)
  const { data, count, error } = await request.order('name').range(offset, offset + limit - 1)
  return { foods: unwrap<Food[]>({ data, error }), total: count ?? 0 }
}

/** One of your foods, or null if it's gone (row-level security hides other people's). */
export async function getFood(id: string): Promise<Food | null> {
  return unwrap(await supabase.from('foods').select('*').eq('id', id).maybeSingle())
}

export async function findFoodByBarcode(barcode: string): Promise<Food | null> {
  return unwrap(await supabase.from('foods').select('*').eq('barcode', barcode).maybeSingle())
}

/** Create a new food, or update an existing one when `id` is given. */
export async function saveFood(food: NewFood, id?: string): Promise<Food> {
  const { created_by: _, ...values } = food // set by the database, never by the app
  const query = id ? supabase.from('foods').update(values).eq('id', id) : supabase.from('foods').insert(values)
  const { data, error } = await query.select().single()
  // 23505: a barcode is unique per user, so two of your foods can't share one.
  if (error?.code === '23505') throw new Error('Another food in your list already has this barcode.')
  return unwrap({ data, error })
}

/**
 * Delete one of your foods. Saved meals lose it too; meals you already logged
 * keep their snapshot.
 */
export async function deleteFood(id: string): Promise<void> {
  const deleted: { id: string }[] = unwrap(await supabase.from('foods').delete().eq('id', id).select('id'))
  // Nothing deleted: the food was already gone (a stale list), or isn't yours.
  if (deleted.length === 0) throw new Error('Couldn’t delete this food.')
}

// ---------------------------------------------------------------- saved meals

export async function getSavedMeals(): Promise<SavedMeal[]> {
  return unwrap(
    await supabase
      .from('saved_meals')
      .select('id, name, meal, last_logged_at, items:saved_meal_items(id, food_id, grams, food:foods(*))')
      .order('name'),
  )
}

/** Turn what you logged for a meal into a reusable saved meal. */
export async function saveMealFromEntries(name: string, meal: MealType, entries: DiaryEntry[]): Promise<void> {
  const saved: { id: string } = unwrap(await supabase.from('saved_meals').insert({ name, meal }).select('id').single())
  // Skip foods that were deleted from the library
  const items = entries.flatMap((e) =>
    e.food_id ? [{ saved_meal_id: saved.id, food_id: e.food_id, grams: e.grams }] : [],
  )
  unwrap(await supabase.from('saved_meal_items').insert(items))
}

export async function deleteSavedMeal(id: string): Promise<void> {
  unwrap(await supabase.from('saved_meals').delete().eq('id', id))
}

/** Log every item of a saved meal, and remember when (Undo leaves that as it is). */
export async function addSavedMealToDiary(saved: SavedMeal, day: string, meal: MealType): Promise<string[]> {
  const ids = await addEntries(saved.items.map((item) => ({ day, meal, food: item.food, grams: item.grams })))
  // Only for the order of suggestions: if this fails, the meal is still logged, so don't report an error.
  await supabase.from('saved_meals').update({ last_logged_at: new Date().toISOString() }).eq('id', saved.id)
  return ids
}

/**
 * What you usually eat per meal type, for today's empty meals on the Log page: your
 * saved meals, then the foods you logged most for it lately (rules in suggestions.ts).
 * Only the last few weeks of entries, so a long history doesn't make this slow.
 */
export async function getMealSuggestions(): Promise<Record<MealType, Suggestion[]>> {
  const [saved, logged] = await Promise.all([
    getSavedMeals(),
    supabase
      .from('diary_entries')
      .select('meal, grams, unit_name, unit_count, created_at, food:foods(*)')
      .gte('day', addDays(today(), -(SUGGESTION_DAYS - 1)))
      .not('food_id', 'is', null)
      .then((result) => unwrap<LoggedFood[]>(result)),
  ])
  return buildMealSuggestions(saved, logged)
}

// ---------------------------------------------------------------- stats

/** Every entry from `from` to `to` (both included), for the Stats screen. */
export async function getEntriesBetween(from: string, to: string): Promise<DiaryEntry[]> {
  return unwrap(await supabase.from('diary_entries').select('*').gte('day', from).lte('day', to).order('day'))
}

/** Days in a row with something logged: up to today (or yesterday, while today is empty), and the best ever. */
export async function getLoggingStreak(): Promise<{ current: number; best: number }> {
  const rows: { current_days: number; best_days: number }[] = unwrap(
    await supabase.rpc('logging_streak', { p_today: today() }),
  )
  return { current: rows[0]?.current_days ?? 0, best: rows[0]?.best_days ?? 0 }
}

// ---------------------------------------------------------------- weight

/** Your weigh-ins, oldest first; from a day on (inclusive) when given. */
export async function getWeights(from?: string): Promise<Weight[]> {
  let query = supabase.from('weights').select('day, kg')
  if (from) query = query.gte('day', from)
  return unwrap(await query.order('day'))
}

/** Your most recent weigh-in, or null without one. */
export async function getLatestWeight(): Promise<Weight | null> {
  return unwrap(
    await supabase.from('weights').select('day, kg').order('day', { ascending: false }).limit(1).maybeSingle(),
  )
}

/** Saves a weigh-in; saving the same day again replaces it. */
export async function saveWeight(day: string, kg: number): Promise<void> {
  unwrap(await supabase.from('weights').upsert({ day, kg }, { onConflict: 'user_id,day' }))
}
