// Asks the AI which foods a meal contains and how much of each, through one
// "report_foods" tool. The tool is never run: its input *is* the answer, so we
// get structured data from every provider that speaks the Anthropic Messages
// format (see issue #5 for which ones).

import Anthropic from '@anthropic-ai/sdk'

/** A food from the user's library, as sent to the AI and returned to the app. */
export interface LibraryFood {
  id: string
  name: string
  brand: string | null
  barcode: string | null
  kcal_100g: number
  protein_100g: number
  carbs_100g: number
  fat_100g: number
  /** Values are per 100 of this: grams, or millilitres for drinks. */
  base_unit: 'g' | 'ml'
  /** Other ways to count it: [{ name: 'Bowl', amount: 60 }] is 60 g (or ml). */
  units: { name: string; amount: number }[]
}

/** The shape src/lib/ai.ts expects: a library food (with id) or a new estimate. */
export interface EstimateItem {
  food: LibraryFood | Omit<LibraryFood, 'id'>
  grams: number
  amount_text: string | null
  guessed: boolean
}

export interface Photo {
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp'
  base64: string
}

export interface AiSettings {
  baseURL: string
  apiKey: string
  model: string
}

/** The AI answered, but not with usable foods (no tool call, or invalid values). */
export class UnusableAnswerError extends Error {}

const TOOL: Anthropic.Tool = {
  name: 'report_foods',
  description:
    'Report every food in the meal with its amount in grams. Always call this tool exactly once, also when the meal has only one food.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            library_id: {
              type: ['string', 'null'],
              description: 'The id of the matching food from the library list, or null for a food not in it.',
            },
            name: { type: 'string', description: 'Short food name, in the language the user wrote in.' },
            grams: {
              type: 'number',
              description: 'Estimated amount eaten, in grams (in ml for a library food measured per 100 ml).',
            },
            amount_text: {
              type: ['string', 'null'],
              description: 'How the user described the amount, e.g. "1 medium" or "a spoon". Null if not described.',
            },
            guessed: {
              type: 'boolean',
              description: 'True when the user gave no clear amount, so the grams are a guess worth checking.',
            },
            kcal_100g: { type: ['number', 'null'], description: 'Per 100 g. Null when library_id is set.' },
            protein_100g: { type: ['number', 'null'], description: 'Per 100 g. Null when library_id is set.' },
            carbs_100g: { type: ['number', 'null'], description: 'Per 100 g. Null when library_id is set.' },
            fat_100g: { type: ['number', 'null'], description: 'Per 100 g. Null when library_id is set.' },
          },
          required: ['library_id', 'name', 'grams', 'amount_text', 'guessed'],
        },
      },
    },
    required: ['items'],
  },
}

const SYSTEM = `You estimate what someone ate, for a calorie and macro tracker.

From the description and/or photo, list each separate food and estimate the grams eaten.
- First look for each food in the user's library below. When one matches, set library_id to its id and leave the per-100 g values null. Prefer the library, also when the brand isn't mentioned.
- Only for foods not in the library: set library_id to null and estimate kcal, protein, carbs and fat per 100 g, using typical values for that food.
- Use a food's units from the library when the user counts in them ("a bowl", "2 slices"): one unit is the listed amount.
- Library foods measured per 100 ml take their amount in ml; everything else in grams.
- Set guessed to true whenever the user didn't state a clear amount and you had to estimate it.

Always answer by calling the report_foods tool, never in plain text.`

/** Ask the AI. Retries once when the answer isn't a usable tool call. */
export async function estimate(
  settings: AiSettings,
  text: string,
  photo: Photo | null,
  library: LibraryFood[],
): Promise<EstimateItem[]> {
  const client = new Anthropic({ baseURL: settings.baseURL, apiKey: settings.apiKey, timeout: 30_000, maxRetries: 0 })

  const content: Anthropic.ContentBlockParam[] = []
  if (photo) {
    content.push({ type: 'image', source: { type: 'base64', media_type: photo.mediaType, data: photo.base64 } })
  }
  content.push({
    type: 'text',
    text: `My food library (id | name | brand | measured in | units):\n${libraryLines(library)}\n\nWhat I ate:\n${text || '(see the photo)'}`,
  })

  for (let attempt = 1; attempt <= 2; attempt++) {
    const response = await client.messages.create({
      model: settings.model,
      max_tokens: 16000,
      system: SYSTEM,
      tools: [TOOL],
      messages: [{ role: 'user', content }],
    })
    const call = response.content.find(
      (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use' && block.name === TOOL.name,
    )
    if (call) return toItems(call.input, library)
    if (response.stop_reason === 'refusal') throw new UnusableAnswerError('The AI declined to answer.')
  }
  throw new UnusableAnswerError('The AI didn’t return any foods. Try describing the meal differently.')
}

function libraryLines(library: LibraryFood[]): string {
  if (library.length === 0) return '(empty)'
  return library
    .map((f) => {
      const units = f.units.map((u) => `${u.name} = ${u.amount} ${f.base_unit}`).join('; ')
      return [f.id, f.name, f.brand ?? '', f.base_unit, units].join(' | ')
    })
    .join('\n')
}

/** Turn the tool input into items, trusting nothing: the AI's output is checked like user input. */
function toItems(input: unknown, library: LibraryFood[]): EstimateItem[] {
  const raw = (input as { items?: unknown })?.items
  if (!Array.isArray(raw)) throw new UnusableAnswerError('The AI’s answer had no list of foods.')
  const byId = new Map(library.map((f) => [f.id, f]))

  const items: EstimateItem[] = []
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue
    const e = entry as Record<string, unknown>
    const grams = positive(e.grams)
    const name = typeof e.name === 'string' ? e.name.trim().slice(0, 120) : ''
    if (!grams || !name) continue
    const amount_text =
      typeof e.amount_text === 'string' && e.amount_text.trim() ? e.amount_text.trim().slice(0, 60) : null
    const guessed = e.guessed === true

    // A library id the AI made up falls through to the estimate below.
    const known = typeof e.library_id === 'string' ? byId.get(e.library_id) : undefined
    if (known) {
      items.push({ food: known, grams, amount_text, guessed })
      continue
    }
    const kcal = nonNegative(e.kcal_100g)
    const protein = nonNegative(e.protein_100g)
    const carbs = nonNegative(e.carbs_100g)
    const fat = nonNegative(e.fat_100g)
    if (kcal === null || protein === null || carbs === null || fat === null) continue
    items.push({
      food: {
        name,
        brand: null,
        barcode: null,
        kcal_100g: kcal,
        protein_100g: protein,
        carbs_100g: carbs,
        fat_100g: fat,
        base_unit: 'g',
        units: [],
      },
      grams,
      amount_text,
      guessed,
    })
  }
  if (items.length === 0 && raw.length > 0) throw new UnusableAnswerError('The AI’s answer had no usable foods.')
  return items
}

function positive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 5000 ? round(value) : null
}

function nonNegative(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 900 ? round(value) : null
}

const round = (value: number) => Math.round(value * 10) / 10
