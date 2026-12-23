import { Sparkles } from 'lucide-react'
import { type AiItem, isFromLibrary } from '../lib/ai'
import { fmt, fmtAmount, macrosFor, sumMacros } from '../lib/nutrition'

/** "Check the amounts": the AI's estimate, one row per food, before anything is logged. */
export default function AiResult({
  text,
  items,
  addLabel,
  canAdd,
  busy,
  onChangeAmount,
  onAdd,
  onEdit,
}: {
  text: string
  items: AiItem[]
  addLabel: string
  canAdd: boolean
  busy: boolean
  onChangeAmount: (index: number) => void
  onAdd: () => void
  onEdit: () => void
}) {
  const total = sumMacros(items.map((item) => macrosFor(item.food, item.grams)))

  return (
    <>
      {text.trim() && (
        <section className="ai-said">
          <span className="eyebrow">
            <Sparkles size="0.75rem" />
            You wrote
          </span>
          <p>{text.trim()}</p>
        </section>
      )}

      <section className="ai-total">
        <span className="ai-total-label">
          AI estimate · {items.length} item{items.length === 1 ? '' : 's'}
        </span>
        <div className="ai-total-numbers">
          <span className="display">
            {fmt(total.kcal, 'kcal')}
            <span className="unit">kcal</span>
          </span>
          <span className="pill">
            P {fmt(total.protein)} · C {fmt(total.carbs)} · F {fmt(total.fat)}
          </span>
        </div>
      </section>

      <span className="eyebrow section-label">
        <span>Check the amounts</span>
        <span>Tap a weight to change it</span>
      </span>

      <div className="rows">
        {items.length === 0 && <p className="row-empty">No foods found. Try describing it differently.</p>}
        {items.map((item, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: AI items have no id, and the list is never reordered or shortened
          <div key={index} className={`row ${item.guessed ? 'row-guessed' : ''}`}>
            <span className="row-main">
              <span className="row-name">{item.food.name}</span>
              <span className="row-sub">
                <ItemDetails item={item} />
              </span>
            </span>
            <button
              type="button"
              className="ai-amount"
              onClick={() => onChangeAmount(index)}
              aria-label={`Change amount of ${item.food.name}, now ${fmt(item.grams)} ${item.food.base_unit === 'ml' ? 'millilitres' : 'grams'}`}
            >
              {fmtAmount(item.grams, item.food.base_unit)}
            </button>
          </div>
        ))}
      </div>

      <div className="ai-result-actions">
        <button type="button" className="primary" disabled={!canAdd || busy || items.length === 0} onClick={onAdd}>
          {busy ? 'Logging…' : addLabel}
        </button>
        <button type="button" className="hint-link" onClick={onEdit}>
          Not right? <span>Edit the description</span>
        </button>
      </div>
    </>
  )
}

/** "Your food · AH · 223 kcal" or "Guessed · “a spoon” · 94 kcal". */
function ItemDetails({ item }: { item: AiItem }) {
  const kcal = `${fmt(macrosFor(item.food, item.grams).kcal, 'kcal')} kcal`
  if (item.guessed) {
    return (
      <>
        <span className="ai-guessed">Guessed</span>
        {item.amount_text ? ` · “${item.amount_text}”` : ''} · {kcal}
      </>
    )
  }
  const source = isFromLibrary(item.food) ? 'Your food' : 'New food'
  const detail = item.amount_text ?? item.food.brand
  return <>{[source, detail, kcal].filter(Boolean).join(' · ')}</>
}
