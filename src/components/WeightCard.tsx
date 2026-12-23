import { useEffect, useState } from 'react'
import { getWeights, saveWeight } from '../lib/api'
import { validWeight } from '../lib/calculator'
import { dayTitle, shortDate, today } from '../lib/dates'
import { fmtInput, parseNumber } from '../lib/nutrition'
import type { Profile, Weight } from '../lib/types'
import {
  type WeightCard as Card,
  changeLabel,
  chartLabel,
  totalKg,
  weightCard,
  weightKg,
  xAxis,
  yAxis,
} from '../lib/weight'
import Sheet from './Sheet'
import { useToast } from './useToast'

/**
 * Your weight on Stats: the latest weigh-in, a line from the plan's start
 * (or the last 12 weeks) to today and the progress towards the target.
 * `weights` is loaded by the page, once, so paging through periods leaves it be.
 */
export default function WeightCard({
  profile,
  weights,
  onSaved,
}: {
  profile: Profile
  weights: Weight[] | null
  onSaved: () => void
}) {
  const [setting, setSetting] = useState(false)
  const [toast, showToast] = useToast()
  const card = weights && weightCard(profile, weights, today())
  const latest = card?.points.at(-1)
  const change = card && changeLabel(card)

  return (
    <section className="card weight-card" aria-label="Weight">
      <div className="weight-head">
        <h2 className="macro-label">Weight</h2>
        <button type="button" className="weight-set" onClick={() => setSetting(true)}>
          Set weight
        </button>
      </div>
      {card &&
        (latest ? (
          <>
            <div className="weight-now">
              <span>
                <strong className="weight-value">{weightKg(latest.kg)}</strong> <span className="weight-unit">kg</span>
              </span>
              {change && <span className="weight-change">{change}</span>}
            </div>
            <WeightChart card={card} />
            {card.target && (
              <div className="weight-progress">
                <span className="bar">
                  <span
                    className="bar-fill"
                    style={{ width: `${(card.target.done / card.target.total || 0) * 100}%` }}
                  />
                </span>
                <div className="weight-progress-text">
                  <span>
                    {totalKg(card.target.done)} of {totalKg(card.target.total)} kg{' '}
                    {card.target.goal === 'lose' ? 'lost' : 'gained'}
                  </span>
                  <span>Target {totalKg(card.target.kg)} kg</span>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="weight-empty">No weigh-ins yet</p>
        ))}
      {setting && (
        <WeightSheet
          onClose={() => setSetting(false)}
          onSaved={() => {
            setSetting(false)
            onSaved()
            showToast('Weight saved', { success: true })
          }}
          onError={(message) => showToast(`Couldn’t save: ${message}`)}
        />
      )}
      {toast}
    </section>
  )
}

// The chart's drawing area, in SVG units. The card is 326 px wide inside on a
// 390 px phone, so these are pixels there; the chart scales along elsewhere.
const WIDTH = 326
const HEIGHT = 172
const LEFT = 26 // room for the y axis labels
const RIGHT = 8 // room for the latest point's marker
const TOP = 8
const BOTTOM = 22 // room for the x axis labels

function WeightChart({ card }: { card: Card }) {
  const y = yAxis(card)
  const toX = (days: number) => LEFT + (card.span ? days / card.span : 0) * (WIDTH - LEFT - RIGHT)
  const toY = (kg: number) => TOP + ((y.max - kg) / (y.max - y.min)) * (HEIGHT - TOP - BOTTOM)
  const points = card.points.map((p) => ({ x: toX(p.x), y: toY(p.kg) }))
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  const first = points[0]
  const last = points.at(-1)
  const base = HEIGHT - BOTTOM
  const targetY = card.target && toY(card.target.kg)

  return (
    <svg className="weight-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={chartLabel(card)}>
      {y.ticks.map((kg) => (
        <g key={kg}>
          <line className="weight-grid" x1={LEFT} x2={WIDTH} y1={toY(kg)} y2={toY(kg)} />
          <text className="weight-axis" x={0} y={toY(kg)} dominantBaseline="middle">
            {kg}
          </text>
        </g>
      ))}
      {xAxis(card).map((tick, i, all) => (
        <text
          key={tick.x}
          className="weight-axis"
          x={toX(tick.x)}
          y={HEIGHT - 4}
          textAnchor={i === 0 ? 'start' : i === all.length - 1 ? 'end' : 'middle'}
        >
          {tick.label}
        </text>
      ))}
      {first && last && points.length > 1 && (
        <>
          <path className="weight-area" d={`${line} L${last.x.toFixed(1)} ${base} L${first.x.toFixed(1)} ${base} Z`} />
          <path className="weight-line" d={line} />
        </>
      )}
      {card.target && targetY != null && (
        <>
          <line className="weight-target" x1={LEFT} x2={WIDTH} y1={targetY} y2={targetY} />
          <text className="weight-axis weight-target-label" x={WIDTH} y={targetY - 6} textAnchor="end">
            {totalKg(card.target.toGo)} kg to go
          </text>
        </>
      )}
      {points.map((p, i) => (
        <circle
          key={card.points[i].day}
          className={i === points.length - 1 ? 'weight-point weight-point-latest' : 'weight-point'}
          cx={p.x}
          cy={p.y}
          r={i === points.length - 1 ? 6 : 4}
        />
      ))}
    </svg>
  )
}

/** Saves a weigh-in for today or an earlier day; picking a day that has one replaces it. */
function WeightSheet({
  onClose,
  onSaved,
  onError,
}: {
  onClose: () => void
  onSaved: () => void
  onError: (message: string) => void
}) {
  const [day, setDay] = useState(today())
  const [input, setInput] = useState('')
  const [all, setAll] = useState<Weight[] | null>(null)
  const [busy, setBusy] = useState(false)

  // Every weigh-in, so the field and the hint know about days outside the chart too.
  // Without them the sheet still works: it just has nothing to prefill.
  useEffect(() => {
    getWeights()
      .then((list) => {
        setAll(list)
        const start = list.find((w) => w.day === today()) ?? list.at(-1)
        if (start) setInput((typed) => typed || fmtWeight(Number(start.kg)))
      })
      .catch(console.error)
  }, [])

  function pick(next: string) {
    // An empty or future value (typed by hand past the picker's max) keeps the day.
    if (!next || next > today()) return
    setDay(next)
    const existing = all?.find((w) => w.day === next)
    if (existing) setInput(fmtWeight(Number(existing.kg)))
  }

  const kg = parseNumber(input)
  const valid = validWeight(kg)
  const before = all?.filter((w) => w.day < day).at(-1)

  async function save() {
    setBusy(true)
    try {
      await saveWeight(day, Math.round(kg * 10) / 10)
      onSaved()
    } catch (e) {
      setBusy(false)
      onError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <Sheet title="Set weight" subtitle={dayTitle(day)} onClose={onClose}>
      <label>
        Day
        <input type="date" value={day} max={today()} onChange={(e) => pick(e.target.value)} />
      </label>
      <label className="amount-input">
        <span className="visually-hidden">Weight in kilograms</span>
        <input
          type="text"
          inputMode="decimal"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onFocus={(e) => e.target.select()}
          style={{ width: `${Math.max(input.length, 2)}ch` }}
          data-autofocus
        />
        <span aria-hidden="true">kg</span>
      </label>
      <p className="small muted">
        {before && `Last time: ${weightKg(Number(before.kg))} kg on ${shortDate(before.day)}. `}
        Weigh at the same time of day for a steadier line.
      </p>
      <button type="button" className="primary full" disabled={!valid || busy} onClick={save}>
        Save weight
      </button>
    </Sheet>
  )
}

/** A weight for the input, written the way you'd type it: "80,6". */
function fmtWeight(kg: number): string {
  return fmtInput(Math.round(kg * 10) / 10)
}
