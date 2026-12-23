import { dayMonth } from './dates'
import { fmtInput } from './nutrition'

// The targets calculator: works out daily calories and macros from someone's body,
// daily life and goal. Pure functions only, so the numbers are easy to check by hand.

export type Sex = 'male' | 'female'
export type DailyLife = 'sitting' | 'feet' | 'physical'
export type Workouts = '0' | '1-2' | '3-4' | '5+'
export type Goal = 'lose' | 'maintain' | 'gain'
export type Pace = 'easy' | 'steady' | 'fast'

export interface Body {
  sex: Sex
  age: number
  heightCm: number
  weightKg: number
  dailyLife: DailyLife
  workouts: Workouts
}

// Factors in thousandths and paces in grams keep the sums in whole numbers, so
// floating point can't turn 4 kg at 0.4 kg a week into 10.000001 (and so 11) weeks.
const DAILY_LIFE_BASE: Record<DailyLife, number> = { sitting: 1200, feet: 1350, physical: 1500 }
const WORKOUTS_ADD: Record<Workouts, number> = { '0': 0, '1-2': 100, '3-4': 175, '5+': 250 }

export const PACE_GRAMS: Record<'lose' | 'gain', Record<Pace, number>> = {
  lose: { easy: 250, steady: 400, fast: 600 },
  gain: { easy: 100, steady: 250, fast: 400 },
}

/** A kg of body weight is about 7,700 kcal, so each kg per week is 1,100 kcal a day. */
const KCAL_PER_KG_PER_WEEK = 1100

export const FLOOR_KCAL: Record<Sex, number> = { male: 1500, female: 1200 }

export const LIMITS = {
  age: { min: 15, max: 100 },
  height: { min: 100, max: 250 },
  weight: { min: 30, max: 300 },
}

/** Basal metabolic rate (Mifflin-St Jeor), in kcal a day. */
export function bmr(body: Body): number {
  return 10 * body.weightKg + 6.25 * body.heightCm - 5 * body.age + (body.sex === 'male' ? 5 : -161)
}

/** What keeps the weight steady, rounded to 10 kcal. */
export function maintenance(body: Body): number {
  const factor = DAILY_LIFE_BASE[body.dailyLife] + WORKOUTS_ADD[body.workouts]
  return Math.round((bmr(body) * factor) / 10_000) * 10
}

export interface GoalKcal {
  kcal: number
  /** True when the goal was raised to the safety floor. */
  capped: boolean
}

export function goalKcal(maintenanceKcal: number, sex: Sex, goal: Goal, pace: Pace): GoalKcal {
  let kcal = maintenanceKcal
  if (goal !== 'maintain') {
    const change = (PACE_GRAMS[goal][pace] * KCAL_PER_KG_PER_WEEK) / 1000
    kcal = goal === 'lose' ? kcal - change : kcal + change
  }
  const floor = FLOOR_KCAL[sex]
  return kcal < floor ? { kcal: floor, capped: true } : { kcal, capped: false }
}

/**
 * The kg per week a daily goal really gives, e.g. 0.4. It's the chosen pace, unless the floor
 * changed the goal: then it's slower when losing and faster when gaining.
 */
export function effectivePaceKg(maintenanceKcal: number, kcal: number): number {
  return Math.abs(kcal - maintenanceKcal) / KCAL_PER_KG_PER_WEEK
}

/** Whole weeks to go from one weight to the other on a daily goal. */
export function weeksTo(weightKg: number, targetKg: number, maintenanceKcal: number, kcal: number): number {
  // Whole grams and kcal, so floating point can't add a week.
  const grams = Math.round(Math.abs(targetKg - weightKg) * 1000)
  const kcalPerDay = Math.abs(kcal - maintenanceKcal)
  return Math.ceil((grams * KCAL_PER_KG_PER_WEEK) / (kcalPerDay * 1000))
}

/** Up to this many weeks a plan shows its arrival date; longer ones only say how long. */
export const DATE_MAX_WEEKS = 51

/** How long a plan takes, in words: "about 16 weeks", "about a year", "more than 2 years". */
export function durationText(weeks: number): string {
  if (weeks <= DATE_MAX_WEEKS) return `about ${weeks} weeks`
  if (weeks < 78) return 'about a year'
  if (weeks < 130) return 'about 2 years'
  return 'more than 2 years'
}

export interface Macros {
  protein: number
  carbs: number
  fat: number
}

/** Protein and fat per kg of the target weight; carbs fill the rest of the calories. */
export function macros(kcal: number, weightKg: number): Macros {
  const protein = Math.round(1.8 * weightKg)
  const fat = Math.round(0.8 * weightKg)
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  return { protein, carbs, fat }
}

function within(value: number, limits: { min: number; max: number }): boolean {
  return Number.isFinite(value) && value >= limits.min && value <= limits.max
}

export function validAge(age: number): boolean {
  return Number.isInteger(age) && within(age, LIMITS.age)
}

export function validHeight(cm: number): boolean {
  return within(cm, LIMITS.height)
}

export function validWeight(kg: number): boolean {
  return within(kg, LIMITS.weight)
}

/** A target weight has to be a weight, on the side of the current weight that the goal points to. */
export function validTarget(goal: Goal, weightKg: number, targetKg: number): boolean {
  if (goal === 'maintain') return true
  if (!validWeight(targetKg)) return false
  return goal === 'lose' ? targetKg < weightKg : targetKg > weightKg
}

/**
 * Losing weight needs room under maintenance. When maintenance is at or under the floor, every
 * lose goal would be raised to the floor, which means eating as much as you burn or more.
 */
export function canLose(body: Body): boolean {
  return maintenance(body) > FLOOR_KCAL[body.sex]
}

/** Step 2's answers make a plan: a valid target, and room to lose if that's the goal. */
export function validGoal(body: Body, goal: Goal, targetKg: number): boolean {
  if (goal === 'lose' && !canLose(body)) return false
  return validTarget(goal, body.weightKg, targetKg)
}

/** A kg amount the way the app writes numbers, without trailing zeros: "4", "3,5", "0,25". */
export function formatKg(kg: number): string {
  return fmtInput(Math.round(kg * 100) / 100)
}

/** Rounds to the nearest 0.5 kg, for the short summary in Settings. */
export function halfKg(kg: number): number {
  return Math.round(kg * 2) / 2
}

/** The second line of the Settings card: "22 Dec · lose 4 kg, steady" or "22 Dec · maintain". */
export function summaryLine(day: string, goal: Goal, weightKg: number, targetKg: number | null, pace: Pace): string {
  if (goal === 'maintain' || targetKg == null) return `${dayMonth(day)} · maintain`
  return `${dayMonth(day)} · ${goal} ${formatKg(halfKg(Math.abs(targetKg - weightKg)))} kg, ${pace}`
}
