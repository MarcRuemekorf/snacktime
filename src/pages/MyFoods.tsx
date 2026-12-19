import { ChevronRight, Search, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import FoodForm from '../components/FoodForm'
import SavedHeader from '../components/SavedHeader'
import { useFormPage } from '../components/useFormPage'
import { useToast } from '../components/useToast'
import { listMyFoods } from '../lib/api'
import { fmt, fmtThousands } from '../lib/nutrition'
import { useProfile } from '../lib/profileContext'
import type { Food } from '../lib/types'

const PAGE = 30

/** The foods you created, A–Z, to look through and edit. Search runs on the server. */
export default function MyFoods() {
  const { profile } = useProfile()
  const [query, setQuery] = useState('')
  const [list, setList] = useState<{ foods: Food[]; total: number } | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [toast, showToast] = useToast()
  const { form, openForm, closeForm } = useFormPage<{ initial?: Food; title: string }>()

  // Every new search or reload gets a number; an answer for an older one is dropped,
  // so a slow response can't overwrite the results of what you typed since.
  const latest = useRef(0)
  const load = useCallback(
    (q: string, limit: number) => {
      const request = ++latest.current
      return listMyFoods(profile.id, { query: q, limit })
        .then((result) => {
          if (request === latest.current) setList(result)
        })
        .catch((error) => {
          console.error(error)
          showToast('Couldn’t load your foods')
        })
    },
    [profile.id, showToast],
  )

  // Wait for a pause in typing; the first load and a cleared field go at once.
  useEffect(() => {
    const timer = setTimeout(() => load(query, PAGE), query ? 250 : 0)
    return () => clearTimeout(timer)
  }, [query, load])

  function showMore() {
    if (!list) return
    const request = latest.current
    setLoadingMore(true)
    listMyFoods(profile.id, { query, offset: list.foods.length, limit: PAGE })
      .then((more) => {
        if (request === latest.current) setList({ foods: [...list.foods, ...more.foods], total: more.total })
      })
      .catch((error) => {
        console.error(error)
        showToast('Couldn’t load more foods')
      })
      .finally(() => setLoadingMore(false))
  }

  // After a change, load as many as were shown, so the list keeps its length.
  const reload = () => load(query, Math.max(PAGE, list?.foods.length ?? 0))

  function handleSaved(food: Food) {
    closeForm()
    showToast(`Saved ${food.name}`)
    reload()
  }

  function handleDeleted(food: Food) {
    closeForm()
    showToast(`Deleted ${food.name}`)
    reload()
  }

  if (form) {
    const editing = form.initial
    return (
      <>
        <FoodForm
          initial={form.initial}
          title={form.title}
          addLabel={null}
          onClose={closeForm}
          onSaved={handleSaved}
          onDeleted={editing ? () => handleDeleted(editing) : undefined}
        />
        {toast}
      </>
    )
  }

  const searching = query.trim() !== ''
  const total = list?.total ?? 0

  return (
    <>
      <SavedHeader />

      <label className="search-field">
        <Search size="1.125rem" />
        <span className="visually-hidden">Search your foods</span>
        <input
          type="search"
          placeholder="Search your foods"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query && (
          <button type="button" className="clear" onClick={() => setQuery('')} aria-label="Clear search">
            <X />
          </button>
        )}
      </label>

      {list && total > 0 && (
        <span className="eyebrow section-label">
          <span>
            {searching
              ? `${fmtThousands(total)} ${total === 1 ? 'match' : 'matches'}`
              : `${fmtThousands(total)} ${total === 1 ? 'food' : 'foods'} · A–Z`}
          </span>
          <span>kcal per 100 g</span>
        </span>
      )}

      {list && (
        <div className="rows">
          {list.foods.length === 0 && (
            <p className="row-empty">
              {searching
                ? `No foods match “${query.trim()}”`
                : 'No foods yet. Foods you create or scan are saved here.'}
            </p>
          )}
          {list.foods.map((food) => (
            <button
              type="button"
              key={food.id}
              className="row my-food"
              onClick={() => openForm({ initial: food, title: 'Edit food' })}
            >
              <span className="row-main">
                <span className="row-name">{food.name}</span>
                <span className="row-sub">{subLine(food)}</span>
              </span>
              <span className="row-kcal">
                {fmt(food.kcal_100g, 'kcal')}
                <small>kcal</small>
              </span>
              <span className="row-chevron">
                <ChevronRight />
              </span>
            </button>
          ))}
        </div>
      )}

      {list && list.foods.length < total && (
        <div className="search-more">
          <p className="row-empty" aria-live="polite">
            {fmtThousands(list.foods.length)} of {fmtThousands(total)} foods shown
          </p>
          <button type="button" className="secondary full" onClick={showMore} disabled={loadingMore}>
            {loadingMore ? 'Loading…' : 'Show more'}
          </button>
        </div>
      )}

      {list && (
        <button type="button" className="hint-link" onClick={() => openForm({ title: 'New food' })}>
          Missing one? <span>Create a new food</span>
        </button>
      )}

      {toast}
    </>
  )
}

/** "AH · 1 bowl = 60 g": the brand and the first unit, whichever the food has. */
function subLine(food: Food) {
  const unit = food.units[0]
  const unitText = unit && `1 ${unit.name.toLowerCase()} = ${fmt(unit.amount)} ${food.base_unit}`
  return [food.brand, unitText].filter(Boolean).join(' · ')
}
