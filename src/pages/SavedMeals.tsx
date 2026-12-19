import { useEffect, useState } from 'react'
import { useConfirm } from '../components/ConfirmDialog'
import SavedHeader from '../components/SavedHeader'
import { deleteSavedMeal, getSavedMeals } from '../lib/api'
import { fmt, fmtAmount, macrosFor, sumMacros } from '../lib/nutrition'
import { MEAL_LABELS, type SavedMeal } from '../lib/types'

/** Overview of saved meals. You create them from the diary ("Save as meal"). */
export default function SavedMeals() {
  const [meals, setMeals] = useState<SavedMeal[] | null>(null)
  const [confirmDialog, confirm] = useConfirm()

  useEffect(() => {
    getSavedMeals().then(setMeals).catch(console.error)
  }, [])

  async function remove(meal: SavedMeal) {
    const ok = await confirm({
      title: `Delete “${meal.name}”?`,
      message: 'Your diary and foods stay as they are.',
      confirmLabel: 'Delete',
    })
    if (!ok) return
    await deleteSavedMeal(meal.id)
    setMeals((current) => current?.filter((m) => m.id !== meal.id) ?? null)
  }

  return (
    <>
      <SavedHeader />

      {meals?.length === 0 && (
        <p className="muted card">
          No saved meals yet. Log a meal in your diary, then tap <strong>Save as meal</strong> to reuse it with one tap.
        </p>
      )}

      {meals?.map((meal) => {
        const total = sumMacros(meal.items.map((i) => macrosFor(i.food, i.grams)))
        return (
          <section key={meal.id} className="saved-meal">
            <header>
              <span className="eyebrow">{meal.meal && MEAL_LABELS[meal.meal]}</span>
              <button type="button" className="saved-meal-delete" onClick={() => remove(meal)}>
                Delete
              </button>
            </header>
            <h2>{meal.name}</h2>
            <span className="saved-meal-items">
              {meal.items.map((item) => `${item.food.name} ${fmtAmount(item.grams, item.food.base_unit)}`).join(' · ')}
            </span>
            <div className="saved-meal-total">
              <span className="display">
                {fmt(total.kcal, 'kcal')}
                <span className="unit">kcal</span>
              </span>
              <span className="pill">
                P {fmt(total.protein)} · C {fmt(total.carbs)} · F {fmt(total.fat)}
              </span>
            </div>
          </section>
        )
      })}
      {confirmDialog}
    </>
  )
}
