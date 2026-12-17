import { useRef, useState } from 'react'
import { type AiItem, AiNotSetUpError, estimateMeal, isFromLibrary } from '../lib/ai'
import { addEntries, saveFood } from '../lib/api'
import type { MealType } from '../lib/types'

/** What you typed or photographed in the diary's "What did you eat?" field. */
export interface AiStart {
  text: string
  photo: File | null
}

/**
 * "Log with AI": the description and photo, the AI's answer, and adding it all.
 * The text and photo stay when you go from the result back to the card.
 */
export function useAiLog({
  day,
  meal,
  start,
  showToast,
  onAdded,
}: {
  day: string
  meal: MealType | null
  start?: AiStart | null
  showToast: (text: string) => void
  onAdded: () => void
}) {
  const [text, setText] = useState(start?.text ?? '')
  const [photo, setPhoto] = useState<File | null>(start?.photo ?? null)
  const [busy, setBusy] = useState(false)
  const [items, setItems] = useState<AiItem[] | null>(null) // set = showing the result screen
  const [adjusting, setAdjusting] = useState<number | null>(null) // index of the item being changed
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  async function ask() {
    setBusy(true)
    try {
      setItems((await estimateMeal(text.trim(), photo)).items)
    } catch (e) {
      showToast(e instanceof AiNotSetUpError ? e.message : `AI failed: ${e instanceof Error ? e.message : e}`)
    } finally {
      setBusy(false)
    }
  }

  /** You fixed an amount, so it's no longer a guess. */
  function setGrams(index: number, grams: number) {
    setItems((current) => current?.map((item, i) => (i === index ? { ...item, grams, guessed: false } : item)) ?? null)
    setAdjusting(null)
  }

  /** Save the foods that are new to your library, then log everything in one go. */
  async function addAll() {
    if (!meal || !items) return
    setBusy(true)
    try {
      const entries = await Promise.all(
        items.map(async ({ food, grams }) => ({
          day,
          meal,
          grams,
          food: isFromLibrary(food) ? food : await saveFood(food),
        })),
      )
      await addEntries(entries)
      onAdded()
    } catch (e) {
      showToast(`Couldn't add: ${e instanceof Error ? e.message : e}`)
      setBusy(false)
    }
  }

  return {
    text,
    setText,
    photo,
    setPhoto,
    busy,
    items,
    closeResult: () => setItems(null),
    adjusting: adjusting !== null && items ? { index: adjusting, item: items[adjusting] } : null,
    setAdjusting,
    setGrams,
    ask,
    addAll,
    textareaRef,
  }
}
