import { Bookmark, ChevronLeft, ChevronRight, Plus, ScanBarcode, Search, Sparkles, X } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AiLogCard from '../components/AiLogCard'
import AiResult from '../components/AiResult'
import AmountSheet from '../components/AmountSheet'
import FoodForm from '../components/FoodForm'
import MealSelect from '../components/MealSelect'
import { useToast } from '../components/useToast'
import { AiNotSetUpError, estimateMeal, isFromLibrary, type AiItem } from '../lib/ai'
import {
  addEntries,
  addEntry,
  addSavedMealToDiary,
  findFoodByBarcode,
  getRecentFoods,
  getSavedMeals,
  saveFood,
  searchMyFoods,
} from '../lib/api'
import { today } from '../lib/dates'
import { fmt, macrosFor, sumMacros } from '../lib/nutrition'
import { lookupBarcode, searchProducts } from '../lib/openFoodFacts'
import {
  MEAL_LABELS,
  MEAL_TYPES,
  type Food,
  type MealType,
  type NewFood,
  type RecentFood,
  type SavedMeal,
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
 * Without a meal in the URL (the diary's "Log with AI" button) you pick one
 * from the meal dropdown before anything can be added.
 */
export default function AddFood() {
  const { meal: mealParam } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const meal: MealType | null = MEAL_TYPES.includes(mealParam as MealType) ? (mealParam as MealType) : null
  const day = params.get('day') ?? today()
  const dayQuery = day === today() ? '' : `?day=${day}`

  const [recents, setRecents] = useState<RecentFood[]>([])
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([])
  const [query, setQuery] = useState('')
  const [libraryResults, setLibraryResults] = useState<Food[]>([])
  const [offResults, setOffResults] = useState<NewFood[] | null>(null)
  const [busyText, setBusyText] = useState<string | null>(null)

  // Which overlay is open (at most one at a time).
  const [selected, setSelected] = useState<{ food: Food; grams?: number } | null>(null)
  const [form, setForm] = useState<{ initial?: NewFood | Food; title: string } | null>(null)
  const [scanning, setScanning] = useState(false)
  const [toast, showToast] = useToast()

  // Log with AI
  const [aiText, setAiText] = useState('')
  const [aiPhoto, setAiPhoto] = useState<File | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiItems, setAiItems] = useState<AiItem[] | null>(null) // set = showing the result screen
  const [aiAdjusting, setAiAdjusting] = useState<number | null>(null) // index of the item being changed
  const aiTextarea = useRef<HTMLTextAreaElement>(null)

  const loadRecents = useCallback(async () => setRecents(meal ? await getRecentFoods(meal) : []), [meal])

  useEffect(() => {
    loadRecents().catch(console.error)
    getSavedMeals().then(setSavedMeals).catch(console.error)
  }, [loadRecents])

  // Search your own library while typing (it's your own small database, so that's cheap).
  useEffect(() => {
    setOffResults(null)
    if (!query.trim()) return setLibraryResults([])
    const timer = setTimeout(() => searchMyFoods(query).then(setLibraryResults).catch(console.error), 250)
    return () => clearTimeout(timer)
  }, [query])

  // ------------------------------------------------------------ actions

  /** Switch meals in place: replace, so Back still goes straight to the diary. */
  function changeMeal(newMeal: MealType) {
    navigate(`/add/${newMeal}${dayQuery}`, { replace: true })
  }

  async function add(food: Food, grams: number) {
    if (!meal) return
    await addEntry({ day, meal, food, grams })
    setSelected(null)
    showToast(`Added ${fmt(grams)} g ${food.name}`)
    loadRecents()
  }

  async function addSavedMeal(saved: SavedMeal) {
    if (!meal) return
    await addSavedMealToDiary(saved, day, meal)
    showToast(`Added "${saved.name}"`)
    loadRecents()
  }

  /** Barcode → your library first → then Open Food Facts → else empty form. */
  async function handleBarcode(barcode: string) {
    setScanning(false)
    setBusyText('Looking up product…')
    try {
      const known = await findFoodByBarcode(barcode)
      if (known) return setSelected({ food: known })

      const fromOff = await lookupBarcode(barcode)
      if (fromOff) return setForm({ initial: fromOff, title: 'Check and save' })

      showToast('Product not found. Fill in the label once and it’s saved for next time.')
      setForm({ initial: { ...emptyFood(), barcode }, title: 'New product' })
    } catch (e) {
      showToast(`Lookup failed: ${e instanceof Error ? e.message : e}`)
    } finally {
      setBusyText(null)
    }
  }

  async function handleOffSearch() {
    setBusyText('Searching Open Food Facts…')
    try {
      setOffResults(await searchProducts(query.trim()))
    } catch (e) {
      showToast(`Search failed: ${e instanceof Error ? e.message : e}`)
    } finally {
      setBusyText(null)
    }
  }

  async function askAi() {
    setAiBusy(true)
    try {
      const { items } = await estimateMeal(aiText.trim(), aiPhoto)
      setAiItems(items)
    } catch (e) {
      showToast(e instanceof AiNotSetUpError ? e.message : `AI failed: ${e instanceof Error ? e.message : e}`)
    } finally {
      setAiBusy(false)
    }
  }

  /** Save the foods that are new to your library, then log everything in one go. */
  async function addAiItems() {
    if (!meal || !aiItems) return
    setAiBusy(true)
    try {
      const entries = await Promise.all(
        aiItems.map(async ({ food, grams }) => ({
          day,
          meal,
          grams,
          food: isFromLibrary(food) ? food : await saveFood(food),
        })),
      )
      await addEntries(entries)
      navigate(`/${dayQuery}`)
    } catch (e) {
      showToast(`Couldn't add: ${e instanceof Error ? e.message : e}`)
      setAiBusy(false)
    }
  }

  /** "Or describe it to AI" while searching: back to the AI card, ready to type. */
  function switchToAi() {
    setQuery('')
    setTimeout(() => aiTextarea.current?.focus())
  }

  /** Picked a product from Open Food Facts: reuse it if we already saved it. */
  async function pickOffProduct(product: NewFood) {
    const known = product.barcode ? await findFoodByBarcode(product.barcode) : null
    if (known) setSelected({ food: known })
    else setForm({ initial: product, title: 'Check and save' })
  }

  // ------------------------------------------------------------ render

  const searching = query.trim().length > 0
  const mealLabel = meal && MEAL_LABELS[meal].toLowerCase()
  const addLabel = mealLabel ? `Add to ${mealLabel}` : 'Select a meal first'
  // Saved meals for this meal type sit on top of the recents; the rest get their own list.
  const mealsForThisMeal = savedMeals.filter((saved) => saved.meal === meal)
  const otherSavedMeals = savedMeals.filter((saved) => saved.meal !== meal)

  const header = (
    <header className="page-header">
      {aiItems ? (
        <button className="icon-button" onClick={() => setAiItems(null)} aria-label="Back to add food">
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

  if (aiItems) {
    const adjusting = aiAdjusting !== null ? aiItems[aiAdjusting] : null
    return (
      <>
        {header}
        <AiResult
          text={aiText}
          items={aiItems}
          addLabel={
            mealLabel
              ? `Add ${aiItems.length === 1 ? 'it' : `${aiItems.length} items`} to ${mealLabel}`
              : 'Select a meal first'
          }
          canAdd={meal !== null}
          busy={aiBusy}
          onChangeAmount={setAiAdjusting}
          onAdd={addAiItems}
          onEdit={() => setAiItems(null)}
        />
        {adjusting && (
          <AmountSheet
            food={adjusting.food}
            initialGrams={adjusting.grams}
            confirmLabel="Use this amount"
            onConfirm={(grams) => {
              setAiItems(aiItems.map((item, i) => (i === aiAdjusting ? { ...item, grams, guessed: false } : item)))
              setAiAdjusting(null)
            }}
            onClose={() => setAiAdjusting(null)}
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
        <button className="ai-bar" onClick={switchToAi}>
          <Sparkles />
          Or describe it to AI
        </button>
      ) : (
        <AiLogCard
          mealLabel={mealLabel}
          text={aiText}
          onTextChange={setAiText}
          photo={aiPhoto}
          onPhotoChange={setAiPhoto}
          busy={aiBusy}
          onSubmit={askAi}
          textareaRef={aiTextarea}
        />
      )}

      <div className="search-row">
        <label className="search-field">
          <Search size="1.125rem" />
          <span className="visually-hidden">Search your foods</span>
          <input
            type="search"
            placeholder="Search your foods"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {searching && (
            <button className="clear" onClick={() => setQuery('')} aria-label="Clear search">
              <X />
            </button>
          )}
        </label>
        <button className="icon-button icon-button-big" onClick={() => setScanning(true)} aria-label="Scan barcode">
          <ScanBarcode size="1.375rem" />
        </button>
      </div>

      {busyText && <p className="muted center-text">{busyText}</p>}

      {searching ? (
        <>
          <span className="eyebrow section-label">Your foods</span>
          <div className="rows">
            {libraryResults.length === 0 && <p className="row-empty">Not in your foods yet.</p>}
            {libraryResults.map((food) => (
              <FoodRow key={food.id} food={food} grams={food.serving_g ?? 100} onOpen={() => setSelected({ food })} />
            ))}
          </div>

          {offResults === null ? (
            <button className="secondary full" onClick={handleOffSearch}>
              Search Open Food Facts for “{query.trim()}”
            </button>
          ) : (
            <>
              <span className="eyebrow section-label">
                <span>Open Food Facts</span>
                <span>per 100 g</span>
              </span>
              <div className="rows">
                {offResults.length === 0 && <p className="row-empty">No results with nutrition values.</p>}
                {offResults.map((product, i) => (
                  <button key={product.barcode ?? i} className="row" onClick={() => pickOffProduct(product)}>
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
              <SavedMealRow key={saved.id} saved={saved} onAdd={() => addSavedMeal(saved)} />
            ))}
            {recents.length === 0 && mealsForThisMeal.length === 0 && (
              <p className="row-empty">Foods you add to this meal show up here.</p>
            )}
            {recents.map(({ food, lastGrams }) => (
              <FoodRow
                key={food.id}
                food={food}
                grams={lastGrams}
                onOpen={() => setSelected({ food, grams: lastGrams })}
                onQuickAdd={() => add(food, lastGrams)}
              />
            ))}
          </div>

          {otherSavedMeals.length > 0 && (
            <>
              <span className="eyebrow section-label">Other saved meals</span>
              <div className="rows">
                {otherSavedMeals.map((saved) => (
                  <SavedMealRow key={saved.id} saved={saved} onAdd={() => addSavedMeal(saved)} />
                ))}
              </div>
            </>
          )}
        </>
      )}

      <button
        className="hint-link"
        onClick={() => setForm({ title: 'New food', initial: { ...emptyFood(), name: query.trim() } })}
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
          confirmLabel={addLabel}
          confirmDisabled={!meal}
          onConfirm={(grams) => add(selected.food, grams)}
          onClose={() => setSelected(null)}
          onEditFood={() => {
            setForm({ initial: selected.food, title: 'Edit food' })
            setSelected(null)
          }}
        />
      )}

      {form && (
        <FoodForm
          initial={form.initial}
          title={form.title}
          onClose={() => setForm(null)}
          onSaved={(food) => {
            setForm(null)
            setSelected({ food }) // straight on to choosing the amount
          }}
        />
      )}
      {toast}
    </>
  )
}

/** A food in a list: tap the row to choose an amount, tap + to add instantly. */
function FoodRow({
  food,
  grams,
  onOpen,
  onQuickAdd,
}: {
  food: Food
  grams: number
  onOpen: () => void
  onQuickAdd?: () => void
}) {
  const kcal = macrosFor(food, grams).kcal
  return (
    <div className="row">
      <button className="row-main" onClick={onOpen}>
        <span className="row-name">{food.name}</span>
        <span className="row-sub">
          {food.brand ? `${food.brand} · ` : ''}
          {fmt(grams)} g · {fmt(kcal, 'kcal')} kcal
        </span>
      </button>
      {onQuickAdd && (
        <button className="quick-add" onClick={onQuickAdd} aria-label={`Add ${fmt(grams)} g ${food.name}`}>
          <Plus />
        </button>
      )}
    </div>
  )
}

/** A saved meal: one tap on + adds the whole combination. */
function SavedMealRow({ saved, onAdd }: { saved: SavedMeal; onAdd: () => void }) {
  const kcal = sumMacros(saved.items.map((i) => macrosFor(i.food, i.grams))).kcal
  return (
    <div className="row">
      <span className="row-main">
        <span className="row-name">{saved.name}</span>
        <span className="row-sub">
          <span className="row-tag">
            <Bookmark size="0.625rem" />
            Saved meal
          </span>{' '}
          · {saved.items.length} item{saved.items.length === 1 ? '' : 's'} · {fmt(kcal, 'kcal')} kcal
        </span>
      </span>
      <button className="quick-add quick-add-accent" onClick={onAdd} aria-label={`Add ${saved.name}`}>
        <Plus />
      </button>
    </div>
  )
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
    serving_g: null,
  }
}
