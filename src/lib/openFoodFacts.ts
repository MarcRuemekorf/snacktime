// Open Food Facts: a free, open product database (https://world.openfoodfacts.org).
// We only use it to *prefill* a food. You check the values once, save it to your
// own library, and never have to search the big database for that product again.
//
// Their limits: ~100 barcode lookups/min and 10 searches/min. That's plenty for
// two people, but it's why search runs on "Search" instead of on every keystroke.

import type { NewFood } from './types'

const BASE = 'https://world.openfoodfacts.org'
const FIELDS = [
  'code',
  'product_name',
  'product_name_nl',
  'product_name_en',
  'brands',
  'nutriments',
  'serving_quantity',
].join(',')

/** The parts of an Open Food Facts product we care about. */
interface OffProduct {
  code?: string
  product_name?: string
  product_name_nl?: string
  product_name_en?: string
  brands?: string
  serving_quantity?: number | string
  nutriments?: Record<string, number | string | undefined>
}

/** Look up a product by barcode. Returns null if it isn't in the database. */
export async function lookupBarcode(barcode: string): Promise<NewFood | null> {
  const res = await fetch(`${BASE}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${FIELDS}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Open Food Facts returned ${res.status}`)

  const data = (await res.json()) as { status: number; product?: OffProduct }
  if (data.status !== 1 || !data.product) return null
  return toNewFood({ ...data.product, code: data.product.code ?? barcode })
}

/** Full-text search. Only returns products that have nutrition values. */
export async function searchProducts(query: string): Promise<NewFood[]> {
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '25',
    sort_by: 'unique_scans_n', // most-scanned (= most common) products first
    fields: FIELDS,
  })
  const res = await fetch(`${BASE}/cgi/search.pl?${params}`)
  if (!res.ok) throw new Error(`Open Food Facts returned ${res.status}`)

  const data = (await res.json()) as { products?: OffProduct[] }
  return (data.products ?? []).map(toNewFood).filter((f): f is NewFood => f !== null)
}

/** Convert an Open Food Facts product to our format (per 100 g). */
function toNewFood(p: OffProduct): NewFood | null {
  const n = p.nutriments ?? {}
  const num = (key: string) => {
    const value = Number(n[key])
    return Number.isFinite(value) ? value : null
  }

  // Some products only list kilojoules: 1 kcal = 4.184 kJ.
  const kj = num('energy-kj_100g')
  const kcal = num('energy-kcal_100g') ?? (kj !== null ? kj / 4.184 : null)
  if (kcal === null) return null // no usable nutrition data

  const name = p.product_name_nl || p.product_name || p.product_name_en || 'Unnamed product'
  const serving = Number(p.serving_quantity)

  return {
    name: name.trim(),
    brand: p.brands?.split(',')[0]?.trim() || null,
    barcode: p.code ?? null,
    kcal_100g: round1(kcal),
    protein_100g: round1(num('proteins_100g') ?? 0),
    carbs_100g: round1(num('carbohydrates_100g') ?? 0),
    fat_100g: round1(num('fat_100g') ?? 0),
    serving_g: Number.isFinite(serving) && serving > 0 ? serving : null,
  }
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}
