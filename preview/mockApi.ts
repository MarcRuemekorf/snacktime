// Stand-in for src/lib/api.ts: sample data kept in memory. Changes last until
// the page reloads, so flows (and the tests in tests/) can see their own effect.
import type { NewEntry } from '../src/lib/api'
import { addDays, today } from '../src/lib/dates'
import { macrosFor, scaleMacros } from '../src/lib/nutrition'
import { buildMealSuggestions, SUGGESTION_DAYS } from '../src/lib/suggestions'
import type {
  DiaryEntry,
  Food,
  FoodUnit,
  MealType,
  NewFood,
  Profile,
  SavedMeal,
  UnitChoice,
  Weight,
} from '../src/lib/types'

// Type-only guard: compiling fails when this file stops matching src/lib/api.ts
// (a function added, removed or changed there), so the preview can't silently fall behind.
type Matches<Mock extends Real, Real> = Mock
export type MatchesRealApi = Matches<typeof import('./mockApi'), typeof import('../src/lib/api')>

const food = (
  id: string,
  name: string,
  brand: string | null,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  units: FoodUnit[] = [],
): Food => ({
  id,
  name,
  brand,
  barcode: null,
  kcal_100g: kcal,
  protein_100g: protein,
  carbs_100g: carbs,
  fat_100g: fat,
  base_unit: 'g',
  units,
  created_by: 'u1',
})

export const oats = food('f1', 'Havermout', 'AH', 372, 13.5, 58.7, 7, [{ name: 'Bowl', amount: 60 }])
export const skyr = food('f2', 'Skyr naturel', 'Arla', 63, 11, 4, 0.2)
export const banana = food('f3', 'Banaan', null, 89, 1.1, 22.8, 0.3, [{ name: 'Piece', amount: 120 }])
const bread = food('f4', 'Volkoren brood', 'Jumbo', 240, 10, 40, 3, [{ name: 'Slice', amount: 35 }])
const chicken = food('f5', 'Kipfilet', 'AH', 110, 23, 0, 1.5)
const rice = food('f8', 'Zilvervliesrijst', 'Lassie', 350, 8, 74, 2.5)

// Every user's foods; like the database, the app only gets yours (created_by 'u1'):
// the board's foods, plus enough plain ones to need "Show more", plus one of someone else's.
let foods: Food[] = [
  oats,
  skyr,
  banana,
  bread,
  chicken,
  food('f6', 'Havermout fijn', 'Jumbo', 370, 13, 59, 7, [{ name: 'Portion', amount: 40 }]),
  food('f7', 'Pindakaas', 'Calvé', 640, 22, 13, 52, [{ name: 'Tbsp', amount: 15 }]),
  rice,
  ...[
    'Appel',
    'Avocado',
    'Blauwe bessen',
    'Broccoli',
    'Cashewnoten',
    'Cottage cheese',
    'Couscous',
    'Ei',
    'Feta',
    'Griekse yoghurt',
    'Hummus',
    'Kikkererwten',
    'Komkommer',
    'Linzen',
    'Mango',
    'Mozzarella',
    'Paprika',
    'Pasta',
    'Peer',
    'Quinoa',
    'Spinazie',
    'Tomaat',
    'Tonijn',
    'Walnoten',
    'Wortel',
    'Zalm',
  ].map((name, i) => food(`g${i + 1}`, name, null, 100, 5, 10, 3)),
  { ...food('x1', 'Hagelslag', 'De Ruijter', 450, 5, 70, 17), created_by: 'u2' },
]

// Each entry a millisecond after the last, so they keep a clear order (as created_at does for real)
let clock = Date.now()

// Same snapshot logic as the real addEntries
const entry = ({ day, meal, food: f, grams, unit }: NewEntry): DiaryEntry => ({
  id: crypto.randomUUID(),
  day,
  meal,
  food_id: f.id,
  food_name: f.brand ? `${f.name} (${f.brand})` : f.name,
  grams,
  base_unit: f.base_unit,
  unit_name: unit?.name ?? null,
  unit_count: unit?.count ?? null,
  created_at: new Date(clock++).toISOString(),
  ...macrosFor(f, grams),
})

let entries: DiaryEntry[] = [
  entry({ day: today(), meal: 'breakfast', food: oats, grams: 60 }),
  entry({ day: today(), meal: 'breakfast', food: skyr, grams: 250 }),
  entry({ day: today(), meal: 'breakfast', food: banana, grams: 120, unit: { name: 'Piece', count: 1 } }),
  entry({ day: today(), meal: 'lunch', food: banana, grams: 120, unit: { name: 'Piece', count: 1 } }),
  ...history(),
]

/**
 * The 12 days before today, for Stats: a mix of under, on and over 2,000 kcal, and one empty day.
 * Oldest first, as they were logged. Skyr as a snack now and then, so today's empty Snacks
 * suggests it (with the amount from last time).
 */
