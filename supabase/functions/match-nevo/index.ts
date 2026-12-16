// `match-nevo`: typical nutrition values for a product Open Food Facts knows,
// but without values, from RIVM's NEVO table (see match.ts and
// scripts/build-nevo.mjs). Used by the barcode flow in src/pages/AddFood.tsx.
//
// It uses the same AI settings as estimate-meal (AI_BASE_URL, AI_API_KEY,
// AI_MODEL). Only signed-in users can call it: the function checks the session.

import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { type AiSettings, matchNevo } from './match.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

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

  let body: { name?: unknown; brand?: unknown; categories?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'The request isn’t valid JSON.' }, 400)
  }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 200) : ''
  const brand = typeof body.brand === 'string' && body.brand.trim() ? body.brand.trim().slice(0, 100) : null
  const categories = Array.isArray(body.categories)
    ? body.categories
        .filter((c): c is string => typeof c === 'string')
        .slice(0, 30)
        .map((c) => c.slice(0, 80))
    : []
  if (!name && categories.length === 0) return json({ error: 'Send a product name or categories.' }, 400)

  try {
    return json({ match: await matchNevo(settings, { name, brand, categories }) })
  } catch (e) {
    // The app then simply leaves the values for you to fill in, so keep this short.
    if (e instanceof Anthropic.APIError) {
      console.error('AI provider error', e.status, e.message)
      return json({ error: `The AI provider returned an error (${e.status ?? 'no connection'}).` }, 502)
    }
    console.error('match-nevo failed', e)
    return json({ error: 'Something went wrong while matching.' }, 500)
  }
})

function aiSettings(): AiSettings | null {
  const baseURL = Deno.env.get('AI_BASE_URL')
  const apiKey = Deno.env.get('AI_API_KEY')
  const model = Deno.env.get('AI_MODEL')
  return baseURL && apiKey && model ? { baseURL, apiKey, model } : null
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}
