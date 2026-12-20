import { useState } from 'react'
import { saveFood } from '../lib/api'
import { fmt, macrosFor } from '../lib/nutrition'
import type { Food, NewFood } from '../lib/types'
import { MacroPreview } from './AmountSheet'
import Sheet from './Sheet'

/**
 * A product from Open Food Facts that isn't in your foods yet: check its
 * values, save it, then pick the amount. "Edit before saving" opens the full
 * food form for values that are wrong.
 */
export default function NewProductSheet({
  product,
  onSaved,
  onError,
  onEdit,
  onClose,
}: {
  product: NewFood
  onSaved: (food: Food) => void
  onError: (message: string) => void
  onEdit: () => void
  onClose: () => void
}) {
  const [saving, setSaving] = useState(false)
  const base = product.base_unit
  const unit = product.units[0]

  async function save() {
    setSaving(true)
    try {
      onSaved(await saveFood(product))
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e))
      setSaving(false)
    }
  }

  return (
    <Sheet title={product.name} eyebrow="New product" display badge={product.brand} onClose={onClose}>
      <p className="new-product-intro">
        Not in your foods yet. Check the values against the pack, then save it to your foods. You’ll pick the amount
        next.
      </p>

      <span className="eyebrow new-product-per">Per 100 {base}</span>
      <MacroPreview macros={macrosFor(product, 100)} />

      {unit && (
        <div className="product-unit">
          <div>
            <span className="eyebrow">Unit</span>
            <strong>
              1 {unit.name.toLowerCase()} = {fmt(unit.amount)} {base}
            </strong>
          </div>
          <small>From the pack</small>
        </div>
      )}

      <button type="button" className="primary full" onClick={save} disabled={saving}>
        {saving ? 'Saving…' : 'Save to my foods'}
      </button>
      <button type="button" className="hint-link" onClick={onEdit} disabled={saving}>
        Values wrong? <span>Edit before saving</span>
      </button>
    </Sheet>
  )
}
