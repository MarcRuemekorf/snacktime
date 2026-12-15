// "Log with AI": send a description (and optionally a photo) of a meal, get
// back foods with estimated grams.
//
// The work happens in a Supabase Edge Function called `estimate-meal`, so the
// AI provider's API key never reaches the phone. That function also checks
// your own food library first and only estimates foods you don't have yet.

import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Food, NewFood } from './types'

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
  return data as AiEstimate
}

export function isFromLibrary(food: Food | NewFood): food is Food {
  return 'id' in food
}

/**
 * Phone photos are several MB. The AI doesn't need more than ~1568 px on the
 * long side, so resize and re-encode as JPEG before uploading (a data: URL).
 */
async function shrinkPhoto(file: File, maxSide = 1568): Promise<string> {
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
