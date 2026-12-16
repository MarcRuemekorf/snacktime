// Reads the nutrition table on a photo of a pack, through one "report_label"
// tool, like estimate-meal: the tool's input is the answer. The numbers are
// checked here, so a misread label can't put impossible values in the form.

import Anthropic from '@anthropic-ai/sdk'

export interface Photo {
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp'
  base64: string
}

export interface AiSettings {
  baseURL: string
  apiKey: string
  model: string
}

/** What src/lib/ai.ts expects: values per 100 of the base unit, as printed. */
export interface LabelValues {
  base_unit: 'g' | 'ml'
  kcal_100g: number
  protein_100g: number
  carbs_100g: number
  fat_100g: number
  /** The portion size printed on the label, in the base unit. */
  portion: number | null
}

/** The photo was read, but no usable nutrition table was on it. */
export class UnreadableLabelError extends Error {}

const TOOL: Anthropic.Tool = {
  name: 'report_label',
  description: 'Report the nutrition table on the photo. Always call this tool exactly once.',
  input_schema: {
    type: 'object',
    properties: {
      readable: {
        type: 'boolean',
        description: 'False when the photo shows no nutrition table, or not clearly enough to read the values.',
      },
      per: {
        type: ['string', 'null'],
        enum: ['100g', '100ml', null],
        description: 'The column the values come from: per 100 g or per 100 ml.',
      },
      kcal: { type: ['number', 'null'], description: 'Energy in kcal, from that column. Null if only kJ is printed.' },
      kj: { type: ['number', 'null'], description: 'Energy in kJ, from that column, if printed.' },
      protein: { type: ['number', 'null'], description: 'Protein (eiwitten) in g.' },
      carbs: {
        type: ['number', 'null'],
        description: 'Carbohydrates (koolhydraten) in g: the total, not "of which sugars".',
      },
      fat: { type: ['number', 'null'], description: 'Fat (vetten) in g: the total, not "of which saturated".' },
      portion: {
        type: ['number', 'null'],
        description:
          'The portion size printed with the table, in g or ml (e.g. "per portie van 30 g" → 30). Null if none.',
      },
    },
    required: ['readable', 'per', 'kcal', 'kj', 'protein', 'carbs', 'fat', 'portion'],
  },
}

const SYSTEM = `You read nutrition tables on food packaging, for a calorie and macro tracker.

- Use the column per 100 g or per 100 ml, never the column per portion.
- Copy the numbers as printed. A comma is a decimal point ("4,8" is 4.8). "<0,5" or "0" means 0.
- Labels may be in Dutch, English or another language.
- Set readable to false when there is no nutrition table on the photo or you can't read its values with confidence. A wrong number is worse than none.

Always answer by calling the report_label tool, never in plain text.`

export async function readLabel(settings: AiSettings, photo: Photo): Promise<LabelValues> {
  const client = new Anthropic({ baseURL: settings.baseURL, apiKey: settings.apiKey, timeout: 30_000, maxRetries: 0 })
  const response = await client.messages.create({
    model: settings.model,
    max_tokens: 16000,
    system: SYSTEM,
    tools: [TOOL],
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: photo.mediaType, data: photo.base64 } },
          { type: 'text', text: 'Read the nutrition table on this pack.' },
        ],
      },
    ],
  })
  const call = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use' && block.name === TOOL.name,
  )
  if (!call) throw new UnreadableLabelError('The AI didn’t read the label. Try another photo.')
  return toValues(call.input)
}

/** Check the AI's reading like user input: every value must be there and possible. */
function toValues(input: unknown): LabelValues {
  const e = (input ?? {}) as Record<string, unknown>
  const unclear = new UnreadableLabelError(
    'Couldn’t read the values per 100 g on this photo. Try again closer, with more light.',
  )
  if (e.readable !== true || (e.per !== '100g' && e.per !== '100ml')) throw unclear

  // Only kJ printed: 1 kcal = 4.184 kJ.
  const kj = number(e.kj, 4000)
  const kcal = number(e.kcal, 950) ?? (kj !== null ? kj / 4.184 : null)
  const protein = number(e.protein, 100)
  const carbs = number(e.carbs, 100)
  const fat = number(e.fat, 100)
  if (kcal === null || protein === null || carbs === null || fat === null) throw unclear
  // More than 100 g of macros in 100 g of food means a column or comma was misread.
  if (protein + carbs + fat > 105) throw unclear

  const portion = number(e.portion, 5000)
  return {
    base_unit: e.per === '100ml' ? 'ml' : 'g',
    kcal_100g: round(kcal),
    protein_100g: round(protein),
    carbs_100g: round(carbs),
    fat_100g: round(fat),
    portion: portion && portion > 0 ? round(portion) : null,
  }
}

function number(value: unknown, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : null
}

const round = (value: number) => Math.round(value * 10) / 10
