import type { BaseUnit, FoodUnit, Macros, NewFood, UnitChoice } from './types'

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

// Numbers are written the Dutch way: a decimal comma and a thousands dot ("13,5 g", "1.406 kcal").
const oneDecimal = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1, useGrouping: false })
const thousands = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 })

/** Round for display: whole numbers for kcal, one decimal for grams ("13,2", "61"). */
export function fmt(value: number, unit: 'kcal' | 'g' = 'g'): string {
  if (unit === 'kcal') return String(Math.round(value) || 0)
  return oneDecimal.format(Math.round(value * 10) / 10 || 0)
}

/** The big numbers on the macro tiles: whole from 10 g ("128"), one decimal below ("5,4"). */
export function fmtLarge(value: number): string {
  return Math.abs(value) >= 10 ? String(Math.round(value)) : fmt(value)
}

/** "1.406": big numbers such as calories get a thousands separator. */
export function fmtThousands(value: number): string {
  return thousands.format(Math.round(value) || 0)
}

/** A number put into a text field, as you'd type it: "13,5". */
export function fmtInput(value: number): string {
  return String(value).replace('.', ',')
}

/** 0.5 → "½", 1.5 → "1½", 2 → "2": how many of a unit. */
export function fmtCount(count: number): string {
  const whole = Math.floor(count)
  if (count - whole === 0.5) return `${whole || ''}½`
  return fmt(count)
}

/**
 * About the same amount when you switch to a unit, or back to grams (or ml) without one:
 * a count to the nearest half, at least ½, or whole grams (100 when there's nothing to go on).
 */
export function amountIn(grams: number, unit: FoodUnit | undefined): number {
  return unit ? Math.max(0.5, Math.round((grams / unit.amount) * 2) / 2) || 1 : Math.round(grams) || 100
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
