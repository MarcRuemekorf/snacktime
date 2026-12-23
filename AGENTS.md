# Snacktime: project conventions

The single source of project conventions, for people and AI agents alike.
`CLAUDE.md` only points here. Add new conventions to this file, not elsewhere.

## What it is

A calorie and macro tracker for many users: a PWA for Android and iPhone, no app stores.
React 19 + TypeScript + Vite, Supabase (database, sign-in, RLS), barcode scanning with
`barcode-detector` + `zxing-wasm`, Open Food Facts, plain CSS, Lucide icons.
See the README for setup and the file map.

## Before you commit

Run these (CI runs the same on every push and pull request):

```bash
npm run check          # Biome: formatting, lint and import order (npm run format fixes what it can)
npm run typecheck      # tsc -b, strict, includes preview/ and tests/
npm run build
npm test               # Playwright flow tests against the mock preview
npx supabase test db   # pgTAP database tests in supabase/tests/ (needs the local stack running)
```

- Work on a branch and open a pull request; `main` only changes through PRs with green CI.
- Commit as `Marc Ruemekorf <19194640+MarcRuemekorf@users.noreply.github.com>` (set per repo).
  No `Co-Authored-By` or other AI attribution in commits or PRs.
- Explain what and why in commit messages, in plain language.

## Dependencies

- Only add releases that are **at least two weeks old** (guards against broken or
  compromised fresh releases). Check with `npm view <pkg> time --json`.
- Pin dev tools whose updates change output (Biome, Playwright) to an exact version.
- Pin GitHub Actions to a commit SHA, with the version in a comment.
- Prefer the platform over a package (native `<dialog>`, `fetch`, CSS variables).

## Code

- TypeScript strict. Biome is the one tool for linting and formatting (no semicolons,
  single quotes, 120 chars, sorted imports); config in `biome.jsonc`.
- Every `<button>` gets an explicit `type` (`button`, or `submit` in a form): the default
  is submit, so a stray button inside a form would submit it.
- Silence a lint rule only with a `biome-ignore` comment that says why.
- Comments explain _why_, in plain words; match the comment density around you.
- All database calls live in `src/lib/api.ts`. The fake version in `preview/mockApi.ts` must
  keep the same exports; the type check fails if it drifts.
- Days are local `YYYY-MM-DD` strings (`src/lib/dates.ts`), never `toISOString()`.
- Food values are per 100 g. Diary entries store a snapshot of their macros.
- Routing uses `HashRouter` (`#/path`) so any static host works without rewrite rules.

## Design and UI

- The design lives in Claude Design (Snacktime canvas, page **Blue dark**):
  https://claude.ai/artifact/DF79Qt3ySoqnCTTMDnwTQj. The app is **dark only**.
- The design's dark tokens (`.snack-dark` in the canvas's `tokens.css`) are the source, and
  `src/styles/tokens.css` uses the same token names and values (`--page`, `--surface`,
  `--accent`, ...). Colours and fonts only through those variables; don't hard-code colours
  in components or other CSS. Exceptions: the always-dark camera area of the scanner (prefer
  its `--camera*` tokens) and shadows.
- CSS: one file per area in `src/styles/`, imported in order by `src/index.css`.
- Mobile first: touch targets at least 44 px, inputs at least 16 px (stops iPhone zooming in).
- Display numbers use Archivo (`--font-display`, 112% wide, weight 800); text uses Inter.

### Icons

- Lucide (`lucide-react`) only. Defaults are set once by `LucideProvider` in `src/main.tsx`:
  `size="1rem"` and `strokeWidth={2}`.
- Pass `size` (in rem) only where the design needs another size. Don't pass `strokeWidth`.
- Never `fill` a Lucide icon: they are outlines, and filling makes them look bloated.

### Popups and feedback

- Popups use `Sheet` or `useConfirm()` (`ConfirmDialog`), both built on `Dialog`
  (native `<dialog>` + `showModal()`: inert background, Escape, focus in and back out).
- Never use `alert()`, `confirm()` or `prompt()`.
- Inside a popup, use `data-autofocus` instead of React's `autoFocus` (which fires while
  the dialog is still closed).
- Short messages: `useToast()`; pass `{ success: true }` for the green version.
- After adding food: `useAddedToast()`, with what was added and an Undo.
- Rendering crashes are caught by `ErrorBoundary`; failed actions should show a toast.

## Database

- The schema lives in `supabase/migrations/`, managed with the Supabase CLI (a pinned dev
  dependency: `npx supabase ...`). Change it with a **new** migration
  (`npx supabase migration new <what-changes>`); never edit one that has been applied.
- Local stack: `npx supabase start` (needs Docker). It runs on ports 553xx (API 55321,
  Studio 55323) so it doesn't clash with other local Supabase projects.
  `npx supabase db reset` reapplies every migration and `supabase/seed.sql`.
- Local test accounts: `one@snacktime.test` and `two@snacktime.test`, password `snacktime`.
- Keys, both files git-ignored:
  - `.env.local`: the local stack (`VITE_SUPABASE_URL=http://127.0.0.1:55321` and the
    publishable key that `npx supabase status` prints). Used by `npm run dev`.
  - `.env.production`: the live project. Used by `npm run dev:prod` and by `npm run build`,
    so a local build talks to real data.
- After a schema change, run `npm run db:types` (with the local stack running). It rewrites
  `src/lib/database.types.ts`; the row types in `src/lib/types.ts` derive from it.
- Every table has row-level security: foods, diaries, saved meals and profiles are per
  user. A new table needs its policies in the same migration.
- The live project only changes through `npx supabase db push --remote`, after the
  migration has run locally (without `--remote`, `db push` targets the local stack).
  Don't use `supabase config push`: `config.jsonc` holds local settings (such as the
  site URL) that don't belong on the live project.

## Tests

- Test **high-level flows** the way someone uses the app (`tests/flows.spec.ts`), not every
  function separately. Add a flow when a feature adds a new path through the app.
- Tests run against the mock preview. Find elements by role and label, like a screen reader.
- Database rules (row-level security, constraints) get pgTAP tests in `supabase/tests/`,
  one transaction per file that ends in `rollback`.
- Each test starts on a fresh page; the fake backend keeps changes in memory until reload.

## Mock preview

`npm run preview:mock` → http://localhost:5199 with a fake backend and sample data.
Shortcuts: `?login`, `?screen=amount`, `?screen=scanner`, `?screen=ai`, and `?plan` (a calculator
plan to lose from 82 to 78 kg, for the Weight card on Stats).

## AI meal logging

- "Log with AI" calls the Edge Function `supabase/functions/estimate-meal/` through
  `src/lib/ai.ts`. Bring your own AI: the provider comes from the function's secrets
  `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` (examples in `supabase/functions/.env.example`).
- The function speaks the **Anthropic Messages** format through the official Anthropic SDK,
  so it works with Anthropic, NanoGPT, OpenRouter, Bedrock and Ollama (comparison in #5).
  Keep it portable: photos as base64, the answer through the `report_foods` tool (no
  JSON-schema output, no forced `tool_choice`), and validate the tool input like user input.
- The function checks the signed-in user itself before calling the AI: Supabase's own check
  also lets the public app key through, and every call costs AI credit.
- Local: put the settings in `supabase/functions/.env` (git-ignored) and run
  `npx supabase functions serve`. Without settings it answers `503 not_configured`, which
  the app shows as "AI logging isn't set up yet".
- Function imports are pinned in its `deno.json`. Type-check with
  `deno check --config supabase/functions/estimate-meal/deno.json supabase/functions/estimate-meal/index.ts`.
