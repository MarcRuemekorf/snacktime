import { useState } from 'react'
import { fmt, macrosFor, parseNumber } from '../lib/nutrition'
import type { Macros, NewFood } from '../lib/types'
import Sheet from './Sheet'

/** Pick how many grams of a food to log, with a live macro preview. */
export default function AmountSheet({
  food,
  initialGrams,
  lastGrams,
  confirmLabel = 'Add',
  confirmDisabled = false,
  onConfirm,
  onClose,
  onEditFood,
}: {
  food: NewFood // a saved Food, or an AI estimate that isn't saved yet
  initialGrams?: number
  /** What you logged for this meal last time, if you did. */
  lastGrams?: number
  confirmLabel?: string
  confirmDisabled?: boolean
  onConfirm: (grams: number) => void
  onClose: () => void
  onEditFood?: () => void
}) {
  const startGrams = initialGrams ?? food.serving_g ?? 100
  const [input, setInput] = useState(String(startGrams))
  const grams = parseNumber(input)
  const valid = grams > 0
  const preview = macrosFor(food, valid ? grams : 0)

  // One-tap amounts: last time, one and two portions, and 100 g.
  const serving = food.serving_g
  const quickAmounts = [...new Set([initialGrams, serving, serving && serving * 2, 100])]
    .filter((g): g is number => Boolean(g))
    .sort((a, b) => a - b)
    .slice(0, 4)

  return (
    <Sheet
      title={food.name}
      badge={food.brand}
      subtitle={`${fmt(food.kcal_100g, 'kcal')} kcal per 100 g${serving ? ` · 1 portion = ${fmt(serving)} g` : ''}`}
      onClose={onClose}
    >
      <label className="amount-input">
        <span className="visually-hidden">Amount in grams</span>
        <input
          type="text"
          inputMode="decimal"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onFocus={(e) => e.target.select()}
          data-autofocus
        />
        <span aria-hidden="true">g</span>
      </label>

      <div className="field-group">
        <div className="segmented">
          {quickAmounts.map((g) => (
            <button
              type="button"
              key={g}
              className={grams === g ? 'active' : ''}
              aria-pressed={grams === g}
              onClick={() => setInput(String(g))}
            >
              {fmt(g)} g
            </button>
          ))}
        </div>
        {lastGrams !== undefined && <span className="small muted">Last time: {fmt(lastGrams)} g</span>}
      </div>

      <MacroPreview macros={preview} />

      <button
        type="button"
        className="primary full"
        disabled={!valid || confirmDisabled}
        onClick={() => onConfirm(grams)}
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
