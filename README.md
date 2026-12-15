# Snacktime

A small calorie and macro tracker for two people. It's a PWA (a web app you install
to the home screen), so it works on Android and iPhone without app stores.

- **Calories lead**, with protein, carbs and fat underneath, each against a daily target
- **Separate diaries** per person, **shared food library** (scan a product once, both can use it)
- **Recents per meal type**: breakfast shows what you usually eat for breakfast, with the amount you used last time. Tap **+** to re-add it in one tap
- **Saved meals**: log a meal once, tap _Save as meal_, then add it with one tap next time
- **Same as yesterday**: copy a whole meal from the day before
- **Barcode scanner** on both phones. It looks in your own library first, then Open Food Facts
- **Everything is stored per 100 g.** When a label only lists values _per portion_, switch the form to "portion" and type them as printed. The app converts them for you
- A warning shows when a product's macros don't add up to its calories, which helps you catch bad database entries

---

## 1. Set up Supabase (free backend) — ~10 min

1. Create a free account and a new project at <https://supabase.com>. Pick region _West EU_.
2. Go to **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
3. Go to **Authentication → Users → Add user → Create new user**. Add yourself and your girlfriend with email and password, and tick **Auto confirm user**.
4. Go to **Authentication → Sign In / Providers** and turn **off** "Allow new users to sign up". After that, nobody else can create an account.
5. Go to **Project Settings → API Keys**. Copy the **Project URL** and the **publishable key** (the legacy _anon_ key also works).

> Free Supabase projects pause after about a week without use. Daily logging keeps it awake, and you can un-pause it from the dashboard.

## 2. Run it locally

```bash
npm install
cp .env.example .env.local      # then fill in the URL and key from step 1.5
npm run dev
```

Open the URL it prints. The camera only works over **HTTPS** (or on `localhost`), so test the scanner on your phone once the app is deployed (step 3).

**Without Supabase:** `npm run preview:mock` starts the app on http://localhost:5199 with a fake backend and sample data (see `preview/main.tsx` for shortcuts such as `?login` and `?screen=ai`). Nothing is saved.

## 3. Deploy (free)

Any static host works. Netlify, Vercel and Cloudflare Pages all do this for free:

- Build command: `npm run build`
- Output folder: `dist`
- Environment variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`

Easiest route: push this folder to a GitHub repo, then use "Import project" on one of those hosts.

## 4. Install on the phones

- **Android (Chrome):** open the URL → ⋮ menu → **Install app** (or _Add to Home screen_).
- **iPhone (Safari):** open the URL → Share button → **Add to Home Screen**.

Log in once inside the installed app. On iPhone, the home-screen app keeps its own login, separate from Safari. That's also why the app uses a password instead of email login links.

---

## How the code is organised

```
supabase/schema.sql          Database tables + security rules (run once)
src/
  App.tsx                    Login check, routes, bottom tab bar
  lib/
    types.ts                 Data types (Food, DiaryEntry, …)
    api.ts                   ALL database reads/writes live here
    openFoodFacts.ts         Barcode lookup + search on Open Food Facts
    nutrition.ts             Macro maths (per 100 g → per amount, totals)
    dates.ts                 Local-date helpers (no UTC off-by-one-day bugs)
    supabase.ts              Supabase client
    profileContext.ts        Makes the daily targets available everywhere
  pages/
    Diary.tsx                The Log tab: totals, four meals, edit/copy/save
    AddFood.tsx              Recents, saved meals, AI, search, scan, new food
    SavedMeals.tsx           List/delete saved meals
    Settings.tsx             Daily targets, sign out
    Login.tsx
  components/
    MacroSummary.tsx         Calorie number + progress bars
    AmountSheet.tsx          "How many grams?" with live preview
    FoodForm.tsx             Create/edit a food (per 100 g or per portion)
    BarcodeScanner.tsx       Camera + ZXing barcode reader
    Dialog.tsx               Base for popups: native <dialog>, focus, Escape
    Sheet.tsx                Bottom-sheet popup
    ConfirmDialog.tsx        "Are you sure?" card + useConfirm()
    AiLogCard.tsx            "Log with AI" card: text and/or photo
    AiResult.tsx             Check the AI's foods and grams before adding
    useAiLog.ts              State and actions behind "Log with AI"
    FoodRows.tsx             Food and saved-meal rows in Add food lists
    ErrorBoundary.tsx        Friendly screen instead of a blank page on a crash
    MealSelect.tsx           Meal dropdown at the top of Add food
    useToast.tsx             "Added!" message
  lib/ai.ts                  Talks to the `estimate-meal` Edge Function (not built yet)
  index.css                  Imports the styles/ files in order
  styles/                    One CSS file per area; colours and fonts in tokens.css
                             (light = "Blue light", dark = "Blue dark", following the phone)
preview/                     Mock preview: fake backend + sample data (npm run preview:mock)
tests/                       Flow tests with Playwright (npm test)
```

**How the data works**

- `foods` is shared, and its values are always per 100 g.
- `diary_entries` belong to one person. Each entry stores a _snapshot_ of the macros, so fixing a food later doesn't change past days.
- Recents are worked out from your diary: your last 200 entries for that meal type, one row per food (see `getRecentFoods` in `api.ts`).

**Ideas for later:** weekly averages, a water tracker, favourite foods, recipes with a cooked weight, an export to CSV.
