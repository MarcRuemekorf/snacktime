import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

export const isConfigured = Boolean(url && key)

// The placeholder values only exist so the app can show a friendly
// "not configured" screen instead of crashing when .env.local is missing.
export const supabase = createClient<Database>(url ?? 'https://placeholder.supabase.co', key ?? 'placeholder', {
  auth: {
    persistSession: true, // stay logged in on the phone
    autoRefreshToken: true,
  },
})
