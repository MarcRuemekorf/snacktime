import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

// The app with a fake backend: sample data, no Supabase account needed.
// Start it with `npm run preview:mock`. The real build never includes this folder.

const path = (file: string) => fileURLToPath(new URL(file, import.meta.url))
const projectRoot = path('..')

// Real file → stand-in. Compared after Vite resolved the import, so
// '../lib/api', './supabase' etc. are all caught.
const swaps: Record<string, string> = {
  [path('../src/lib/api.ts')]: path('./mockApi.ts'),
  [path('../src/lib/supabase.ts')]: path('./mockSupabase.ts'),
}

function fakeBackend(): Plugin {
  return {
    name: 'fake-backend',
    enforce: 'pre',
    async resolveId(source, importer) {
      const resolved = await this.resolve(source, importer, { skipSelf: true })
      return resolved && swaps[resolved.id] ? swaps[resolved.id] : null
    },
  }
}

export default defineConfig({
  root: path('.'),
  publicDir: path('../public'),
  plugins: [fakeBackend(), react()],
  server: { port: 5199, strictPort: true, fs: { allow: [projectRoot] } },
})
