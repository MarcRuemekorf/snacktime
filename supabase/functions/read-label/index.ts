// `read-label`: the values of a nutrition table, from a photo of the pack
// (see read.ts). Used by "Scan nutrition label" in src/components/FoodForm.tsx.
//
// It uses the same AI settings as estimate-meal (AI_BASE_URL, AI_API_KEY,
// AI_MODEL). Only signed-in users can call it: the function checks the session.

import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { type AiSettings, type Photo, readLabel, UnreadableLabelError } from './read.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MAX_PHOTO_BYTES = 5 * 1024 * 1024

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405)

  // Only signed-in users: every request here costs AI credit.
  const authorization = req.headers.get('Authorization') ?? ''
  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authorization } },
  })
  const { data: auth } = await supabase.auth.getUser(authorization.replace(/^Bearer /, ''))
  if (!auth.user) return json({ error: 'Sign in first.' }, 401)

  const settings = aiSettings()
  if (!settings) return json({ error: 'not_configured', message: 'AI isn’t set up yet.' }, 503)

  let body: { photo?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'The request isn’t valid JSON.' }, 400)
  }
  const photo = typeof body.photo === 'string' ? parsePhoto(body.photo) : null
  if (!photo) return json({ error: 'Send a photo: a JPEG, PNG or WebP under 5 MB.' }, 400)

  try {
    return json({ values: await readLabel(settings, photo) })
  } catch (e) {
    if (e instanceof UnreadableLabelError) return json({ error: e.message }, 422)
    if (e instanceof Anthropic.RateLimitError) {
      // Also a provider's spending limit or empty balance, not only "too many requests".
      console.error('AI provider limit', e.message)
      return json({ error: 'The AI provider hit a rate or spending limit. Try again later.' }, 503)
    }
    if (e instanceof Anthropic.APIError) {
      console.error('AI provider error', e.status, e.message)
      return json({ error: `The AI provider returned an error (${e.status ?? 'no connection'}).` }, 502)
    }
    console.error('read-label failed', e)
    return json({ error: 'Something went wrong while reading the label.' }, 500)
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
