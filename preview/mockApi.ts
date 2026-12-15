// Stand-in for src/lib/api.ts: sample data, and writes that do nothing.
import type { DiaryEntry, Food, MealType, NewFood, Profile, SavedMeal } from '../src/lib/types'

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
  serving_g: number | null = null,
): Food => ({
  id,
  name,
  brand,
  barcode: null,
  kcal_100g: kcal,
  protein_100g: protein,
  carbs_100g: carbs,
  fat_100g: fat,
  serving_g,
})

export const oats = food('f1', 'Havermout', 'AH', 372, 13.5, 58.7, 7, 40)
export const skyr = food('f2', 'Skyr naturel', 'Milbona', 63, 11, 4, 0.2)
export const banana = food('f3', 'Banaan', null, 89, 1.1, 22.8, 0.3, 120)
const bread = food('f4', 'Volkoren brood', null, 240, 10, 40, 3)
const chicken = food('f5', 'Kipfilet', null, 110, 23, 0, 1.5)

const entry = (id: string, meal: MealType, f: Food, grams: number): DiaryEntry => ({
  id,
  day: '',
  meal,
  food_id: f.id,
  food_name: f.name,
  grams,
  created_at: '',
  kcal: (f.kcal_100g * grams) / 100,
  protein: (f.protein_100g * grams) / 100,
  carbs: (f.carbs_100g * grams) / 100,
  fat: (f.fat_100g * grams) / 100,
})

const savedMeals: SavedMeal[] = [
  {
    id: 's1',
    name: 'Usual breakfast',
    meal: 'breakfast',
    items: [
      { id: 'i1', food_id: 'f1', grams: 60, food: oats },
      { id: 'i2', food_id: 'f2', grams: 250, food: skyr },
    ],
  },
  { id: 's2', name: 'Broodje kaas', meal: 'lunch', items: [{ id: 'i3', food_id: 'f4', grams: 70, food: bread }] },
  { id: 's3', name: 'Kip met rijst', meal: 'dinner', items: [{ id: 'i4', food_id: 'f5', grams: 150, food: chicken }] },
  { id: 's4', name: 'Kwark bowl', meal: 'snack', items: [{ id: 'i5', food_id: 'f3', grams: 120, food: banana }] },
]

const profile: Profile = {
  id: 'u1',
  display_name: null,
  target_kcal: 2000,
  target_protein: 140,
  target_carbs: 220,
  target_fat: 65,
}

export const getProfile = async () => profile
export const updateProfile = async () => {}
export const getEntries = async () => [
  entry('e1', 'breakfast', oats, 60),
  entry('e2', 'breakfast', skyr, 250),
  entry('e3', 'breakfast', banana, 120),
  entry('e4', 'lunch', banana, 120),
]
export const addEntries = async () => {}
export const addEntry = async () => {}
export const updateEntryGrams = async () => {}
export const deleteEntry = async () => {}
export const copyMeal = async () => 0
export const getRecentFoods = async () => [
  { food: oats, lastGrams: 60 },
  { food: skyr, lastGrams: 250 },
]
export const searchMyFoods = async () => [oats]
export const findFoodByBarcode = async () => null
export const saveFood = async (f: NewFood): Promise<Food> => ({ id: crypto.randomUUID(), ...f })
export const getSavedMeals = async () => savedMeals
export const saveMealFromEntries = async () => {}
export const deleteSavedMeal = async () => {}
export const addSavedMealToDiary = async () => {}
