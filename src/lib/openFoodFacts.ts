// Open Food Facts: a free, open product database (https://world.openfoodfacts.org).
// We only use it to *prefill* a food. You check the values once, save it to your
// own library, and never have to search the big database for that product again.
//
// Barcode lookups use the product API (~100/min). Search uses their newer search
// service: the old /cgi/search.pl now only answers signed-in users. The app
// searches while you type, but only after a pause, to go easy on a free service,
// and only for products sold in the Netherlands.
// A brand at the start ("AH pindakaas") is matched in that same request, and
// the brands of all matches come along with it, to filter on.

import type { FoodUnit, NewFood } from './types'

const BASE = 'https://world.openfoodfacts.org'
const SEARCH = 'https://search.openfoodfacts.org/search'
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
  /** A comma-separated string from the product API, a list of tags (`xx:albert-heijn`) from search. */
  brands?: string | string[]
  serving_quantity?: number | string
  nutriments?: Record<string, number | string | undefined>
}

/** A scanned product. Without nutrition values, `food` holds zeros and the categories help fill them in. */
export type BarcodeProduct =
  | { complete: true; food: NewFood }
  | { complete: false; food: NewFood; categories: string[] }

/** Look up a product by barcode. Returns null if it isn't in the database. */
export async function lookupBarcode(barcode: string): Promise<BarcodeProduct | null> {
  const fields = `${FIELDS},categories_tags`
  const res = await fetch(`${BASE}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${fields}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Open Food Facts returned ${res.status}`)

  const data = (await res.json()) as { status: number; product?: OffProduct & { categories_tags?: string[] } }
  if (data.status !== 1 || !data.product) return null
  const product = { ...data.product, code: data.product.code ?? barcode }
  const food = toNewFood(product)
  if (food) return { complete: true, food }

  // Known, but without nutrition values: keep the name, brand and categories.
  const name = productName(product)
  const categories = product.categories_tags ?? []
  if (!name && categories.length === 0) return null
  return {
    complete: false,
    food: {
      name: name ?? '',
      brand: firstBrand(product.brands),
      barcode,
      kcal_100g: 0,
      protein_100g: 0,
      carbs_100g: 0,
      fat_100g: 0,
      base_unit: 'g',
      units: portionUnit(product),
    },
    categories,
  }
}

/** A brand among all matches of a search (not just the page we show), to filter on. */
export interface BrandFilter {
  key: string // from brandKey()
  name: string
  count: number
  /** Open Food Facts doesn't tidy its brand tags: Calvé is `xx:Calvé`, `xx:calve` and `xx:Calve`. */
  tags: string[]
}

export interface ProductSearch {
  products: NewFood[]
  /** All matches, also those past this page or without nutrition values. */
  total: number
  brands: BrandFilter[]
  /** This page (from 1), and whether there's a next one. */
  page: number
  more: boolean
}

/**
 * Full-text search, best matches first, a page of 25 at a time. Only returns
 * products that have nutrition values. The brands of all matches come along
 * in the same request.
 */
export async function searchProducts(
  query: string,
  { brand, page = 1, signal }: { brand?: BrandFilter; page?: number; signal?: AbortSignal } = {},
): Promise<ProductSearch> {
  let q = toSearchQuery(query)
  if (!q) return { products: [], total: 0, brands: [], page, more: false }
  // Only products sold here. Barcode lookups still find everything.
  q = `(${q}) AND countries:"en:netherlands"`
  // The tags this search saw, plus the usual spellings, which may be missing from its top brands.
  if (brand) q += ` AND ${brandField([...new Set([...brand.tags, ...typedBrandTags(brand.name)])])}`
  const params = new URLSearchParams({
    q,
    langs: 'nl,en', // also match Dutch product names
    page_size: '25',
    page: String(page),
    fields: FIELDS,
    facets: 'brands',
  })
  const res = await fetch(`${SEARCH}?${params}`, { signal })
  if (!res.ok) throw new Error(`Open Food Facts returned ${res.status}`)

  const data = (await res.json()) as {
    hits?: OffProduct[]
    count?: number
    page_count?: number
    facets?: { brands?: { items?: { key: string; count: number }[] } }
  }
  return {
    products: (data.hits ?? []).map(toNewFood).filter((f): f is NewFood => f !== null),
    total: data.count ?? 0,
    brands: groupBrands(data.facets?.brands?.items ?? []),
    page,
    more: page < (data.page_count ?? 0),
  }
}

/** One filter per brand, however Open Food Facts spells its tags. Most products first. */
function groupBrands(items: { key: string; count: number }[]): BrandFilter[] {
  const byKey = new Map<string, BrandFilter>()
  for (const { key: tag, count } of items) {
    if (tag === '--other--') continue // the rest, lumped together
    const key = brandKey(tag)
    const name = firstBrand([tag])
    if (!key || !name) continue
    const brand = byKey.get(key)
    if (brand) {
      brand.count += count
      brand.tags.push(tag)
    } else byKey.set(key, { key, name, count, tags: [tag] })
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count)
}

/** Abbreviations people type for a brand, and that brand's tag in Open Food Facts. */
const BRAND_ALIASES: Record<string, string> = { ah: 'albert-heijn' }