function history(): DiaryEntry[] {
  return [12, 11, 10, 9, 8, 7, 6, 5, 3, 2, 1].flatMap((ago) => {
    const day = addDays(today(), -ago)
    return [
      entry({ day, meal: 'breakfast', food: oats, grams: 60, unit: { name: 'Bowl', count: 1 } }),
      entry({ day, meal: 'lunch', food: bread, grams: 380 + ((ago * 37) % 160) }),
      entry({ day, meal: 'dinner', food: chicken, grams: 450 + ((ago * 53) % 300) }),
      ...(ago % 3 === 0 ? [entry({ day, meal: 'snack', food: skyr, grams: 100 + ago * 10 })] : []),
    ]
  })
}

// Today's empty Dinner suggests the two dinner meals (the recently logged one first);
// Snacks has none, so it suggests a food instead.
let savedMeals: SavedMeal[] = [
  {
    id: 's1',
    name: 'Usual breakfast',
    meal: 'breakfast',
    last_logged_at: null,
    items: [
      { id: 'i1', food_id: 'f1', grams: 60, food: oats },
      { id: 'i2', food_id: 'f2', grams: 250, food: skyr },
    ],
  },
  {
    id: 's2',
    name: 'Broodje kaas',
    meal: 'lunch',
    last_logged_at: null,
    items: [{ id: 'i3', food_id: 'f4', grams: 70, food: bread }],
  },
  {
    id: 's3',
    name: 'Kip met rijst',
    meal: 'dinner',
    last_logged_at: null,
    items: [
      { id: 'i4', food_id: 'f5', grams: 150, food: chicken },
      { id: 'i6', food_id: 'f8', grams: 75, food: rice },
    ],
  },
  {
    id: 's4',
    name: 'Kwark bowl',
    meal: 'breakfast',
    last_logged_at: null,
    items: [{ id: 'i5', food_id: 'f3', grams: 120, food: banana }],
  },
  {
    id: 's5',
    name: 'Brood met kip',
    meal: 'dinner',
    last_logged_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    items: [
      { id: 'i7', food_id: 'f4', grams: 105, food: bread },
      { id: 'i8', food_id: 'f5', grams: 100, food: chicken },
    ],
  },
]

const profile: Profile = {
  id: 'u1',
  display_name: null,
  // The calculator hasn't been used yet.
  calc_sex: null,
  calc_birth_year: null,
  calc_height_cm: null,
  calc_weight_kg: null,
  calc_daily_life: null,
  calc_workouts: null,
  calc_goal: null,
  calc_target_kg: null,
  calc_pace: null,
  calc_at: null,
  // ?plan: a plan to lose weight from 82 to 78 kg, started 33 days ago (as in the design).
  ...(location.search.includes('plan') && {
    calc_sex: 'male',
    calc_birth_year: 1990,
    calc_height_cm: 180,
    calc_weight_kg: 82,
    calc_daily_life: 'sitting',
    calc_workouts: '3-4',
    calc_goal: 'lose',
    calc_target_kg: 78,
    calc_pace: 'steady',
    calc_at: addDays(today(), -33),
  }),
  target_kcal: 2000,
  target_protein: 140,
  target_carbs: 220,
  target_fat: 65,
}

export const getProfile = async () => ({ ...profile })
export const updateProfile = async (_id: string, patch: Partial<Omit<Profile, 'id'>>) => {
  Object.assign(profile, patch)
}

export const getEntries = async (day: string) => entries.filter((e) => e.day === day)
export const addEntries = async (list: NewEntry[]) => {
  const added = list.map(entry)
  entries = [...entries, ...added]
  return added.map((e) => e.id)
}
export const addEntry = async (one: NewEntry) => addEntries([one])
export const updateEntry = async (
  old: DiaryEntry,
  { meal, grams, unit }: { meal?: MealType; grams?: number; unit?: UnitChoice },
) => {
  entries = entries.map((e) =>
    e.id === old.id
      ? {
          ...e,
          ...(meal !== undefined && { meal }),
          ...(grams !== undefined && {
            grams,
            unit_name: unit?.name ?? null,
            unit_count: unit?.count ?? null,
            ...scaleMacros(old, grams / old.grams),
          }),
        }
      : e,
  )
}
// Back in its old place: before the first entry that was logged after it
export const restoreEntry = async (old: DiaryEntry) => {
  const at = entries.findIndex((e) => e.created_at > old.created_at)
  entries = at < 0 ? [...entries, old] : [...entries.slice(0, at), old, ...entries.slice(at)]
}
export const deleteEntry = async (id: string) => {
  entries = entries.filter((e) => e.id !== id)
}
export const deleteEntries = async (ids: string[]) => {
  entries = entries.filter((e) => !ids.includes(e.id))
}
export const copyMeal = async () => 0

