// The Weight card on Stats: which weigh-ins it shows, the change and the
// progress towards the calculator's target. Pure functions, so the card
// only draws what these return.
import { addDays, dayMonth, fromISODay } from './dates'
import type { Profile, Weight } from './types'

/** Without a plan, the card looks back this many days (12 weeks, today included). */
export const NO_PLAN_DAYS = 84

export interface WeightPoint extends Weight {
  /** Days since the chart's first day. */
  x: number
}

export interface WeightTarget {
  kg: number
  goal: 'lose' | 'gain'
  /** Kilograms from the start to the target. */
  total: number
  /** Kilograms done so far, between 0 and total. */
  done: number
  toGo: number
}

export interface WeightCard {
  /** The chart's first day: the plan's start, or 12 weeks ago without a plan. */
  from: string
  /** Days from `from` to today. */
  span: number
  points: WeightPoint[]
  target: WeightTarget | null
}

/** The day to load weigh-ins from: the plan's start, or 12 weeks back. */
export function weightsFrom(profile: Profile, today: string): string {
  return plan(profile)?.at ?? addDays(today, -(NO_PLAN_DAYS - 1))
}

/** The plan the calculator saved, if there is one. */
function plan(profile: Profile) {
  const { calc_at: at, calc_weight_kg: kg, calc_goal: goal } = profile
  if (!at || kg == null || (goal !== 'lose' && goal !== 'maintain' && goal !== 'gain')) return null
  return { at, kg, goal }
}

export function weightCard(profile: Profile, weights: Weight[], today: string): WeightCard {
  const from = weightsFrom(profile, today)
  const start = plan(profile)
  const inRange = weights.filter((w) => w.day >= from && w.day <= today)
  // The plan's start is the first point, unless you weighed yourself that day.
  const list = start && inRange[0]?.day !== start.at ? [{ day: start.at, kg: start.kg }, ...inRange] : inRange
  const points = list.map((w) => ({ day: w.day, kg: Number(w.kg), x: daysBetween(from, w.day) }))

  let target: WeightTarget | null = null
  const first = points[0]
  const last = points.at(-1)
  const goal = start?.goal
  if (first && last && (goal === 'lose' || goal === 'gain') && profile.calc_target_kg != null) {
    const kg = Number(profile.calc_target_kg)
    const total = Math.abs(first.kg - kg)
    const done = clamp(goal === 'lose' ? first.kg - last.kg : last.kg - first.kg, 0, total)
    target = { kg, goal, total, done, toGo: total - done }
  }
  return { from, span: daysBetween(from, today), points, target }
}

/** "−1.4 kg since 20 Nov", from the first point to the latest; null with fewer than two. */
export function changeLabel(card: WeightCard): string | null {
  const first = card.points[0]
  const last = card.points.at(-1)
  if (!first || !last || card.points.length < 2) return null
  return `${signed(last.kg - first.kg)} kg since ${dayMonth(first.day)}`
}

/** "Weight going down from 82.0 to 80.6 kg since 20 November, with 2.6 kg to go to the 78 kg target" */
export function chartLabel(card: WeightCard): string {
  const first = card.points[0]
  const last = card.points.at(-1)
  if (!first || !last) return 'No weigh-ins yet'
  const since = fromISODay(first.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  const trend =
    card.points.length < 2
      ? `Weight ${weightKg(last.kg)} kg on ${since}`
      : `Weight ${direction(last.kg - first.kg)} from ${weightKg(first.kg)} to ${weightKg(last.kg)} kg since ${since}`
  const { target } = card
  return target ? `${trend}, with ${totalKg(target.toGo)} kg to go to the ${totalKg(target.kg)} kg target` : trend
}

function direction(change: number): string {
  if (Math.abs(change) < 0.05) return 'steady'
  return change < 0 ? 'going down' : 'going up'
}

/** A weight, always with one decimal: "80.6", "82.0". */
export function weightKg(kg: number): string {
  return kg.toFixed(1)
}

/** A total, without a trailing ".0": "4", "2.6", "78". */
export function totalKg(kg: number): string {
  return String(Math.round(kg * 10) / 10)
}

/** With a real minus sign for a loss and "+" for a gain: "−1.4", "+0.8", "0". */
function signed(kg: number): string {
  const rounded = Math.round(kg * 10) / 10
  if (rounded === 0) return '0'
  return `${rounded < 0 ? '−' : '+'}${totalKg(Math.abs(rounded))}`
}

/** The y axis: whole kilograms around the weigh-ins and the target, in at most 4 steps. */
export function yAxis(card: WeightCard): { min: number; max: number; ticks: number[] } {
  const values = card.points.map((p) => p.kg)
  if (card.target) values.push(card.target.kg)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const step = [1, 2, 5, 10, 20, 50].find((s) => Math.ceil(high / s) - Math.floor(low / s) <= 4) ?? 100
  const min = Math.floor(low / step) * step
  const max = Math.max(Math.ceil(high / step) * step, min + step)
  const ticks: number[] = []
  for (let kg = max; kg >= min; kg -= step) ticks.push(kg)
  return { min, max, ticks }
}

/** The x axis: the first day, days in between and "Today", at most 5 labels. */
export function xAxis(card: WeightCard): { x: number; label: string }[] {
  if (card.span === 0) return [{ x: 0, label: 'Today' }]
  const count = Math.min(5, card.span + 1)
  return Array.from({ length: count }, (_, i) => {
    const x = Math.round((i * card.span) / (count - 1))
    return { x, label: x === card.span ? 'Today' : dayMonth(addDays(card.from, x)) }
  })
}

function daysBetween(from: string, to: string): number {
  return Math.round((fromISODay(to).getTime() - fromISODay(from).getTime()) / 86_400_000)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
