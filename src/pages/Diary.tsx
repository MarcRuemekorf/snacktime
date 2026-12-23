import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AiQuickLog from '../components/AiQuickLog'
import { MacroPreview, SwitchOption } from '../components/AmountSheet'
import { useConfirm } from '../components/ConfirmDialog'
import MacroSources, { type Nutrient } from '../components/MacroSources'
import MacroSummary from '../components/MacroSummary'
import MealMenu from '../components/MealMenu'
import Sheet from '../components/Sheet'
import SwipeRow from '../components/SwipeRow'
import { loggedFoodDetail, loggedSavedMealDetail, useAddedToast } from '../components/useAddedToast'
import { useToast } from '../components/useToast'
import {
  addEntry,
  addSavedMealToDiary,
  copyMeal,
  deleteEntries,
  deleteEntry,
  getEntries,
  getFood,
  getMealSuggestions,
  restoreEntry,
  saveMealFromEntries,
  updateEntry,
} from '../lib/api'
import { addDays, dayTitle, today } from '../lib/dates'
import {
  amountIn,
  fmt,
  fmtAmount,
  fmtInput,
  fmtLarge,
  macrosFor,
  parseNumber,
  scaleMacros,
  sumMacros,
  unitOf,
} from '../lib/nutrition'
import { useProfile } from '../lib/profileContext'
import type { Suggestion } from '../lib/suggestions'
import {
  type DiaryEntry,
  type FoodUnit,
  MEAL_LABELS,
  MEAL_SHORT_LABELS,
  MEAL_TYPES,
  type MealType,
  type UnitChoice,
} from '../lib/types'

