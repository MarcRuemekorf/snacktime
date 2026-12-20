import { Check } from 'lucide-react'
import { useState } from 'react'
import { fmt, fmtAmount, fmtCount, fmtInput, macrosFor, parseNumber } from '../lib/nutrition'
import type { FoodUnit, Macros, NewFood, UnitChoice } from '../lib/types'
import Sheet from './Sheet'

const UNIT_COUNTS = [0.5, 1, 1.5, 2]

/**
 * Pick how much of a food to log, with a live macro preview: in grams (or ml),
 * or in one of the food's units ("1 bowl"). It opens on the unit you used last
 * time, else on the food's first unit.
 */
export default function AmountSheet({
  food,
  initialGrams,
  initialUnit,
  lastGrams,
  lastUnit,
  confirmLabel = 'Add',
  confirmDisabled = false,
  justSaved = false,
  onConfirm,
  onClose,
  onEditFood,
}: {
  food: NewFood // a saved Food, or an AI estimate that isn't saved yet
  initialGrams?: number
  initialUnit?: UnitChoice
  /**
   * What you logged for this meal last time; null if you never did ("First time
   * logging this"). Left out where there's no history, as for an AI estimate.
   */
  lastGrams?: number | null
  lastUnit?: UnitChoice
  confirmLabel?: string
  confirmDisabled?: boolean
  /** The food was saved to your foods just now: say so at the top. */
  justSaved?: boolean
  onConfirm: (grams: number, unit: UnitChoice) => void
  onClose: () => void
  onEditFood?: () => void
}) {
  const base = food.base_unit
  const units = food.units
  const startUnit = initialUnit
    ? units.find((u) => u.name === initialUnit.name)
    : initialGrams === undefined
      ? units[0]
      : undefined
  const [unit, setUnit] = useState<FoodUnit | undefined>(startUnit)
  const [input, setInput] = useState(fmtInput(startUnit ? (initialUnit?.count ?? 1) : (initialGrams ?? 100)))

  const typed = parseNumber(input)
  const grams = unit ? typed * unit.amount : typed
  const valid = grams > 0
  const preview = macrosFor(food, valid ? grams : 0)
  const baseName = base === 'ml' ? 'Millilitres' : 'Grams'

  /** Switch between grams and a unit, keeping about the same amount. */
  function switchUnit(next: FoodUnit | undefined) {
    if (next === unit) return
    setUnit(next)
    const amount = valid ? grams : 0
    if (next) setInput(fmtInput(Math.max(0.5, Math.round((amount / next.amount) * 2) / 2) || 1))
    else setInput(fmtInput(Math.round(amount) || 100))
  }

  // One-tap amounts: ½ to 2 of a unit, or last time, each unit and 100 in grams.
  const quickAmounts = unit
    ? UNIT_COUNTS
    : [...new Set([lastUnit ? undefined : lastGrams, ...units.map((u) => u.amount), 100])]
        .filter((g): g is number => Boolean(g))
        .sort((a, b) => a - b)
        .slice(0, 4)

  const unitsText = units.map((u) => ` · 1 ${u.name.toLowerCase()} = ${fmt(u.amount)} ${base}`).join('')

  return (
    <Sheet
      title={food.name}
      badge={food.brand}
      subtitle={`${fmt(food.kcal_100g, 'kcal')} kcal per 100 ${base}${unitsText}`}
      onClose={onClose}
    >
      {justSaved && (
        <p className="saved-note" role="status">
          <span className="saved-note-check" aria-hidden="true">
            <Check size="0.875rem" />
          </span>
          Saved to your foods
        </p>
      )}

      {units.length > 0 && (
        <div className="switch" role="radiogroup" aria-label="Unit">
          <SwitchOption label={baseName} checked={!unit} onClick={() => switchUnit(undefined)} />
          {units.map((u) => (
            <SwitchOption key={u.name} label={u.name} checked={unit === u} onClick={() => switchUnit(u)} />
          ))}
        </div>
      )}

      <label className="amount-input">
        <span className="visually-hidden">{unit ? `Amount in ${u(unit)}` : `Amount in ${baseName.toLowerCase()}`}</span>
        <input
          type="text"
          inputMode="decimal"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onFocus={(e) => e.target.select()}
          data-autofocus
        />
        <span aria-hidden="true">{unit ? u(unit) : base}</span>
        {unit && valid && (
          <span className="amount-input-equals">
            = {fmt(grams)} {base}
          </span>
        )}
      </label>

      <div className="field-group">
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset can't be a grid of segments like this */}
        <div className="segmented" role="group" aria-label="Quick amounts">
          {quickAmounts.map((n) => (
            <button
              type="button"
              key={n}
              className={typed === n ? 'active' : ''}
              aria-pressed={typed === n}
              onClick={() => setInput(fmtInput(n))}
            >
              {unit ? fmtCount(n) : `${fmt(n)} ${base}`}
            </button>
          ))}
        </div>
        {lastGrams === null && <span className="small muted">First time logging this. Pick any amount.</span>}
        {typeof lastGrams === 'number' && (
          <span className="small muted">Last time: {fmtAmount(lastGrams, base, lastUnit)}</span>
        )}
      </div>

      <MacroPreview macros={preview} />

      <button
        type="button"
        className="primary full"
        disabled={!valid || confirmDisabled}
        onClick={() => onConfirm(grams, unit ? { name: unit.name, count: typed } : null)}
      >
        {confirmLabel}
      </button>
      {onEditFood && (
        <button type="button" className="hint-link" onClick={onEditFood}>
          Wrong values? <span>Edit this food</span>
        </button>
      )}
    </Sheet>
  )
}

/** The unit's name as it reads after a number: "bowl". */
const u = (unit: FoodUnit) => unit.name.toLowerCase()

/** One option of a two-or-more-way switch (role radio, like the design). */
export function SwitchOption({ label, checked, onClick }: { label: string; checked: boolean; onClick: () => void }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a button styled as a segment; a radio input can't look like this
    <button type="button" role="radio" aria-checked={checked} onClick={onClick}>
      {label}
    </button>
  )
}

/** Kcal, protein, carbs and fat as four tiles. */
export function MacroPreview({ macros }: { macros: Macros }) {
  return (
    <div className="preview">
      <div className="preview-kcal">
        <span>Kcal</span>
        <strong>{fmt(macros.kcal, 'kcal')}</strong>
      </div>
      <div>
        <span>Protein</span>
        <strong>{fmt(macros.protein)}</strong>
      </div>
      <div>
        <span>Carbs</span>
        <strong>{fmt(macros.carbs)}</strong>
      </div>
      <div>
        <span>Fat</span>
        <strong>{fmt(macros.fat)}</strong>
      </div>
    </div>
  )
}
