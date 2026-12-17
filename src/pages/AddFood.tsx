import { ChevronLeft, ChevronRight, ScanBarcode, Search, Sparkles, X } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AiLogCard from '../components/AiLogCard'
import AiResult from '../components/AiResult'
import AmountSheet from '../components/AmountSheet'
import BrandChips, { type BrandChip } from '../components/BrandChips'
import FoodForm from '../components/FoodForm'
import { FoodRow, SavedMealRow } from '../components/FoodRows'
import MealSelect from '../components/MealSelect'
import { useAddedToast } from '../components/useAddedToast'
import { type AiStart, useAiLog } from '../components/useAiLog'
import { useToast } from '../components/useToast'
import { matchNevo, type NevoMatch } from '../lib/ai'
import {
  addEntry,
  addSavedMealToDiary,
  deleteEntries,
  findFoodByBarcode,
  getRecentFoods,
  getSavedMeals,
  searchMyFoods,
} from '../lib/api'
import { today } from '../lib/dates'
import { fmt, fmtAmount, fmtThousands, macrosFor, sumMacros } from '../lib/nutrition'
import { type BrandFilter, brandKey, lookupBarcode, type ProductSearch, searchProducts } from '../lib/openFoodFacts'
import {
  type Food,
  MEAL_LABELS,
  MEAL_TYPES,
  type MealType,
  type NewFood,
  type RecentFood,
  type SavedMeal,
  type UnitChoice,
} from '../lib/types'

// The scanner (with its ~1 MB engine) only loads when you first tap "Scan barcode".
const BarcodeScanner = lazy(() => import('../components/BarcodeScanner'))

/**
 * Adding food to one meal. In order of speed:
 *   1. Recents for this meal  — one tap on "+" re-adds the amount you used last time
 *   2. Saved meals            — one tap adds the whole combination
 *   3. Log with AI            — describe it, check the grams, add it all at once
 *   4. Search your own library
 *   5. Scan a barcode / search Open Food Facts / create a new food
 *
 * Without a meal in the URL (the diary's "What did you eat?") you pick one
 * from the meal dropdown before anything can be added.
 */
