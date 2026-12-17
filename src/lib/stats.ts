// The numbers on the Stats screen, worked out from the diary entries of one
// week or month. Plain functions, so the screen only has to show them.

import { addDays, fromISODay, today, toISODay } from './dates'
import { scaleMacros, sumMacros, ZERO_MACROS } from './nutrition'
import type { DiaryEntry, Macros } from './types'

export type PeriodKind = 'week' | 'month'

/** A day is on target within 5% of the calorie goal, either way. */
export const ON_TARGET_MARGIN = 0.05

export interface Period {
  kind: PeriodKind
  /** First and last day, both included. */
  from: string
  to: string
  /** "This week · 7–13 Dec" or "December 2026" */
  label: string
  /** Today falls in it: there's no next period yet. */
  current: boolean
}

/** The week (Monday to Sunday) or month that `day` falls in. */
export function periodOf(kind: PeriodKind, day: string): Period {
  const date = fromISODay(day)
  if (kind === 'month') {
    const from = toISODay(new Date(date.getFullYear(), date.getMonth(), 1))
    const to = toISODay(new Date(date.getFullYear(), date.getMonth() + 1, 0))
    const label = date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    return { kind, from, to, label, current: from <= today() && today() <= to }
  }
  const from = addDays(day, -((date.getDay() + 6) % 7)) // back to Monday
  const to = addDays(from, 6)
  const current = from <= today() && today() <= to
  const lastWeek = !current && from === addDays(periodOf('week', today()).from, -7)
  const name = current ? 'This week · ' : lastWeek ? 'Last week · ' : ''
  return { kind, from, to, label: name + dayRange(from, to), current }
}

/** A day in the period before (-1) or after (1). */
export function shiftPeriod(period: Period, direction: -1 | 1): string {
  if (period.kind === 'week') return addDays(period.from, 7 * direction)
  const date = fromISODay(period.from)
  return toISODay(new Date(date.getFullYear(), date.getMonth() + direction, 1))
}

/** How a day's bar is drawn. */
export type DayStatus = 'on' | 'over' | 'under' | 'today' | 'empty'

export interface DayStats {
  day: string
  kcal: number
  status: DayStatus
}

export interface WeekStats {
  /** "1–6 Dec" (cut off at the month's edges) */
  label: string
  from: string
  counted: number
  onTarget: number
  /** Average kcal per counted day; null when no day counted yet. */
  average: number | null
  current: boolean
}

export interface PeriodStats {
  days: DayStats[]
  /** Days that count: logged, and over (today doesn't count until tomorrow). */
  counted: number
  onTarget: number
  /** Average per counted day; null when no day counted yet. */
  average: Macros | null
  /** The food you logged most often in the period. */
  mostLogged: { name: string; times: number } | null
  /** The month's weeks so far (only for a month). */
  weeks: WeekStats[]
}

export function periodStats(period: Period, entries: DiaryEntry[], goalKcal: number): PeriodStats {
  const now = today()
  const totals = new Map<string, Macros>()
  for (const entry of entries) totals.set(entry.day, sumMacros([totals.get(entry.day) ?? ZERO_MACROS, entry]))

  const days: DayStats[] = []
  for (let day = period.from; day <= period.to; day = addDays(day, 1)) {
    const kcal = totals.get(day)?.kcal ?? 0
    days.push({ day, kcal, status: statusOf(day, now, totals.has(day), kcal, goalKcal) })
  }
  const done = days.filter((d) => d.status !== 'today' && d.status !== 'empty')
  const counted = done.length

  return {
    days,
    counted,
    onTarget: done.filter((d) => d.status === 'on').length,
    average: counted ? scaleMacros(sumMacros(done.map((d) => totals.get(d.day) ?? ZERO_MACROS)), 1 / counted) : null,
    mostLogged: mostLogged(entries),
    weeks: period.kind === 'month' ? weeksOf(days, now) : [],
  }
}

function statusOf(day: string, now: string, logged: boolean, kcal: number, goal: number): DayStatus {
  if (day === now) return 'today'
  if (day > now || !logged) return 'empty'
  const margin = goal * ON_TARGET_MARGIN
  return kcal > goal + margin ? 'over' : kcal < goal - margin ? 'under' : 'on'
}

/** Monday-to-Sunday weeks within the month, up to this week. */
function weeksOf(days: DayStats[], now: string): WeekStats[] {
  const weeks: WeekStats[] = []
  for (let start = 0; start < days.length; ) {
    const from = days[start].day
    if (from > now) break
    const length = 7 - ((fromISODay(from).getDay() + 6) % 7) // to the next Sunday
    const week = days.slice(start, start + length)
    const done = week.filter((d) => d.status !== 'today' && d.status !== 'empty')
    weeks.push({
      label: dayRange(from, week[week.length - 1].day),
      from,
      counted: done.length,
      onTarget: done.filter((d) => d.status === 'on').length,
      average: done.length ? done.reduce((sum, d) => sum + d.kcal, 0) / done.length : null,
      current: week.some((d) => d.day === now),
    })
    start += length
  }
  return weeks
}

function mostLogged(entries: DiaryEntry[]): { name: string; times: number } | null {
  const counts = new Map<string, { name: string; times: number }>()
  for (const entry of entries) {
    const key = entry.food_id ?? entry.food_name
    const found = counts.get(key)
    if (found) found.times++
    // The entry keeps "Havermout (AH)"; the card shows the food itself.
    else counts.set(key, { name: entry.food_name.replace(/ \([^)]*\)$/, ''), times: 1 })
  }
  let best: { name: string; times: number } | null = null
  for (const food of counts.values()) if (!best || food.times > best.times) best = food
  return best
}

/** "7–13 Dec", or "30 Nov – 6 Dec" across two months. */
function dayRange(from: string, to: string): string {
  const a = fromISODay(from)
  const b = fromISODay(to)
  const month = (d: Date) => d.toLocaleDateString('en-GB', { month: 'short' })
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${month(b)}`
    : `${a.getDate()} ${month(a)} – ${b.getDate()} ${month(b)}`
}