export const getEntriesBetween = async (from: string, to: string) =>
  entries.filter((e) => e.day >= from && e.day <= to).sort((a, b) => a.day.localeCompare(b.day))
// Same rules as the logging_streak database function
export const getLoggingStreak = async () => {
  const days = new Set(entries.map((e) => e.day))
  let best = 0
  for (const day of days) {
    if (days.has(addDays(day, -1))) continue
    let length = 1
    while (days.has(addDays(day, length))) length++
    best = Math.max(best, length)
  }
  let current = 0
  for (let day = days.has(today()) ? today() : addDays(today(), -1); days.has(day); day = addDays(day, -1)) current++
  return { current, best }
}

export const getRecentFoods = async () => [
  { food: oats, lastGrams: 60, lastUnit: null },
  { food: skyr, lastGrams: 250, lastUnit: null },
  { food: banana, lastGrams: 120, lastUnit: { name: 'Piece', count: 1 } },
]
const matching = (query: string) => {
  const q = query.trim().toLowerCase()
  return foods
    .filter((f) => f.created_by === profile.id) // row-level security: only your own foods
    .filter((f) => !q || f.name.toLowerCase().includes(q) || f.brand?.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, 'nl'))
}
export const searchMyFoods = async (query: string) => (query.trim() ? matching(query).slice(0, 30) : [])
export const listMyFoods = async (
  userId: string,
  { query = '', offset = 0, limit = 30 }: { query?: string; offset?: number; limit?: number } = {},
) => {
  const mine = matching(query).filter((f) => f.created_by === userId)
  return { foods: mine.slice(offset, offset + limit), total: mine.length }
}
export const getFood = async (id: string) => foods.find((f) => f.id === id && f.created_by === profile.id) ?? null
export const findFoodByBarcode = async (barcode: string) =>
  foods.find((f) => f.barcode === barcode && f.created_by === profile.id) ?? null
export const deleteFood = async (id: string) => {
  foods = foods.filter((f) => f.id !== id)
}
export const saveFood = async (f: NewFood, id?: string): Promise<Food> => {
  // Like the database: the owner is set on create and never changes.
  const owner = foods.find((x) => x.id === id)?.created_by ?? profile.id
  // Like the database: a barcode is unique per user.
  if (f.barcode && foods.some((x) => x.barcode === f.barcode && x.created_by === owner && x.id !== id)) {
    throw new Error('Another food in your list already has this barcode.')
  }
  const saved: Food = { ...f, id: id ?? crypto.randomUUID(), created_by: owner }
  foods = id ? foods.map((x) => (x.id === id ? saved : x)) : [...foods, saved]
  return saved
}

export const getSavedMeals = async () => savedMeals
export const saveMealFromEntries = async (name: string, meal: MealType, from: DiaryEntry[]) => {
  const items = from.flatMap((e, i) => {
    const f = foods.find((x) => x.id === e.food_id)
    return f ? [{ id: `${name}-${i}`, food_id: f.id, grams: e.grams, food: f }] : []
  })
  savedMeals = [...savedMeals, { id: crypto.randomUUID(), name, meal, last_logged_at: null, items }]
}
export const deleteSavedMeal = async (id: string) => {
  savedMeals = savedMeals.filter((m) => m.id !== id)
}
export const addSavedMealToDiary = async (saved: SavedMeal, day: string, meal: MealType) => {
  const ids = await addEntries(saved.items.map((item) => ({ day, meal, food: item.food, grams: item.grams })))
  const loggedAt = new Date().toISOString()
  savedMeals = savedMeals.map((m) => (m.id === saved.id ? { ...m, last_logged_at: loggedAt } : m))
  return ids
}
// The same rules as the real one, over the last weeks of entries (deleted foods left out)
export const getMealSuggestions = async () => {
  const from = addDays(today(), -(SUGGESTION_DAYS - 1))
  const logged = entries
    .filter((e) => e.day >= from)
    .map((e) => ({ ...e, food: foods.find((f) => f.id === e.food_id && f.created_by === profile.id) ?? null }))
  return buildMealSuggestions(savedMeals, logged)
}

// Weekly weigh-ins over the past month, ending at 80.6 kg two days ago (as in the design).
let weights: Weight[] = [
  { day: addDays(today(), -30), kg: 81.9 },
  { day: addDays(today(), -23), kg: 81.5 },
  { day: addDays(today(), -16), kg: 81.2 },
  { day: addDays(today(), -9), kg: 81 },
  { day: addDays(today(), -2), kg: 80.6 },
]

export const getWeights = async (from?: string) => weights.filter((w) => !from || w.day >= from)
export const getLatestWeight = async () => weights.at(-1) ?? null
export const saveWeight = async (day: string, kg: number) => {
  weights = [...weights.filter((w) => w.day !== day), { day, kg }].sort((a, b) => a.day.localeCompare(b.day))
}
