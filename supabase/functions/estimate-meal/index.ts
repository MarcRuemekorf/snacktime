// `estimate-meal`: "Log with AI" for src/lib/ai.ts.
//
// Bring your own AI: the provider is whatever the host sets in this function's
// secrets (AI_BASE_URL, AI_API_KEY, AI_MODEL), as long as it speaks the
// Anthropic Messages format. The key stays here and never reaches the phone.
// Only signed-in users can call it: the function checks the session itself.

import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { type AiSettings, estimate, type LibraryFood, type Photo, UnusableAnswerError } from './estimate.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MAX_TEXT = 1000
const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const MAX_LIBRARY = 500

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405)

  // Only signed-in users. Supabase's own check also lets the public app key
  // through, and every request here costs AI credit, so check the session.
  const authorization = req.headers.get('Authorization') ?? ''
  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authorization } },
  })
  const { data: auth } = await supabase.auth.getUser(authorization.replace(/^Bearer /, ''))
  if (!auth.user) return json({ error: 'Sign in first.' }, 401)

  const settings = aiSettings()
  if (!settings) return json({ error: 'not_configured', message: 'AI logging isn’t set up yet.' }, 503)

  let body: { text?: unknown; photo?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'The request isn’t valid JSON.' }, 400)
  }
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, MAX_TEXT) : ''
  const photo = typeof body.photo === 'string' ? parsePhoto(body.photo) : null
  if (body.photo && !photo) return json({ error: 'The photo must be a JPEG, PNG or WebP under 5 MB.' }, 400)
  if (!text && !photo) return json({ error: 'Describe the meal or add a photo.' }, 400)

  // Read the library as the signed-in user, so row-level security applies.
  const { data: library, error } = await supabase
    .from('foods')
    .select('id, name, brand, barcode, kcal_100g, protein_100g, carbs_100g, fat_100g, base_unit, units')
    .order('name')
    .limit(MAX_LIBRARY)
  if (error) return json({ error: 'Couldn’t read your food library.' }, 500)

  try {
    const items = await estimate(settings, text, photo, (library ?? []) as LibraryFood[])
    return json({ items })
  } catch (e) {
    if (e instanceof UnusableAnswerError) return json({ error: e.message }, 422)
    if (e instanceof Anthropic.AuthenticationError) {
      console.error('AI provider rejected the key')
      return json({ error: 'The AI provider rejected the key. Check AI_API_KEY.' }, 502)
    }
    if (e instanceof Anthropic.RateLimitError) {
      // Also a provider's spending limit or empty balance, not only "too many requests".
      console.error('AI provider limit', e.message)
      return json(
        { error: 'The AI provider hit a rate or spending limit. Try again later, or check your AI account.' },
        503,
      )
    }
    // Before APIError: connection errors and timeouts are a subclass of it.
    if (e instanceof Anthropic.APIConnectionError) {
      console.error('AI provider unreachable', e.message)
      return json({ error: 'Couldn’t reach the AI. Try again.' }, 504)
    }
    if (e instanceof Anthropic.APIError) {
      console.error('AI provider error', e.status, e.message)
      return json({ error: `The AI provider returned an error (${e.status}).` }, 502)
    }
    console.error('estimate-meal failed', e)
    return json({ error: 'Something went wrong while estimating.' }, 500)
  }
})

function aiSettings(): AiSettings | null {
  const baseURL = Deno.env.get('AI_BASE_URL')
  const apiKey = Deno.env.get('AI_API_KEY')
  const model = Deno.env.get('AI_MODEL')
  return baseURL && apiKey && model ? { baseURL, apiKey, model } : null
}

/** The app sends the photo as a data: URL (src/lib/ai.ts shrinks it first). */
function parsePhoto(dataUrl: string): Photo | null {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!match) return null
  if ((match[2].length * 3) / 4 > MAX_PHOTO_BYTES) return null
  return { mediaType: match[1] as Photo['mediaType'], base64: match[2] }
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}