export default function AddFood() {
  const { meal: mealParam } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const meal: MealType | null = MEAL_TYPES.includes(mealParam as MealType) ? (mealParam as MealType) : null
  const day = params.get('day') ?? today()
  const dayQuery = day === today() ? '' : `?day=${day}`

  const [recents, setRecents] = useState<RecentFood[]>([])
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([])
  const [query, setQuery] = useState('')
  const [libraryResults, setLibraryResults] = useState<Food[]>([])
  // The pages loaded so far ("Show more" adds the next one to it).
  const [offResults, setOffResults] = useState<ProductSearch | 'searching' | 'failed' | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  // The last search without a brand filter: its brands stay on screen while you filter.
  const [unfiltered, setUnfiltered] = useState<{ query: string; result: ProductSearch } | null>(null)
  const [brand, setBrand] = useState<BrandFilter | null>(null)
  const [busyText, setBusyText] = useState<string | null>(null)

  // Which overlay is open (at most one at a time).
  const [selected, setSelected] = useState<{ food: Food; grams?: number; unit?: UnitChoice } | null>(null)
  const [form, setForm] = useState<FormState | null>(null)
  const [scanning, setScanning] = useState(false)
  const [toast, showToast] = useToast()
  const [addedToast, showAdded] = useAddedToast()
  // What you added on this visit ("food:<id>" or "saved:<id>" → how often), for the rows' "Added".
  const [added, setAdded] = useState<Map<string, number>>(new Map())

  // Sent from the diary's "What did you eat?": ask the AI right away.
  const location = useLocation()
  const start = (location.state as { ai?: AiStart } | null)?.ai ?? null
  const ai = useAiLog({ day, meal, start, showToast, onAdded: () => navigate(`/${dayQuery}`) })
  const askedFromDiary = useRef(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: only once, for what the diary sent
  useEffect(() => {
    if (!start || askedFromDiary.current) return
    askedFromDiary.current = true
    ai.ask()
    // Forget it, so going back or reloading doesn't ask again.
    navigate(location.pathname + location.search, { replace: true, state: null })
  }, [])

  const loadRecents = useCallback(async () => setRecents(meal ? await getRecentFoods(meal) : []), [meal])

  useEffect(() => {
    loadRecents().catch(console.error)
    getSavedMeals().then(setSavedMeals).catch(console.error)
  }, [loadRecents])

  // Search your own library while typing (it's your own small database, so that's cheap).
  useEffect(() => {
    if (!query.trim()) return setLibraryResults([])
    const timer = setTimeout(() => searchMyFoods(query).then(setLibraryResults).catch(console.error), 250)
    return () => clearTimeout(timer)
  }, [query])

  // Open Food Facts while typing too, but from 3 letters and after a longer pause:
  // it's a free public service. A newer query cancels the request of an older one.
  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) return setOffResults(null)
    // Back to "All": that search is still here.
    if (!brand && unfiltered?.query === q) return setOffResults(unfiltered.result)
    setOffResults('searching')
    const controller = new AbortController()
    const timer = setTimeout(
      () => {
        searchProducts(q, { brand: brand ?? undefined, signal: controller.signal })
          .then((result) => {
            setOffResults(result)
            if (!brand) setUnfiltered({ query: q, result })
          })
          .catch((e) => {
            if (controller.signal.aborted) return
            console.error(e)
            setOffResults('failed')
          })
      },
      brand ? 0 : 500, // a tapped brand searches right away
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, brand, unfiltered])

  // ------------------------------------------------------------ actions

  /** A new search starts without a brand filter. */
  function search(text: string) {
    setQuery(text)
    setBrand(null)
  }

  /** The next page of Open Food Facts results, below the ones already shown. */
  async function showMore() {
    if (typeof offResults !== 'object' || !offResults) return
    const current = offResults
    setLoadingMore(true)
    try {
      const next = await searchProducts(query.trim(), { brand: brand ?? undefined, page: current.page + 1 })
      const shown = new Set(current.products.map((p) => p.barcode))
      const result = {
        ...next,
        products: [...current.products, ...next.products.filter((p) => !p.barcode || !shown.has(p.barcode))],
      }
      // Only if you didn't search for something else meanwhile.
      setOffResults((now) => (now === current ? result : now))
      // Kept for "All", so going back there doesn't lose the pages.
      setUnfiltered((now) => (now?.result === current ? { ...now, result } : now))
    } catch (e) {
      console.error(e)
      showToast('Couldn’t load more from Open Food Facts.')
    } finally {
      setLoadingMore(false)
    }
  }

  /** Filter both lists by a brand chip (null = All). */
  function selectBrand(key: string | null) {
    const off = unfiltered?.result.brands.find((b) => b.key === key)
    // A brand only in your own foods: Open Food Facts gets its usual spellings.
    const name = brandChips.find((b) => b.key === key)?.name ?? ''
    setBrand(key === null ? null : (off ?? { key, name, count: 0, tags: [] }))
  }

  /** Switch meals in place: replace, so Back still goes straight to the diary. */
  function changeMeal(newMeal: MealType) {
    setAdded(new Map())
    navigate(`/add/${newMeal}${dayQuery}`, { replace: true })
  }

  async function add(food: Food, grams: number, unit: UnitChoice = null) {
    if (!meal) return
    const ids = await addEntry({ day, meal, food, grams, unit })
    setSelected(null)
    const key = `food:${food.id}`
    countAdded(key, 1)
    const kcal = fmt(macrosFor(food, grams).kcal, 'kcal')
    showAdded({
      title: `Added to ${mealLabel}`,
      detail: `${food.name} · ${fmtAmount(grams, food.base_unit, unit)} · ${kcal} kcal`,
      undo: () => undo(ids, key, food.name),
    })
    loadRecents()
  }

  async function addSavedMeal(saved: SavedMeal) {
    if (!meal) return
    const ids = await addSavedMealToDiary(saved, day, meal)
    const key = `saved:${saved.id}`
    countAdded(key, 1)
    const kcal = fmt(sumMacros(saved.items.map((i) => macrosFor(i.food, i.grams))).kcal, 'kcal')
    const items = `${saved.items.length} item${saved.items.length === 1 ? '' : 's'}`
    showAdded({
      title: `Added to ${mealLabel}`,
      detail: `${saved.name} · ${items} · ${kcal} kcal`,
      undo: () => undo(ids, key, saved.name),
    })
    loadRecents()
  }

  /** Undo on the "Added" toast: remove exactly the entries that add created. */
  async function undo(ids: string[], key: string, name: string) {
    try {
      await deleteEntries(ids)
      countAdded(key, -1)
      showToast(`Removed ${name}`)
      loadRecents()
    } catch (e) {
      showToast(`Couldn’t undo: ${e instanceof Error ? e.message : e}`)
    }
  }

  function countAdded(key: string, change: number) {
    setAdded((current) => new Map(current).set(key, Math.max(0, (current.get(key) ?? 0) + change)))
  }

  // ------------------------------------------------------------ the food form, as a page

  // The form has its own history entry (?food=…), so Back, the back gesture and
  // the form's own back arrow all close it, back to where you were on this page.
  const formOpen = params.has('food')
  const [scrollBack, setScrollBack] = useState(0)

  function openForm(next: FormState) {
    setScrollBack(window.scrollY)
    setForm(next)
    setParams((current) => {
      const nextParams = new URLSearchParams(current)
      nextParams.set('food', next.initial && 'id' in next.initial ? 'edit' : 'new')
      return nextParams
    })
  }

  function closeForm() {
    if (formOpen)
      navigate(-1) // the effect below then clears the form
    else setForm(null)
  }

  // Back from the form (the address loses ?food=): forget it, and return to the
  // same spot in the list. Only on that change: right after openForm the
  // address may not have ?food= yet.
  const wasOpen = useRef(formOpen)
  useEffect(() => {
    if (wasOpen.current && !formOpen) {
      setForm(null)
      requestAnimationFrame(() => window.scrollTo(0, scrollBack))
    }
    wasOpen.current = formOpen
  }, [formOpen, scrollBack])

  // Opened with ?food= (a reload): the form's data is gone, so drop it quietly.
  const [startedWithForm] = useState(formOpen)
  useEffect(() => {
    if (!startedWithForm) return
    setParams(
      (current) => {
        const nextParams = new URLSearchParams(current)
        nextParams.delete('food')
        return nextParams
      },
      { replace: true },
    )
  }, [startedWithForm, setParams])

  useEffect(() => {
    if (formOpen && form) window.scrollTo(0, 0)
  }, [formOpen, form])

  function handleSaved(food: Food, then: 'add' | 'done') {
    const wasEditing = Boolean(form?.initial && 'id' in form.initial)
    closeForm()
    // Edited from the amount sheet: back to it, with the new values.
    if (wasEditing || then === 'add') setSelected({ food })
    else showToast(`Saved ${food.name}`)
    setLibraryResults((list) => list.map((f) => (f.id === food.id ? food : f)))
    loadRecents()
  }

  function handleDeleted(food: Food) {
    closeForm()
    setSelected(null)
    setLibraryResults((list) => list.filter((f) => f.id !== food.id))
    showToast(`Deleted ${food.name}`)
    loadRecents()
    getSavedMeals().then(setSavedMeals).catch(console.error)
  }

  /** Barcode → your library first → then Open Food Facts → else empty form. */
  async function handleBarcode(barcode: string) {
    setScanning(false)
    setBusyText('Looking up product…')
    try {
      const known = await findFoodByBarcode(barcode)
      if (known) return setSelected({ food: known })

      const fromOff = await lookupBarcode(barcode)
      if (fromOff?.complete) return openForm({ initial: fromOff.food, title: 'Check and save' })
      if (fromOff) {
        // Known, but without values: the closest food in NEVO fills them in while you look.
        const { name, brand } = fromOff.food
        const fill = matchNevo({ name, brand, categories: fromOff.categories })
        return openForm({ initial: fromOff.food, title: 'New product', fill })
      }

      showToast('Product not found. Fill in the label once and it’s saved for next time.')
      openForm({ initial: { ...emptyFood(), barcode }, title: 'New product' })
    } catch (e) {
      showToast(`Lookup failed: ${e instanceof Error ? e.message : e}`)
    } finally {
      setBusyText(null)
    }
  }

  /** "Or describe it to AI" while searching: back to the AI card, ready to type. */
  function switchToAi() {
    search('')
    setTimeout(() => ai.textareaRef.current?.focus())
  }

  /** Picked a product from Open Food Facts: reuse it if we already saved it. */
  async function pickOffProduct(product: NewFood) {
    const known = product.barcode ? await findFoodByBarcode(product.barcode) : null
    if (known) setSelected({ food: known })
    else openForm({ initial: product, title: 'Check and save' })
  }

  // ------------------------------------------------------------ render

  const searching = query.trim().length > 0
  const mealLabel = meal && MEAL_LABELS[meal].toLowerCase()
  const lastOf = (food: Food) => recents.find((r) => r.food.id === food.id)
  const addLabel = mealLabel ? `Add to ${mealLabel}` : 'Select a meal first'
  // Saved meals for this meal type sit on top of the recents; the rest get their own list.
  const mealsForThisMeal = savedMeals.filter((saved) => saved.meal === meal)
  const otherSavedMeals = savedMeals.filter((saved) => saved.meal !== meal)

  // Brand chips: the brands of your own matching foods and of all Open Food Facts matches.
  const offAll = unfiltered?.query === query.trim() ? unfiltered.result : null
  const offSearch = typeof offResults === 'object' ? offResults : null
  const brandChips = mergeBrands(libraryResults, offAll?.brands ?? [])
  const shownLibrary = brand
    ? libraryResults.filter((food) => food.brand && brandKey(food.brand) === brand.key)
    : libraryResults

  const header = (
    <header className="page-header">
      {ai.items ? (
        <button type="button" className="icon-button" onClick={ai.closeResult} aria-label="Back to add food">
          <ChevronLeft size="1.125rem" />
        </button>
      ) : (
        <Link className="icon-button" to={`/${dayQuery}`} aria-label="Back to diary">
          <ChevronLeft size="1.125rem" />
        </Link>
      )}
      <MealSelect value={meal} onChange={changeMeal} />
    </header>
  )

  if (form && formOpen) {
    const editing = form.initial && 'id' in form.initial ? form.initial : null
    return (
      <>
        <FoodForm
          initial={form.initial}
          title={form.title}
          fill={form.fill}
          addLabel={meal ? `Save and add to ${mealLabel}` : null}
          onClose={closeForm}
          onSaved={handleSaved}
          onDeleted={editing ? () => handleDeleted(editing) : undefined}
        />
        {toast}
      </>
    )
  }

  if (ai.items) {
    const { adjusting } = ai
    return (
      <>
        {header}
        <AiResult
          text={ai.text}
          items={ai.items}
          addLabel={
            mealLabel
              ? `Add ${ai.items.length === 1 ? 'it' : `${ai.items.length} items`} to ${mealLabel}`
              : 'Select a meal first'
          }
          canAdd={meal !== null}
          busy={ai.busy}
          onChangeAmount={ai.setAdjusting}
          onAdd={ai.addAll}
          onEdit={ai.closeResult}
        />
        {adjusting && (
          <AmountSheet
            food={adjusting.item.food}
            initialGrams={adjusting.item.grams}
            confirmLabel="Use this amount"
            onConfirm={(grams) => ai.setGrams(adjusting.index, grams)}
            onClose={() => ai.setAdjusting(null)}
          />
        )}
        {toast}
      </>
    )
  }

  return (
    <>
      {header}

      {searching ? (
        <button type="button" className="ai-bar" onClick={switchToAi}>
          <Sparkles />
          Or describe it to AI
        </button>
      ) : (
        <AiLogCard
          mealLabel={mealLabel}
          text={ai.text}
          onTextChange={ai.setText}
          photo={ai.photo}
          onPhotoChange={ai.setPhoto}
          busy={ai.busy}
          onSubmit={ai.ask}
          textareaRef={ai.textareaRef}
        />
      )}

      <div className="search-row">
        <label className="search-field">
          <Search size="1.125rem" />
          <span className="visually-hidden">Search your foods</span>
          <input type="search" placeholder="Search your foods" value={query} onChange={(e) => search(e.target.value)} />
          {searching && (
            <button type="button" className="clear" onClick={() => search('')} aria-label="Clear search">
              <X />
            </button>
          )}
        </label>
        <button
          type="button"
          className="icon-button icon-button-big"
          onClick={() => setScanning(true)}
          aria-label="Scan barcode"
        >
          <ScanBarcode size="1.375rem" />
        </button>
      </div>

      {busyText && <p className="muted center-text">{busyText}</p>}

      {searching ? (
        <>
          {brandChips.length > 0 && (
            <BrandChips
              brands={brandChips}
              total={libraryResults.length + (offAll?.total ?? 0)}
              selected={brand?.key ?? null}
              onSelect={selectBrand}
            />
          )}

          {shownLibrary.length > 0 && (
            <>
              <span className="eyebrow section-label">Your foods</span>
              <div className="rows">
                {shownLibrary.map((food) => {
                  const { grams, unit, lastTime } = startAmount(food, recents)
                  return (
                    <FoodRow
                      key={food.id}
                      food={food}
                      grams={grams}
                      unit={unit}
                      lastTime={lastTime}
                      added={Boolean(added.get(`food:${food.id}`))}
                      onOpen={() => setSelected(lastTime ? { food, grams, unit } : { food })}
                      onQuickAdd={meal ? () => add(food, grams, unit) : undefined}
                    />
                  )
                })}
              </div>
            </>
          )}

          {offResults !== null && (
            <>
              <span className="eyebrow section-label">
                <span>More foods</span>
                <span>per 100 g</span>
              </span>
              <div className="rows" aria-busy={offResults === 'searching'}>
                {offResults === 'searching' && <p className="row-empty">Searching…</p>}
                {offResults === 'failed' && <p className="row-empty">Couldn’t reach Open Food Facts.</p>}
                {offSearch && offSearch.products.length === 0 && (
                  <p className="row-empty">No results with nutrition values.</p>
                )}
                {offSearch?.products.map((product, i) => (
                  <button
                    type="button"
                    key={product.barcode ?? i}
                    className="row"
                    onClick={() => pickOffProduct(product)}
                  >
                    <span className="row-main">
                      <span className="row-name">{product.name}</span>
                      <span className="row-sub">{product.brand}</span>
                    </span>
                    <span className="row-kcal">
                      {fmt(product.kcal_100g, 'kcal')}
                      <small>kcal</small>
                    </span>
                    <span className="row-chevron">
                      <ChevronRight />
                    </span>
                  </button>
                ))}
              </div>
              {offSearch && offSearch.products.length > 0 && (
                <SearchMore search={offSearch} loading={loadingMore} onMore={showMore} />
              )}
            </>
          )}
        </>
      ) : !meal ? (
        <p className="row-empty">Select a meal to see your recent foods and saved meals.</p>
      ) : (
        <>
          <span className="eyebrow section-label">Recent for {mealLabel}</span>
          <div className="rows">
            {mealsForThisMeal.map((saved) => (
              <SavedMealRow
                key={saved.id}
                saved={saved}
                added={Boolean(added.get(`saved:${saved.id}`))}
                onAdd={() => addSavedMeal(saved)}
              />
            ))}
            {recents.length === 0 && mealsForThisMeal.length === 0 && (
              <p className="row-empty">Foods you add to this meal show up here.</p>
            )}
            {recents.map(({ food, lastGrams, lastUnit }) => (
              <FoodRow
                key={food.id}
                food={food}
                grams={lastGrams}
                unit={lastUnit}
                added={Boolean(added.get(`food:${food.id}`))}
                onOpen={() => setSelected({ food, grams: lastGrams, unit: lastUnit })}
                onQuickAdd={() => add(food, lastGrams, lastUnit)}
              />
            ))}
          </div>

          {otherSavedMeals.length > 0 && (
            <>
              <span className="eyebrow section-label">Other saved meals</span>
              <div className="rows">
                {otherSavedMeals.map((saved) => (
                  <SavedMealRow
                    key={saved.id}
                    saved={saved}
                    added={Boolean(added.get(`saved:${saved.id}`))}
                    onAdd={() => addSavedMeal(saved)}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}

      <button
        type="button"
        className="hint-link"
        onClick={() => openForm({ title: 'New food', initial: { ...emptyFood(), name: query.trim() } })}
      >
        Can’t find it? <span>Create a new food</span>
      </button>

      {/* ---------------- overlays ---------------- */}

      {scanning && (
        <Suspense fallback={<div className="scanner" />}>
          <BarcodeScanner
            meal={meal}
            onMealChange={changeMeal}
            onDetected={handleBarcode}
            onClose={() => setScanning(false)}
          />
        </Suspense>
      )}

      {selected && (
        <AmountSheet
          food={selected.food}
          initialGrams={selected.grams}
          initialUnit={selected.unit}
          lastGrams={lastOf(selected.food)?.lastGrams}
          lastUnit={lastOf(selected.food)?.lastUnit}
          confirmLabel={addLabel}
          confirmDisabled={!meal}
          onConfirm={(grams, unit) => add(selected.food, grams, unit)}
          onClose={() => setSelected(null)}
          onEditFood={() => {
            openForm({ initial: selected.food, title: 'Edit food' })
            setSelected(null)
          }}
        />
      )}
      {toast}
      {addedToast}
    </>
  )
}

/**
 * Below the Open Food Facts results: how many of all matches you see, and the
 * next page. The total also counts products without nutrition values, which
 * are never listed, so the last page can end short of it.
 */
function SearchMore({ search, loading, onMore }: { search: ProductSearch; loading: boolean; onMore: () => void }) {
  const shown = search.products.length
  const total = fmtThousands(search.total)
  if (!search.more && shown >= search.total) return null
  return (
    <div className="search-more">
      <p className="row-empty" aria-live="polite">
        {search.more ? `${shown} of ${total} matches shown` : `${shown} of ${total} matches have nutrition values`}
      </p>
      {search.more && (
        <button type="button" className="secondary full" onClick={onMore} disabled={loading}>
          {loading ? 'Loading…' : 'Show more'}
        </button>
      )}
    </div>
  )
}

/**
 * The brands of your own foods, spelled as you wrote them ("AH"), and those of
 * Open Food Facts. A brand in both counts the matches of both. Most matches first.
 */
function mergeBrands(library: Food[], off: BrandFilter[]): BrandChip[] {
  const chips = new Map<string, BrandChip>()
  for (const food of library) {
    if (!food.brand) continue
    const key = brandKey(food.brand)
    const chip = chips.get(key)
    if (chip) chip.count++
    else chips.set(key, { key, name: food.brand, count: 1 })
  }
  for (const brand of off) {
    const chip = chips.get(brand.key)
    if (chip) chip.count += brand.count
    else chips.set(brand.key, { key: brand.key, name: brand.name, count: brand.count })
  }
  return [...chips.values()].sort((a, b) => b.count - a.count)
}

function emptyFood(): NewFood {
  return {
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
}

/**
 * Where a food in the search results starts: the amount you used last time for
 * this meal, else one of its first unit, else 100 g (or ml).
 */
function startAmount(food: Food, recents: RecentFood[]): { grams: number; unit: UnitChoice; lastTime: boolean } {
  const recent = recents.find((r) => r.food.id === food.id)
  if (recent) return { grams: recent.lastGrams, unit: recent.lastUnit, lastTime: true }
  const first = food.units[0]
  if (first) return { grams: first.amount, unit: { name: first.name, count: 1 }, lastTime: false }
  return { grams: 100, unit: null, lastTime: false }
}

interface FormState {
  initial?: NewFood | Food
  title: string
  fill?: Promise<NevoMatch | null>
}
