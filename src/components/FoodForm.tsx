import { ChevronLeft, Plus, X } from 'lucide-react'
import { type FormEvent, useEffect, useId, useState } from 'react'
import type { NevoMatch } from '../lib/ai'
import { deleteFood, saveFood } from '../lib/api'
import { fmt, kcalFromMacros, parseNumber } from '../lib/nutrition'
import { useProfile } from '../lib/profileContext'
import type { BaseUnit, Food, NewFood } from '../lib/types'
import { SwitchOption } from './AmountSheet'
import { useConfirm } from './ConfirmDialog'

const EMPTY: NewFood = {
  name: '',
  brand: null,
  barcode: null,
  kcal_100g: 0,
  protein_100g: 0,
  carbs_100g: 0,
  fat_100g: 0,
  base_unit: 'g',
  units: [],
}

/** A unit row while editing: text as typed, and a key that stays put when rows are removed. */
interface UnitRow {
  key: number
  name: string
  amount: string
}

/**
 * Create or edit a food, as a page of its own. Values are per 100 g, or per
 * 100 ml for drinks; units ("1 bowl = 60 g") let you log in pieces later.
 */
export default function FoodForm({
  initial,
  title,
  fill,
  addLabel,
  onSaved,
  onDeleted,
  onClose,
}: {
  initial?: NewFood | Food
  title: string
  /** Typical values on their way, for a product without any (see matchNevo). Fills the empty fields. */
  fill?: Promise<NevoMatch | null>
  /** For a new food: "Save and add to breakfast". Without it, the button just saves. */
  addLabel?: string | null
  /** `add`: go on to choose an amount. `done`: only saved. */
  onSaved: (food: Food, then: 'add' | 'done') => void
  onDeleted?: () => void
  onClose: () => void
}) {
  const { profile } = useProfile()
  const [confirmDialog, confirm] = useConfirm()
  const id = useId()
  const start = initial ?? EMPTY
  const existing = initial && 'id' in initial ? initial : undefined
  // A brand-new food has all zeros: show empty fields instead of "0".
  const isBlank = [start.kcal_100g, start.protein_100g, start.carbs_100g, start.fat_100g].every((n) => n === 0)
  const str = (n: number) => (isBlank && n === 0 ? '' : String(n))

  const [name, setName] = useState(start.name)
  const [brand, setBrand] = useState(start.brand ?? '')
  const [barcode, setBarcode] = useState(start.barcode ?? '')
  const [baseUnit, setBaseUnit] = useState<BaseUnit>(start.base_unit)
  const [kcal, setKcal] = useState(str(start.kcal_100g))
  const [protein, setProtein] = useState(str(start.protein_100g))
  const [carbs, setCarbs] = useState(str(start.carbs_100g))
  const [fat, setFat] = useState(str(start.fat_100g))
  const [units, setUnits] = useState<UnitRow[]>(() =>
    start.units.map((u, key) => ({ key, name: u.name, amount: String(u.amount) })),
  )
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

  // Sanity check: do the macros roughly add up to the calories?
  const typedKcal = parseNumber(kcal)
  const macroKcal = kcalFromMacros(parseNumber(protein) || 0, parseNumber(carbs) || 0, parseNumber(fat) || 0)
  const mismatch = typedKcal > 20 && Math.abs(macroKcal - typedKcal) / typedKcal > 0.2

  function changeUnit(key: number, change: Partial<UnitRow>) {
    setUnits((rows) => rows.map((row) => (row.key === key ? { ...row, ...change } : row)))
  }

  function addUnit() {
    setUnits((rows) => [...rows, { key: Math.max(-1, ...rows.map((r) => r.key)) + 1, name: '', amount: '' }])
    // Focus the new row's name once it's there.
    setTimeout(() => document.querySelector<HTMLInputElement>(`#${CSS.escape(id)}-units li:last-child input`)?.focus())
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Which button: "Only save the food" says done; Enter and the main button follow addLabel.
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const then = submitter?.value === 'done' || !addLabel ? 'done' : 'add'
    const values = [kcal, protein, carbs, fat].map(parseNumber)
    if (values.some((v) => !(v >= 0))) return setError('Fill in all four values (use 0 if none).')

    // Rows left empty don't count; half-filled ones do need fixing.
    const filledUnits = units.filter((u) => u.name.trim() || u.amount.trim())
    const parsedUnits = filledUnits.map((u) => ({ name: u.name.trim(), amount: parseNumber(u.amount) }))
    if (parsedUnits.some((u) => !u.name || !(u.amount > 0))) {
      return setError(`Give every unit a name and a weight in ${baseUnit}.`)
    }
    const names = parsedUnits.map((u) => u.name.toLowerCase())
    if (new Set(names).size < names.length) return setError('Two units have the same name.')

    const [k, p, c, f] = values.map((v) => Math.round(v * 10) / 10)
    const food: NewFood = {
      name: name.trim(),
      brand: brand.trim() || null,
      barcode: barcode.replace(/\s/g, '') || null,
      kcal_100g: k,
      protein_100g: p,
      carbs_100g: c,
      fat_100g: f,
      base_unit: baseUnit,
      units: parsedUnits,
    }

    setBusy(true)
    setError(null)
    try {
      onSaved(await saveFood(food, existing?.id), then)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Saving failed')
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!existing || !onDeleted) return
    const ok = await confirm({
      title: `Delete ${existing.name}?`,
      message: 'It disappears from the food list and your saved meals, for both of you. Meals you already logged stay.',
      confirmLabel: 'Delete food',
    })
    if (!ok) return
    setBusy(true)
    try {
      await deleteFood(existing.id)
      onDeleted()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Deleting failed')
      setBusy(false)
    }
  }

  // Only whoever added a food may delete it (the database checks this too).
  const canDelete = Boolean(existing && onDeleted && existing.created_by === profile.id)

  return (
    <div className="food-page">
      <header className="food-page-header">
        <button type="button" className="icon-button" onClick={onClose} aria-label="Back">
          <ChevronLeft size="1.125rem" />
        </button>
        <h1>{title}</h1>
      </header>

      {existing && (
        <p className="food-page-note">
          Your food list is shared, so changes show up for both of you. Meals you already logged keep their old values.
        </p>
      )}

      <form className="food-form" onSubmit={handleSubmit}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Griekse yoghurt" required />
        </label>
        <div className="food-form-pair">
          <label>
            Brand
            <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Optional" />
          </label>
          <label>
            Barcode
            <input
              inputMode="numeric"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Optional"
            />
          </label>
        </div>

        <span className="food-form-label">Values per</span>
        <div className="switch switch-on-page" role="radiogroup" aria-label="Values per">
          <SwitchOption label="100 g" checked={baseUnit === 'g'} onClick={() => setBaseUnit('g')} />
          <SwitchOption label="100 ml" checked={baseUnit === 'ml'} onClick={() => setBaseUnit('ml')} />
        </div>

        {fill && (
          <p className="warning small" role="status">
            {filled === 'waiting'
              ? 'Found it, but without nutrition values. Looking up typical values…'
              : filled
                ? `Typical values of “${filled.name}”, from ${filled.source}. Check them against the pack.`
                : 'Found it, but without nutrition values. Fill them in from the pack.'}
          </p>
        )}

        <label className="kcal-field">
          Calories
          <span>
            <input inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="0" />
            <span>kcal</span>
          </span>
        </label>
        <div className="macro-fields">
          <MacroField label="Protein" value={protein} onChange={setProtein} />
          <MacroField label="Carbs" value={carbs} onChange={setCarbs} />
          <MacroField label="Fat" value={fat} onChange={setFat} />
        </div>

        {mismatch && (
          <p className="warning small">
            Heads up: these macros add up to about {fmt(macroKcal, 'kcal')} kcal, not {fmt(typedKcal, 'kcal')}. Worth
            double-checking against the label.
          </p>
        )}

        <span className="food-form-label">Units</span>
        {units.length > 0 && (
          <ul className="unit-rows" id={`${id}-units`}>
            {units.map((row) => (
              <li key={row.key}>
                <label>
                  Unit
                  <input
                    value={row.name}
                    onChange={(e) => changeUnit(row.key, { name: e.target.value })}
                    placeholder="e.g. Piece"
                  />
                </label>
                <label>
                  Weight
                  <span className="unit-amount">
                    <input
                      inputMode="decimal"
                      value={row.amount}
                      onChange={(e) => changeUnit(row.key, { amount: e.target.value })}
                      placeholder="e.g. 120"
                    />
                    <span>{baseUnit}</span>
                  </span>
                </label>
                <button
                  type="button"
                  className="unit-remove"
                  onClick={() => setUnits((rows) => rows.filter((r) => r.key !== row.key))}
                  aria-label={`Remove unit ${row.name}`.trim()}
                >
                  <X size="1rem" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="small muted">
          Optional. Lets you log in pieces, slices or bowls instead of {baseUnit === 'ml' ? 'millilitres' : 'grams'}.
        </p>
        <button type="button" className="add-unit" onClick={addUnit}>
          <Plus size="1rem" />
          Add a unit
        </button>

        {error && <p className="error">{error}</p>}

        <div className="food-form-actions">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Saving…' : existing ? 'Save changes' : (addLabel ?? 'Save food')}
          </button>
          {!existing && addLabel && (
            <button type="submit" value="done" className="link-button" disabled={busy}>
              Only save the food
            </button>
          )}
          {canDelete && (
            <button type="button" className="link-button link-danger" disabled={busy} onClick={handleDelete}>
              Delete food
            </button>
          )}
        </div>
      </form>
      {confirmDialog}
    </div>
  )
}

function MacroField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label>
      {label}
      <span>
        <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" />
        <span>g</span>
      </span>
    </label>
  )
}