export default function Diary() {
  const { profile } = useProfile()
  const [params, setParams] = useSearchParams()
  const day = params.get('day') ?? today()

  const [entries, setEntries] = useState<DiaryEntry[]>([])
  const [suggestions, setSuggestions] = useState<Record<MealType, Suggestion[]> | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<DiaryEntry | null>(null)
  // The entry slid open to show Remove; only one at a time
  const [openId, setOpenId] = useState<string | null>(null)
  const [savingMeal, setSavingMeal] = useState<MealType | null>(null)
  const [sources, setSources] = useState<Nutrient | null>(null)
  const [toast, showToast] = useToast()
  // "Logged to …" and "Removed from …" with Undo: one bar, the latest replaces the last
  const [addedToast, showAdded] = useAddedToast()
  const [confirmDialog, confirm] = useConfirm()

  const load = useCallback(async () => {
    const list = await getEntries(day)
    // Suggestions only show in today's empty meals, so other days don't fetch them.
    // Without them the diary still works, so a failure just leaves them out.
    const someEmpty = day === today() && MEAL_TYPES.some((meal) => !list.some((e) => e.meal === meal))
    const usual = someEmpty ? await getMealSuggestions().catch(() => null) : null
    setEntries(list)
    setSuggestions(usual)
    setLoading(false)
  }, [day])

  useEffect(() => {
    load().catch((e) => showToast(`Couldn't load: ${e.message}`))
  }, [load, showToast])

  function goToDay(newDay: string) {
    setOpenId(null)
    setParams(newDay === today() ? {} : { day: newDay })
  }

  // Removed through the edit sheet or by sliding the row: both say the same, with Undo
  async function handleRemoved(removed: DiaryEntry) {
    showAdded({
      title: `Removed from ${MEAL_LABELS[removed.meal].toLowerCase()}`,
      detail: `${removed.food_name} · ${fmtAmount(removed.grams, removed.base_unit, unitOf(removed))} · ${fmt(removed.kcal, 'kcal')} kcal`,
      undo: () =>
        restoreEntry(removed)
          .then(load)
          .catch((e) => showToast(`Couldn't undo: ${e.message}`)),
    })
    await load()
  }

  async function handleSwipeRemove(entry: DiaryEntry) {
    try {
      await deleteEntry(entry.id)
    } catch (e) {
      showToast(`Couldn't remove: ${e instanceof Error ? e.message : e}`)
      return false
    }
    setOpenId(null)
    await handleRemoved(entry)
    return true
  }

  async function handleCopyYesterday(meal: MealType) {
    const count = await copyMeal(addDays(day, -1), day, meal)
    showToast(
      count
        ? `Copied ${count} item${count > 1 ? 's' : ''} from yesterday`
        : `Nothing logged for ${MEAL_LABELS[meal].toLowerCase()} yesterday`,
    )
    await load()
  }

  /** + on a suggestion: log it with the usual amount, as + does on /add. */
  async function handleLogSuggestion(meal: MealType, suggestion: Suggestion) {
    let ids: string[]
    try {
      ids =
        suggestion.kind === 'food'
          ? await addEntry({ day, meal, food: suggestion.food, grams: suggestion.grams, unit: suggestion.unit })
          : await addSavedMealToDiary(suggestion.saved, day, meal)
    } catch (e) {
      return showToast(`Couldn’t log: ${e instanceof Error ? e.message : e}`)
    }
    showAdded({
      title: `Logged to ${MEAL_LABELS[meal].toLowerCase()}`,
      detail:
        suggestion.kind === 'food'
          ? loggedFoodDetail(suggestion.food, suggestion.grams, suggestion.unit)
          : loggedSavedMealDetail(suggestion.saved),
      undo: () =>
        deleteEntries(ids)
          .then(load)
          .catch((e) => showToast(`Couldn't undo: ${e.message}`)),
    })
    await load()
  }

  async function handleClear(meal: MealType) {
    const items = entries.filter((e) => e.meal === meal)
    const name = MEAL_LABELS[meal].toLowerCase()
    const ok = await confirm({
      title: `Clear ${name}?`,
      message: `This removes the ${items.length === 1 ? 'item' : `${items.length} items`} you logged for ${name} on this day.`,
      confirmLabel: 'Clear meal',
    })
    if (!ok) return
    try {
      await deleteEntries(items.map((e) => e.id))
      showToast(`Cleared ${name}`)
    } catch (e) {
      showToast(`Couldn't clear: ${e instanceof Error ? e.message : e}`)
    }
    await load()
  }

  return (
    <>
      <header className="day-nav">
        <button
          type="button"
          className="icon-button"
          onClick={() => goToDay(addDays(day, -1))}
          aria-label="Previous day"
        >
          <ChevronLeft size="1.125rem" />
        </button>
        <button type="button" className="day-label" onClick={() => goToDay(today())}>
          {dayTitle(day)}
        </button>
        <button type="button" className="icon-button" onClick={() => goToDay(addDays(day, 1))} aria-label="Next day">
          <ChevronRight size="1.125rem" />
        </button>
      </header>

      {/* Calories and macros stay together; "Log with AI" comes after them */}
      <MacroSummary totals={sumMacros(entries)} profile={profile} onShowSources={setSources} />

      <AiQuickLog day={day} />

      {!loading &&
        MEAL_TYPES.map((meal) => (
          <MealSection
            key={meal}
            meal={meal}
            day={day}
            entries={entries.filter((e) => e.meal === meal)}
            suggestions={suggestions?.[meal] ?? []}
            onLogSuggestion={(suggestion) => handleLogSuggestion(meal, suggestion)}
            openId={openId}
            onOpenChange={setOpenId}
            onEdit={(entry) => {
              setOpenId(null)
              setEditing(entry)
            }}
            onRemove={handleSwipeRemove}
            onCopyYesterday={() => handleCopyYesterday(meal)}
            onSaveAsMeal={() => setSavingMeal(meal)}
            onClear={() => handleClear(meal)}
          />
        ))}

      {sources && (
        <MacroSources
          day={day}
          entries={entries}
          profile={profile}
          initial={sources}
          onClose={() => setSources(null)}
        />
      )}

      {editing && (
        <EditEntrySheet
          entry={editing}
          onClose={() => setEditing(null)}
          onSaved={async (movedTo) => {
            setEditing(null)
            if (movedTo) showToast(`Moved to ${MEAL_LABELS[movedTo].toLowerCase()}`)
            await load()
          }}
          onRemoved={async (removed) => {
            setEditing(null)
            await handleRemoved(removed)
          }}
          onError={showToast}
        />
      )}

      {savingMeal && (
        <SaveMealSheet
          meal={savingMeal}
          entries={entries.filter((e) => e.meal === savingMeal)}
          onClose={() => setSavingMeal(null)}
          onSaved={(name) => {
            setSavingMeal(null)
            showToast(`Saved "${name}"`)
          }}
        />
      )}
      {toast}
      {addedToast}
      {confirmDialog}
    </>
  )
}

