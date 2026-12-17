import type { BaseUnit, Macros, NewFood, UnitChoice } from './types'

export const ZERO_MACROS: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

/** Macros for an amount of a food: food values are per 100 of its base unit (g or ml), and so is `grams`. */
export function macrosFor(food: NewFood, grams: number): Macros {
  const factor = grams / 100
  return {
    kcal: food.kcal_100g * factor,
    protein: food.protein_100g * factor,
    carbs: food.carbs_100g * factor,
    fat: food.fat_100g * factor,
  }
}

/** Add up a list of macros (e.g. all entries of a day). */
export function sumMacros(list: Macros[]): Macros {
  return list.reduce(
    (total, m) => ({
      kcal: total.kcal + m.kcal,
      protein: total.protein + m.protein,
      carbs: total.carbs + m.carbs,
      fat: total.fat + m.fat,
    }),
    ZERO_MACROS,
  )
}

/** Scale macros by a factor, e.g. when changing 50 g to 75 g. */
export function scaleMacros(m: Macros, factor: number): Macros {
  return {
    kcal: m.kcal * factor,
    protein: m.protein * factor,
    carbs: m.carbs * factor,
    fat: m.fat * factor,
  }
}

/** Calories implied by macros: 4 kcal/g protein & carbs, 9 kcal/g fat. */
export function kcalFromMacros(protein: number, carbs: number, fat: number): number {
  return protein * 4 + carbs * 4 + fat * 9
}

/** Round for display: whole numbers for kcal, one decimal below 10 g. */
export function fmt(value: number, unit: 'kcal' | 'g' = 'g'): string {
  if (unit === 'kcal' || Math.abs(value) >= 10) return Math.round(value).toString()
  return (Math.round(value * 10) / 10).toString()
}

/** "1,406": big numbers such as calories get a thousands separator. */
export function fmtThousands(value: number): string {
  return Math.round(value).toLocaleString('en-GB')
}

/** 0.5 → "½", 1.5 → "1½", 2 → "2": how many of a unit. */
export function fmtCount(count: number): string {
  const whole = Math.floor(count)
  if (count - whole === 0.5) return `${whole || ''}½`
  return fmt(count)
}

/**
 * An amount as you entered it: "120 g", "250 ml", "1 bowl", "½ bowl", "2 × bowl".
 * Unit names are yours, in any language, so they're never made plural.
 */
export function fmtAmount(grams: number, baseUnit: BaseUnit, unit?: UnitChoice): string {
  if (!unit) return `${fmt(grams)} ${baseUnit}`
  const name = unit.name.toLowerCase()
  return unit.count > 1 ? `${fmtCount(unit.count)} × ${name}` : `${fmtCount(unit.count)} ${name}`
}

/** The unit a diary entry was logged in, if any. */
export function unitOf(entry: { unit_name: string | null; unit_count: number | null }): UnitChoice {
  return entry.unit_name && entry.unit_count ? { name: entry.unit_name, count: entry.unit_count } : null
}

/** Parse user input like "12,5" or "12.5" (Dutch keyboards use a comma). */
export function parseNumber(input: string): number {
  const n = parseFloat(input.replace(',', '.'))
  return Number.isFinite(n) ? n : NaN
}
