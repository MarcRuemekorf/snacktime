// Days are stored as 'YYYY-MM-DD' strings in the user's LOCAL time zone.
// (Using toISOString() would give UTC and log late-night snacks on the wrong day.)

export function toISODay(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function fromISODay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function today(): string {
  return toISODay(new Date())
}

export function addDays(day: string, amount: number): string {
  const date = fromISODay(day)
  date.setDate(date.getDate() + amount)
  return toISODay(date)
}

/** "Today", "Yesterday", "Tomorrow" or e.g. "Fri 11 Dec". */
export function dayLabel(day: string): string {
  const now = today()
  if (day === now) return 'Today'
  if (day === addDays(now, -1)) return 'Yesterday'
  if (day === addDays(now, 1)) return 'Tomorrow'
  return shortDate(day)
}

/** "Today · Fri 11 Dec", or just "Mon 7 Dec" for days further away. */
export function dayTitle(day: string): string {
  const label = dayLabel(day)
  const date = shortDate(day)
  return label === date ? date : `${label} · ${date}`
}

/** "Fri 11 Dec" */
export function shortDate(day: string): string {
  return fromISODay(day).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

/** "2 Mar 2027" */
export function fullDate(day: string): string {
  return fromISODay(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** "22 Dec" */
export function dayMonth(day: string): string {
  return fromISODay(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