/** One key per brand, however it's written: "AH", "Albert Heijn" and "xx:albert-heijn" → "albert-heijn". */
export function brandKey(brand: string): string {
  const slug = toTag(brand.replace(/^[a-z]{2}:/, ''))
  return BRAND_ALIASES[slug] ?? slug
}

/** `brands:("xx:calve" OR "xx:Calvé")`: matches any of these tags exactly. */
function brandField(tags: string[]): string {
  return `brands:(${tags.map((t) => `"${t.replace(/["\\]/g, '')}"`).join(' OR ')})`
}

/** The ways a typed brand may be tagged: "calvé" → calve, calvé, Calvé, Calve. */
function typedBrandTags(typed: string): string[] {
  const text = typed.toLowerCase()
  const slug = toTag(text)
  if (BRAND_ALIASES[slug]) return [`xx:${BRAND_ALIASES[slug]}`]
  const capitalize = (s: string) => s.replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase())
  return [...new Set([slug, text, capitalize(text), capitalize(slug)])].map((t) => `xx:${t}`)
}

/**
 * The search matches words in the product name. To find what people type:
 * - A brand at the start: "AH pindakaas" also tries the first word (or two) as
 *   the brand, for AH products whose name doesn't say "AH":
 *   `(ah pindakaas) OR (pindakaas AND brands:("xx:albert-heijn"))`
 * - Compound words: "kipfiletschnitzel" also finds "kipfilet schnitzel".
 * - Most words is enough: "krokante" in "AH scharrel krokante kipfiletschnitzel"
 *   may be missing from the name. Products with all the words still come first.
 */
function toSearchQuery(query: string): string {
  // Drop the characters the query language uses, so typing them can't break the search.
  const words = query
    .toLowerCase()
    .replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return ''
  // Longer words may differ by one letter: "natural" finds "naturel", "pindakas" finds "pindakaas".
  // The exact word counts three times as much, so "banaan" still lists bananas before "banana" products.
  const terms = words.map((w) => (w.length >= 5 ? `(${[`${w}^3`, `${w}~1`, ...splits(w)].join(' OR ')})` : w))
  if (words.length === 1) return terms[0]

  // The first word (or two) as a brand: "ah", "albert heijn"
  const brands = [1, 2]
    .filter((count) => count < words.length)
    .map((count) => ({ rest: terms.slice(count), field: brandField(typedBrandTags(words.slice(0, count).join(' '))) }))
  // Best: all the words, or all but the brand and from that brand.
  const all = [terms.join(' '), ...brands.map(({ rest, field }) => `${rest.join(' ')} AND ${field}`)]
  // Then: some of the words, from the brand at the start.
  const mostFromBrand = brands.map(({ rest, field }) => `(${rest.join(' OR ')}) AND ${field}`)
  // Last: any of the words.
  const any = terms.join(' OR ')
  return `(${all.map((a) => `(${a})`).join(' OR ')})^5 OR (${mostFromBrand.map((a) => `(${a})`).join(' OR ')})^2 OR ${any}`
}

/**
 * A long word read as two: "kipfiletschnitzel" → "kipfilet schnitzel", and every
 * other split with at least 4 letters on each side. Dutch writes compounds as
 * one word, product names often don't.
 */
function splits(word: string): string[] {
  if (word.length < 10) return []
  const phrases: string[] = []
  for (let at = 4; at <= word.length - 4; at++) phrases.push(`"${word.slice(0, at)} ${word.slice(at)}"`)
  return phrases
}

/** "Calvé" → "calve", "Albert Heijn" → "albert-heijn": how Open Food Facts writes brand tags. */
function toTag(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // accents
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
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

  return {
    name: productName(p) ?? 'Unnamed product',
    brand: firstBrand(p.brands),
    barcode: p.code ?? null,
    kcal_100g: round1(kcal),
    protein_100g: round1(num('proteins_100g') ?? 0),
    carbs_100g: round1(num('carbohydrates_100g') ?? 0),
    fat_100g: round1(num('fat_100g') ?? 0),
    base_unit: 'g',
    units: portionUnit(p),
  }
}

/** The Dutch name if there is one. */
function productName(p: OffProduct): string | null {
  return (p.product_name_nl || p.product_name || p.product_name_en)?.trim() || null
}

/** The pack's portion size as a unit. Open Food Facts gives its values per 100 g. */
function portionUnit(p: OffProduct): FoodUnit[] {
  const serving = Number(p.serving_quantity)
  return Number.isFinite(serving) && serving > 0 ? [{ name: 'Portion', amount: serving }] : []
}

/** "Ferrero, Nutella" → "Ferrero"; ["xx:albert-heijn"] → "Albert Heijn"; ["xx:Skippy"] → "Skippy". */
function firstBrand(brands: OffProduct['brands']): string | null {
  const first = (Array.isArray(brands) ? brands[0] : brands?.split(',')[0])?.replace(/^[a-z]{2}:/, '').trim()
  if (!first) return null
  // A tag written as a slug: turn it back into words.
  if (first === first.toLowerCase() && !first.includes(' ')) {
    return first.replace(/-/g, ' ').replace(/\b\p{L}/gu, (c) => c.toUpperCase())
  }
  return first
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}
