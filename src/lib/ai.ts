// "Log with AI": send a description (and optionally a photo) of a meal, get
// back foods with estimated grams.
//
// The work happens in a Supabase Edge Function called `estimate-meal`, so the
// AI provider's API key never reaches the phone. That function also checks
// your own food library first and only estimates foods you don't have yet.
// `match-nevo` fills in a scanned product that has no nutrition values, and
// `read-label` reads the nutrition table on a photo of a pack.

import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { BaseUnit, Food, NewFood } from './types'

/** One food the AI recognised. */
export interface AiItem {
  /** A Food (with id) when it matched your library, otherwise the AI's own per-100 g estimate. */
  food: Food | NewFood
  grams: number
  /** How you described the amount, e.g. "1 medium" or "a spoon". */
  amount_text: string | null
  /** True when you didn't give a clear amount, so the grams are a guess worth checking. */
  guessed: boolean
}

export interface AiEstimate {
  items: AiItem[]
}

/** The Edge Function isn't deployed yet. */
export class AiNotSetUpError extends Error {}

export async function estimateMeal(text: string, photo: File | null): Promise<AiEstimate> {
  const body = { text, photo: photo ? await shrinkPhoto(photo) : null }
  const { data, error } = await supabase.functions.invoke('estimate-meal', { body })
  if (error) {
    if (!(error instanceof FunctionsHttpError)) throw error
    const response = error.context as Response
    const detail = (await response.json().catch(() => null)) as { error?: string } | null
    // 404: the function isn't deployed. not_configured: it is, but no AI provider is set.
    if (response.status === 404 || detail?.error === 'not_configured') {
      throw new AiNotSetUpError('AI logging isn’t set up yet.')
    }
    throw new Error(detail?.error ?? error.message)
  }
  // A function deployed before units existed leaves these out: grams, no units.
  const { items } = data as AiEstimate
  return {
    items: items.map((item) => ({
      ...item,
      food: { ...item.food, base_unit: item.food.base_unit ?? 'g', units: item.food.units ?? [] },
    })),
  }
}

/** Typical values from RIVM's NEVO table, per 100 g. */
export interface NevoMatch {
  code: number
  name: string
  kcal_100g: number
  protein_100g: number
  carbs_100g: number
  fat_100g: number
  /** "NEVO-Online 2025 9.0, RIVM, Bilthoven": NEVO's terms ask to name it. */
  source: string
}

/**
 * For a product Open Food Facts knows without nutrition values: the closest
 * food in NEVO (the `match-nevo` Edge Function), or null when nothing fits.
 */
export async function matchNevo(product: { name: string; brand: string | null; categories: string[] }) {
  const { data, error } = await supabase.functions.invoke('match-nevo', { body: product })
  if (error) throw error
  return (data as { match: NevoMatch | null }).match
}

/** A nutrition table as read from a photo: per 100 g, or per 100 ml for drinks. */
export interface LabelValues {
  base_unit: BaseUnit
  kcal_100g: number
  protein_100g: number
  carbs_100g: number
  fat_100g: number
  /** The portion size printed on the label, if any. */
  portion: number | null
}

/** "Scan nutrition label": the `read-label` Edge Function reads the table on the photo. */
export async function readLabel(photo: Blob): Promise<LabelValues> {
  const body = { photo: await shrinkPhoto(photo) }
  const { data, error } = await supabase.functions.invoke('read-label', { body })
  if (error) {
    if (!(error instanceof FunctionsHttpError)) throw error
    const detail = (await (error.context as Response).json().catch(() => null)) as { error?: string } | null
    throw new Error(detail?.error ?? error.message)
  }
  return (data as { values: LabelValues }).values
}

export function isFromLibrary(food: Food | NewFood): food is Food {
  return 'id' in food
}

/**
 * Phone photos are several MB. The AI doesn't need more than ~1568 px on the
 * long side, so resize and re-encode as JPEG before uploading (a data: URL).
 */
async function shrinkPhoto(file: Blob, maxSide = 1568): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser can’t prepare the photo.')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}
