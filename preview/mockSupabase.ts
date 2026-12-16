// Stand-in for src/lib/supabase.ts. Add `?login` to the URL to see the sign-in screen.
import { banana, oats } from './mockApi'

const loggedOut = location.search.includes('login')
const session = loggedOut ? null : { user: { id: 'u1', email: 'marc@example.com' } }

export const isConfigured = true

export const supabase = {
  auth: {
    getSession: async () => ({ data: { session } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithPassword: async () => ({ error: null }),
    signOut: async () => ({}),
  },
  // Pretend `estimate-meal` Edge Function: the design's example after a short "thinking" pause.
  functions: {
    invoke: async () => {
      await new Promise((resolve) => setTimeout(resolve, 900))
      return { data: { items: sampleAiItems }, error: null }
    },
  },
  // biome-ignore lint/suspicious/noExplicitAny: the preview fakes only the parts of the Supabase client the app uses
} as any

const pindakaas = {
  name: 'Pindakaas',
  brand: null,
  barcode: null,
  kcal_100g: 627,
  protein_100g: 25,
  carbs_100g: 12,
  fat_100g: 50,
  base_unit: 'g' as const,
  units: [],
}

export const sampleAiItems = [
  { food: oats, grams: 60, amount_text: null, guessed: false },
  { food: banana, grams: 120, amount_text: '1 medium', guessed: false },
  { food: pindakaas, grams: 15, amount_text: 'a spoon', guessed: true },
]
