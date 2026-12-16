import { type FormEvent, useEffect, useState } from 'react'
import type { NevoMatch } from '../lib/ai'
import { saveFood } from '../lib/api'
import { fmt, kcalFromMacros, parseNumber } from '../lib/nutrition'
import type { Food, NewFood } from '../lib/types'
import Sheet from './Sheet'

const EMPTY: NewFood = {
  name: '',
  brand: null,
  barcode: null,
  kcal_100g: 0,
  protein_100g: 0,
  carbs_100g: 0,
  fat_100g: 0,
  serving_g: null,
}

/**
 * Create or edit a food. You can type the values exactly as the label shows
 * them — per 100 g OR per portion — and they're stored per 100 g.
 */
export default function FoodForm({
  initial,
  title,
  fill,
  onSaved,
  onClose,
}: {
  initial?: NewFood | Food
  title: string
  /** Typical values on their way, for a product without any (see matchNevo). Fills the empty fields. */
  fill?: Promise<NevoMatch | null>
  onSaved: (food: Food) => void
  onClose: () => void
}) {
  const start = initial ?? EMPTY
  const existingId = initial && 'id' in initial ? initial.id : undefined
  // A brand-new food has all zeros: show empty fields instead of "0".
  const isBlank = [start.kcal_100g, start.protein_100g, start.carbs_100g, start.fat_100g].every((n) => n === 0)
  const str = (n: number | null) => (n === null || (isBlank && n === 0) ? '' : String(n))

  const [name, setName] = useState(start.name)
  const [brand, setBrand] = useState(start.brand ?? '')
  const [basis, setBasis] = useState<'100g' | 'portion'>('100g')
  const [portion, setPortion] = useState(str(start.serving_g))
  const [kcal, setKcal] = useState(str(start.kcal_100g))
  const [protein, setProtein] = useState(str(start.protein_100g))
  const [carbs, setCarbs] = useState(str(start.carbs_100g))
  const [fat, setFat] = useState(str(start.fat_100g))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [filled, setFilled] = useState<NevoMatch | null | 'waiting'>(fill ? 'waiting' : null)

  useEffect(() => {
    if (!fill) return
    let current = true
    fill
      .catch((e) => {
        console.error(e)
        return null // then you fill them in yourself
      })
      .then((match) => {
        if (!current) return
        setFilled(match)
        if (!match) return
        // Only empty fields: what you typed in the meantime stays.
        const set = (value: number) => (typed: string) => (typed === '' ? String(value) : typed)
        setKcal(set(match.kcal_100g))
        setProtein(set(match.protein_100g))
        setCarbs(set(match.carbs_100g))
        setFat(set(match.fat_100g))
      })
    return () => {
      current = false
    }
  }, [fill])

  const portionGrams = parseNumber(portion)
  // Factor to go from "what you typed" to "per 100 g".
  const toPer100 = basis === 'portion' ? 100 / portionGrams : 1

  /** Switch between per-100g and per-portion; converts values already filled in. */
  function switchBasis(next: '100g' | 'portion') {
    if (next === basis) return
    setBasis(next)
    if (!(portionGrams > 0)) return // no portion size yet: nothing to convert
    const factor = next === 'portion' ? portionGrams / 100 : 100 / portionGrams
    const convert = (v: string) => (v === '' ? v : String(Math.round(parseNumber(v) * factor * 10) / 10))
    setKcal(convert)
    setProtein(convert)
    setCarbs(convert)
    setFat(convert)
  }

  // Sanity check: do the macros roughly add up to the calories?
  const typedKcal = parseNumber(kcal)
  const macroKcal = kcalFromMacros(parseNumber(protein) || 0, parseNumber(carbs) || 0, parseNumber(fat) || 0)
  const mismatch = typedKcal > 20 && Math.abs(macroKcal - typedKcal) / typedKcal > 0.2

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const values = [kcal, protein, carbs, fat].map(parseNumber)
    if (values.some((v) => !(v >= 0))) return setError('Fill in all four values (use 0 if none).')
    if (basis === 'portion' && !(portionGrams > 0)) return setError('Fill in how many grams one portion is.')

    const [k, p, c, f] = values.map((v) => Math.round(v * toPer100 * 10) / 10)
    const food: NewFood = {
      name: name.trim(),
      brand: brand.trim() || null,
      barcode: start.barcode,
      kcal_100g: k,
      protein_100g: p,
      carbs_100g: c,
      fat_100g: f,
      serving_g: portionGrams > 0 ? portionGrams : null,
    }

    setBusy(true)
    setError(null)
    try {
      onSaved(await saveFood(food, existingId))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Saving failed')
      setBusy(false)
    }
  }

  return (
    <Sheet title={title} onClose={onClose} tall>
      <form className="form" onSubmit={handleSubmit}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Brand <span className="muted">(optional)</span>
          <input value={brand} onChange={(e) => setBrand(e.target.value)} />
        </label>
        {start.barcode && <p className="muted small">Barcode {start.barcode}</p>}

        <div className="field-group">
          <span>Values on the label are per</span>
          <div className="segmented">
            <button type="button" className={basis === '100g' ? 'active' : ''} onClick={() => switchBasis('100g')}>
              100 g
            </button>
            <button
              type="button"
              className={basis === 'portion' ? 'active' : ''}
              onClick={() => switchBasis('portion')}
            >
              portion
            </button>
          </div>
        </div>

        <label>
          Portion size in grams <span className="muted">{basis === '100g' ? '(optional)' : ''}</span>
          <input inputMode="decimal" value={portion} onChange={(e) => setPortion(e.target.value)} />
        </label>

        {fill && (
          <p className="warning small" role="status">
            {filled === 'waiting'
              ? 'Found it, but without nutrition values. Looking up typical values…'
              : filled
                ? `Typical values of “${filled.name}”, from ${filled.source}. Check them against the pack.`
                : 'Found it, but without nutrition values. Fill them in from the pack.'}
          </p>
        )}

        <div className="grid-2">
          <NumberField label="Calories (kcal)" value={kcal} onChange={setKcal} />
          <NumberField label="Protein (g)" value={protein} onChange={setProtein} />
          <NumberField label="Carbs (g)" value={carbs} onChange={setCarbs} />
          <NumberField label="Fat (g)" value={fat} onChange={setFat} />
        </div>

        {mismatch && (
          <p className="warning small">
            Heads up: these macros add up to about {fmt(macroKcal, 'kcal')} kcal, not {fmt(typedKcal, 'kcal')}. Worth
            double-checking against the label.
          </p>
        )}
        {error && <p className="error">{error}</p>}

        <button type="submit" className="primary full" disabled={busy}>
          {busy ? 'Saving…' : 'Save food'}
        </button>
      </form>
    </Sheet>
  )
}

function NumberField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label>
      {label}
      <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
