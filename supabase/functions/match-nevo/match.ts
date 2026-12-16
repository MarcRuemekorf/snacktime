// Finds the NEVO food (RIVM's Dutch food composition table) that best stands in
// for a product Open Food Facts knows, but without nutrition values.
//
// Words narrow NEVO's ~2,300 foods down to a short list; the AI only picks one
// from that list (or none). The values themselves come from NEVO unchanged, so
// the AI never makes up a number.

import Anthropic from '@anthropic-ai/sdk'
import nevo from './nevo.json' with { type: 'json' }

export interface Product {
  name: string
  brand: string | null
  /** Open Food Facts categories, such as `en:peanut-butters`. */
  categories: string[]
}

interface NevoFood {
  code: number
  name: string
  synonym?: string
  english: string
  kcal: number
  protein: number
  carbs: number
  fat: number
}

/** What src/lib/ai.ts expects. */
export interface NevoMatch {
  code: number
  name: string
  kcal_100g: number
  protein_100g: number
  carbs_100g: number
  fat_100g: number
  source: string
}

export interface AiSettings {
  baseURL: string
  apiKey: string
  model: string
}

const FOODS = nevo.foods as NevoFood[]
const MAX_CANDIDATES = 30

const TOOL: Anthropic.Tool = {
  name: 'pick_food',
  description: 'Report which listed food best represents the product. Always call this tool exactly once.',
  input_schema: {
    type: 'object',
    properties: {
      code: {
        type: ['number', 'null'],
        description: 'The code of the best matching food from the list, or null when none is a reasonable match.',
      },
    },
    required: ['code'],
  },
}

const SYSTEM = `You match a supermarket product to the most similar food in a food composition table, so its typical nutrition values can stand in for the product's missing ones.

- Pick the food whose kcal, protein, carbs and fat per 100 g will be closest to the product's: the same kind of food in the same state (raw, cooked, dried, ready to eat).
- A brand or flavour doesn't need to match; the kind of food does.
- Choose null when no food in the list is a reasonable stand-in. A wrong match is worse than none.

Always answer by calling the pick_food tool, never in plain text.`

/** The best NEVO stand-in for the product, or null. Asks the AI only when there are candidates. */
export async function matchNevo(settings: AiSettings, product: Product): Promise<NevoMatch | null> {
  const candidates = findCandidates(product)
  if (candidates.length === 0) return null

  const client = new Anthropic({ baseURL: settings.baseURL, apiKey: settings.apiKey, timeout: 30_000, maxRetries: 0 })
  const list = candidates
    .map((f) => [f.code, f.name, f.synonym ?? '', f.english, `${f.kcal} kcal`].join(' | '))
    .join('\n')
  const response = await client.messages.create({
    model: settings.model,
    max_tokens: 16000,
    system: SYSTEM,
    tools: [TOOL],
    messages: [
      {
        role: 'user',
        content: `Product: ${product.name}${product.brand ? ` (brand: ${product.brand})` : ''}
Categories: ${product.categories.join(', ') || '(none)'}

Foods (code | Dutch name | synonym | English name | per 100 g):
${list}`,
      },
    ],
  })
  const call = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use' && block.name === TOOL.name,
  )
  const code = (call?.input as { code?: unknown } | undefined)?.code
  // Only a code from the list counts: the AI's answer is checked like user input.
  const food = candidates.find((f) => f.code === code)
  if (!food) return null
  return {
    code: food.code,
    name: food.name,
    kcal_100g: food.kcal,
    protein_100g: food.protein,
    carbs_100g: food.carbs,
    fat_100g: food.fat,
    source: nevo.source,
  }
}

/**
 * The NEVO foods that share the most words with the product's name and
 * categories, in Dutch or English. Parts of words count too, for compounds
 * like "volkorenbrood" against "Brood volkoren".
 */
function findCandidates(product: Product): NevoFood[] {
  const productWords = new Set(
    words([product.name, ...product.categories.map((tag) => tag.replace(/^[a-z]{2}:/, ''))].join(' ')),
  )
  if (productWords.size === 0) return []

  return FOODS.map((food) => {
    const foodWords = new Set(words(`${food.name} ${food.synonym ?? ''} ${food.english}`))
    let score = 0
    for (const word of foodWords) {
      for (const productWord of productWords) {
        if (word === productWord) score += 2
        else if (
          word.length >= 4 &&
          productWord.length >= 4 &&
          (productWord.includes(word) || word.includes(productWord))
        )
          score += 1
      }
    }
    return { food, score }
  })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_CANDIDATES)
    .map(({ food }) => food)
}

/** Lower case, without accents, words of 3 letters or more. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3)
}