function MealSection({
  meal,
  day,
  entries,
  suggestions,
  onLogSuggestion,
  openId,
  onOpenChange,
  onEdit,
  onRemove,
  onCopyYesterday,
  onSaveAsMeal,
  onClear,
}: {
  meal: MealType
  day: string
  entries: DiaryEntry[]
  /** What you usually eat then; only shown while the meal is empty. */
  suggestions: Suggestion[]
  onLogSuggestion: (suggestion: Suggestion) => void
  /** The entry slid open to show Remove, in any meal. */
  openId: string | null
  onOpenChange: (id: string | null) => void
  onEdit: (entry: DiaryEntry) => void
  /** Removes a slid-away entry; false if it failed. */
  onRemove: (entry: DiaryEntry) => Promise<boolean>
  onCopyYesterday: () => void
  onSaveAsMeal: () => void
  onClear: () => void
}) {
  const total = sumMacros(entries)
  const addLink = `/add/${meal}?day=${day}`
  const empty = entries.length === 0
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <section className={menuOpen ? 'meal card meal-menu-open' : 'meal card'}>
      <header className="meal-header">
        <h2>{MEAL_LABELS[meal]}</h2>
        {entries.length > 0 ? (
          <span className="pill">{fmt(total.kcal, 'kcal')} kcal</span>
        ) : (
          <span className="meal-empty">Nothing logged yet</span>
        )}
      </header>

      {entries.map((entry) => (
        <SwipeRow
          key={entry.id}
          label={`Edit ${entry.food_name}, ${fmtAmount(entry.grams, entry.base_unit, unitOf(entry))}, ${fmt(entry.kcal, 'kcal')} kcal`}
          removeLabel={`Remove ${entry.food_name} from log`}
          open={openId === entry.id}
          // Touching a row closes any other open one
          onTouch={() => onOpenChange(openId === entry.id ? openId : null)}
          onOpenChange={(open) => onOpenChange(open ? entry.id : null)}
          onClick={() => onEdit(entry)}
          onRemove={() => onRemove(entry)}
        >
          <span className="entry">
            <span className="entry-name">
              {entry.food_name} <span>· {fmtAmount(entry.grams, entry.base_unit, unitOf(entry))}</span>
            </span>
            <strong>{fmt(entry.kcal, 'kcal')}</strong>
          </span>
        </SwipeRow>
      ))}

      <div className="meal-actions">
        <Link className="add-button" to={addLink}>
          Add log
        </Link>
        <MealMenu
          label={`${MEAL_LABELS[meal]} options`}
          onOpenChange={setMenuOpen}
          items={[
            { label: 'Copy previous meal', icon: 'copy', onSelect: onCopyYesterday },
            { label: 'Save as meal', icon: 'save', disabled: empty, onSelect: onSaveAsMeal },
            { label: 'Clear meal', icon: 'clear', disabled: empty, onSelect: onClear },
          ]}
        />
      </div>

      {empty &&
        suggestions.map((suggestion) => (
          <SuggestionRow
            key={suggestion.kind === 'food' ? `food:${suggestion.food.id}` : `saved:${suggestion.saved.id}`}
            suggestion={suggestion}
            onLog={() => onLogSuggestion(suggestion)}
          />
        ))}
    </section>
  )
}

