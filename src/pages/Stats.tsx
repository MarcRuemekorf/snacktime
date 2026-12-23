import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SwitchOption } from '../components/AmountSheet'
import { MacroCard } from '../components/MacroSummary'
import WeightCard from '../components/WeightCard'
import { getEntriesBetween, getLoggingStreak, getWeights } from '../lib/api'
import { fromISODay, today } from '../lib/dates'
import { fmtThousands, ZERO_MACROS } from '../lib/nutrition'
import { useProfile } from '../lib/profileContext'
import {
  type DayStats,
  type Period,
  type PeriodKind,
  type PeriodStats,
  periodOf,
  periodStats,
  shiftPeriod,
} from '../lib/stats'
import type { DiaryEntry, Weight } from '../lib/types'
import { weightsFrom } from '../lib/weight'

/**
 * How a week or month went: the average per day against your goal, a bar per
 * day, your weight, the average macros, your logging streak and what you logged most.
 * The period is in the URL (?view=month&at=2026-11-01), like the diary's day.
 */
export default function Stats() {
  const { profile } = useProfile()
  const [params, setParams] = useSearchParams()
  const kind: PeriodKind = params.get('view') === 'month' ? 'month' : 'week'
  const period = periodOf(kind, params.get('at') ?? today())

  const [entries, setEntries] = useState<DiaryEntry[] | null>(null)
  const [streak, setStreak] = useState<{ current: number; best: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const { from, to } = period
  useEffect(() => {
    let current = true
    setEntries(null)
    getEntriesBetween(from, to)
      .then((list) => current && setEntries(list))
      .catch((e) => setError(e.message))
    return () => {
      current = false
    }
  }, [from, to])

  useEffect(() => {
    getLoggingStreak().then(setStreak).catch(console.error)
  }, [])

  // Weigh-ins load once per visit, not per period: the weight card is the same on every page.
  const [weights, setWeights] = useState<Weight[] | null>(null)
  const weightsStart = weightsFrom(profile, today())
  const loadWeights = useCallback(() => {
    getWeights(weightsStart).then(setWeights).catch(console.error)
  }, [weightsStart])
  useEffect(loadWeights, [loadWeights])

  function show(nextKind: PeriodKind, day: string) {
    const next = periodOf(nextKind, day)
    const query: Record<string, string> = nextKind === 'month' ? { view: 'month' } : {}
    if (!next.current) query.at = next.from
    setParams(query)
  }

  const stats = entries && periodStats(period, entries, profile.target_kcal)

  return (
    <>
      <h1 className="page-title">Stats</h1>

      <div className="switch switch-on-page" role="radiogroup" aria-label="Period">
        <SwitchOption label="Week" checked={kind === 'week'} onClick={() => show('week', today())} />
        <SwitchOption label="Month" checked={kind === 'month'} onClick={() => show('month', today())} />
      </div>

      <header className="day-nav">
        <button
          type="button"
          className="icon-button"
          onClick={() => show(kind, shiftPeriod(period, -1))}
          aria-label={`Previous ${kind}`}
        >
          <ChevronLeft size="1.125rem" />
        </button>
        <span className="day-label">{period.label}</span>
        <button
          type="button"
          className="icon-button"
          onClick={() => show(kind, shiftPeriod(period, 1))}
          disabled={period.current}
          aria-label={`Next ${kind}`}
        >
          <ChevronRight size="1.125rem" />
        </button>
      </header>

      {error && <p className="row-empty">Couldn’t load your stats: {error}</p>}
      {stats && (
        <>
          <Average period={period} stats={stats} goal={profile.target_kcal} />
          <Chart period={period} days={stats.days} goal={profile.target_kcal} />
          {kind === 'month' && <Weeks stats={stats} />}
          <WeightCard profile={profile} weights={weights} onSaved={loadWeights} />

          <span className="eyebrow section-label">Average macros per day</span>
          <section className="macro-grid stats-macros">
            <MacroCard label="Protein" value={(stats.average ?? ZERO_MACROS).protein} target={profile.target_protein} />
            <MacroCard label="Carbs" value={(stats.average ?? ZERO_MACROS).carbs} target={profile.target_carbs} />
            <MacroCard label="Fat" value={(stats.average ?? ZERO_MACROS).fat} target={profile.target_fat} />
          </section>

          <section className="stats-facts">
            <div className="card">
              <span className="macro-label">Logging streak</span>
              <strong className="display">{streak ? days(streak.current) : '–'}</strong>
              <span>{streak ? `Best so far: ${days(streak.best)}` : ''}</span>
            </div>
            <div className="card">
              <span className="macro-label">Most logged</span>
              <strong className="display">{stats.mostLogged?.name ?? '–'}</strong>
              <span>
                {stats.mostLogged
                  ? `${times(stats.mostLogged.times)}${period.current ? ` this ${kind}` : ''}`
                  : 'Nothing logged yet'}
              </span>
            </div>
          </section>
        </>
      )}
    </>
  )
}

/** The big green card: average kcal per day against the goal. */
function Average({ period, stats, goal }: { period: Period; stats: PeriodStats; goal: number }) {
  const average = stats.average?.kcal ?? null
  const difference = average === null ? 0 : Math.round(average - goal)
  const versus =
    difference === 0
      ? `Right on your ${fmtThousands(goal)} kcal goal`
      : `${fmtThousands(Math.abs(difference))} ${difference > 0 ? 'over' : 'under'} your ${fmtThousands(goal)} kcal goal`
  return (
    <section className="hero stats-hero">
      <div className="hero-top">
        <span className="hero-label">Average per day</span>
        {stats.counted > 0 && (
          <span className="pill">
            {stats.onTarget} of {days(stats.counted)} on target
          </span>
        )}
      </div>
      <span className="display hero-number stats-average">
        {average === null ? '–' : fmtThousands(average)}
        <small>kcal</small>
      </span>
      <span className="hero-sub">
        {average === null ? `No full days logged this ${period.kind} yet` : versus}
        {period.current && ' · today not counted yet'}
      </span>
    </section>
  )
}

/**
 * A bar per day, with the goal as a dashed line. The week shows each day's
 * kcal above its bar; a month has too many bars for that.
 */
function Chart({ period, days: list, goal }: { period: Period; days: DayStats[]; goal: number }) {
  const week = period.kind === 'week'
  // Room above the goal line, and above the highest day for its number.
  const top = Math.max(goal * 1.34, ...list.map((d) => d.kcal * 1.15))
  const now = today()
  const summary = list
    .filter((d) => d.status !== 'empty')
    .map((d) => `${dayName(d.day, week)} ${fmtThousands(d.kcal)}`)
    .join(', ')

  return (
    <section className="card stats-chart" aria-label="Calories per day">
      <div className="stats-chart-head">
        <h2 className="macro-label">Calories per day</h2>
        <span className="stats-goal">Goal {fmtThousands(goal)}</span>
      </div>
      <div
        className={week ? 'stats-plot' : 'stats-plot stats-plot-month'}
        role="img"
        aria-label={summary ? `Calories per day: ${summary}` : 'Nothing logged yet'}
        style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}
      >
        <div className="stats-goal-line" style={{ bottom: `${(goal / top) * 100}%` }} />
        {list.map((d) => (
          <div key={d.day} className="stats-column">
            {week && d.status !== 'empty' && <span>{fmtThousands(d.kcal)}</span>}
            <div className={`stats-bar stats-bar-${d.status}`} style={{ height: `${(d.kcal / top) * 100}%` }}>
              {/* Over target: split at the goal, so the extra shows as stripes on top */}
              {d.status === 'over' && (
                <>
                  <i className="stats-bar-end" />
                  <i className="stats-bar-goal" style={{ height: `${(goal / d.kcal) * 100}%` }} />
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <div
        className="stats-days"
        aria-hidden="true"
        style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}
      >
        {list.map((d, i) => {
          const date = fromISODay(d.day).getDate()
          // A month labels its Mondays-ish (1, 8, 15…) and today, not every day.
          const shown = week || d.day === now || (date % 7 === 1 && Math.abs(fromISODay(now).getDate() - date) > 2)
          return shown ? (
            <span
              key={d.day}
              className={d.day === now ? 'today' : ''}
              style={{ gridColumn: week ? undefined : `${i + 1} / span 3` }}
            >
              {week ? dayName(d.day, true) : date}
            </span>
          ) : null
        })}
      </div>
      <div className="stats-legend">
        <span className="stats-key">
          <i className="stats-bar-on" />
          On target
        </span>
        <span className="stats-key">
          <i className="stats-bar-over" />
          Over
        </span>
        {(!week || list.some((d) => d.status === 'under')) && (
          <span className="stats-key">
            <i className="stats-bar-under" />
            Under
          </span>
        )}
        {period.current && (
          <span className="stats-key">
            <i className="stats-bar-today" />
            Today so far
          </span>
        )}
      </div>
    </section>
  )
}

/** The month's weeks, each with its average. */
function Weeks({ stats }: { stats: PeriodStats }) {
  return (
    <section className="card stats-weeks" aria-label="Average per week">
      <h2 className="macro-label">Average per week</h2>
      {stats.weeks.map((week) => (
        <div key={week.from} className="stats-week">
          <span>
            {week.label}{' '}
            <span className="muted">
              ·{' '}
              {week.current
                ? 'this week'
                : week.counted
                  ? `${week.onTarget} of ${week.counted} on target`
                  : 'nothing logged'}
            </span>
          </span>
          <strong>{week.average === null ? '–' : fmtThousands(week.average)}</strong>
        </div>
      ))}
    </section>
  )
}

const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`
const times = (n: number) => `${n} time${n === 1 ? '' : 's'}`

function dayName(day: string, short: boolean): string {
  return fromISODay(day).toLocaleDateString('en-GB', short ? { weekday: 'short' } : { day: 'numeric', month: 'short' })
}