/** Something you usually eat for this meal. Only the + logs it; the row itself does nothing. */
function SuggestionRow({ suggestion, onLog }: { suggestion: Suggestion; onLog: () => void }) {
  const name = suggestion.kind === 'food' ? suggestion.food.name : suggestion.saved.name
  const macros =
    suggestion.kind === 'food'
      ? macrosFor(suggestion.food, suggestion.grams)
      : sumMacros(suggestion.saved.items.map((i) => macrosFor(i.food, i.grams)))
  const nutrition = `${fmt(macros.kcal, 'kcal')} kcal · ${fmtLarge(macros.protein)} g protein`
  return (
    <div className="suggestion">
      <div className="suggestion-text">
        <span className="suggestion-name">
          <span>{name}</span>
          <span className="suggestion-pill">Suggested</span>
        </span>
        <span className="suggestion-sub">
          {suggestion.kind === 'food'
            ? `${fmtAmount(suggestion.grams, suggestion.food.base_unit, suggestion.unit)} · ${nutrition}`
            : nutrition}
        </span>
      </div>
      <button type="button" className="quick-add" onClick={onLog} aria-label={`Log ${name}`}>
        <Plus />
      </button>
    </div>
  )
}

/** Move a logged item to another meal, change its amount, or remove it. */
function EditEntrySheet({
  entry,
  onClose,
  onSaved,
  onRemoved,
  onError,
}: {
  entry: DiaryEntry
  onClose: () => void
  /** With the new meal when the item moved. */
  onSaved: (movedTo?: MealType) => void
  onRemoved: (entry: DiaryEntry) => void
  onError: (message: string) => void
}) {
  const logged = unitOf(entry)
  const [meal, setMeal] = useState(entry.meal)
  const [foodUnits, setFoodUnits] = useState<FoodUnit[]>([])
  // By name, not the unit itself: the list changes when the food arrives
  const [unitName, setUnitName] = useState(logged?.name)
  const [input, setInput] = useState(fmtInput(logged ? logged.count : entry.grams))
  const [busy, setBusy] = useState(false)

  // The food's units, to edit in any of them. The sheet works without: the food may be
  // deleted or slow, and then you just get fewer options (no toast).
  useEffect(() => {
    if (!entry.food_id) return
    let current = true
    getFood(entry.food_id).then(
      (food) => current && food && setFoodUnits(food.units),
      () => {},
    )
    return () => {
      current = false
    }
  }, [entry.food_id])

  // The unit it was logged in is always there, weighing what the entry says, so the
  // amount reads exactly as logged even if the food's unit changed since.
  const loggedUnit = logged && { name: logged.name, amount: entry.grams / logged.count }
  const units = !loggedUnit
    ? foodUnits
    : foodUnits.some((u) => u.name === loggedUnit.name)
      ? foodUnits.map((u) => (u.name === loggedUnit.name ? loggedUnit : u))
      : [loggedUnit, ...foodUnits]
  const unit = units.find((u) => u.name === unitName)

  const typed = parseNumber(input)
  const grams = unit ? typed * unit.amount : typed
  const valid = grams > 0
  const preview = scaleMacros(entry, valid ? grams / entry.grams : 0)
  const baseName = entry.base_unit === 'ml' ? 'Millilitres' : 'Grams'
  const choice: UnitChoice = unit ? { name: unit.name, count: typed } : null
  const moved = meal !== entry.meal
  // Same unit and count is no change, even if count × weight isn't exactly the logged grams
  const resized = choice?.name !== logged?.name || choice?.count !== logged?.count || (!choice && grams !== entry.grams)

  /** Switch between grams and a unit, keeping about the same amount. */
  function switchUnit(next: FoodUnit | undefined) {
    if (next === unit) return
    setUnitName(next?.name)
    setInput(fmtInput(amountIn(valid ? grams : 0, next)))
  }

  async function save() {
    // Only send what changed: a move alone keeps the amount, unit and macros exactly as logged
    if (moved || resized) {
      setBusy(true)
      try {
        await updateEntry(entry, {
          meal: moved ? meal : undefined,
          ...(resized && { grams, unit: choice }),
        })
      } catch (e) {
        setBusy(false)
        return onError(`Couldn't save: ${e instanceof Error ? e.message : e}`)
      }
    }
    onSaved(moved ? meal : undefined)
  }

  async function remove() {
    setBusy(true)
    try {
      await deleteEntry(entry.id)
    } catch (e) {
      setBusy(false)
      return onError(`Couldn't remove: ${e instanceof Error ? e.message : e}`)
    }
    onRemoved(entry)
  }

  return (
    <Sheet
      eyebrow="Edit log"
      title={entry.food_name}
      subtitle={`${fmt((entry.kcal / entry.grams) * 100, 'kcal')} kcal per 100 ${entry.base_unit}`}
      onClose={onClose}
    >
      <div className="sheet-field">
        <span className="eyebrow" aria-hidden="true">
          Meal
        </span>
        <div className="switch switch-compact" role="radiogroup" aria-label="Meal">
          {MEAL_TYPES.map((m) => (
            <SwitchOption key={m} label={MEAL_SHORT_LABELS[m]} checked={meal === m} onClick={() => setMeal(m)} />
          ))}
        </div>
      </div>
      {units.length > 0 && (
        <div className="sheet-field">
          <span className="eyebrow" aria-hidden="true">
            Amount in
          </span>
          <div className="switch" role="radiogroup" aria-label="Amount in">
            <SwitchOption label={baseName} checked={!unit} onClick={() => switchUnit(undefined)} />
            {units.map((u) => (
              <SwitchOption key={u.name} label={u.name} checked={unit === u} onClick={() => switchUnit(u)} />
            ))}
          </div>
        </div>
      )}
      <label className="amount-input">
        <span className="visually-hidden">Amount in {unit ? unit.name.toLowerCase() : baseName.toLowerCase()}</span>
        <input
          type="text"
          inputMode="decimal"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onFocus={(e) => e.target.select()}
        />
        <span aria-hidden="true">{unit ? unit.name.toLowerCase() : entry.base_unit}</span>
        {unit && valid && (
          <span className="amount-input-equals">
            = {fmt(grams)} {entry.base_unit}
          </span>
        )}
      </label>
      <MacroPreview macros={preview} />
      <button type="button" className="primary full" disabled={!valid || busy} onClick={save}>
        Save changes
      </button>
      <button type="button" className="danger-link" disabled={busy} onClick={remove}>
        Remove from log
      </button>
    </Sheet>
  )
}

/** Store the items of a meal as a reusable saved meal. */
function SaveMealSheet({
  meal,
  entries,
  onClose,
  onSaved,
}: {
  meal: MealType
  entries: DiaryEntry[]
  onClose: () => void
  onSaved: (name: string) => void
}) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    await saveMealFromEntries(name.trim(), meal, entries)
    onSaved(name.trim())
  }

  return (
    <Sheet title={`Save ${MEAL_LABELS[meal].toLowerCase()} as meal`} onClose={onClose}>
      <ul className="plain-list muted">
        {entries.map((e) => (
          <li key={e.id}>
            {fmtAmount(e.grams, e.base_unit, unitOf(e))} {e.food_name}
          </li>
        ))}
      </ul>
      <label>
        Name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Usual breakfast"
          data-autofocus
        />
      </label>
      <button type="button" className="primary full" disabled={!name.trim() || busy} onClick={save}>
        Save meal
      </button>
    </Sheet>
  )
}
