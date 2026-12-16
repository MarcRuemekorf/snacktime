# Snacktime

Track what you eat in seconds. Snacktime is a calorie and macro tracker that learns from your habits

### Log fast

- **Your usual foods, ready to go.** Each meal shows what you normally eat then, at the amount you had last time. One tap adds it.
- **Save your favourite meals.** Log a meal once, save it, and add the whole thing with one tap next time.
- **Same as yesterday?** Copy a whole meal from the day before.
- **Scan the barcode.** Point your camera at a package and the food is found for you, from your own foods or the Open Food Facts database.
- Ask AI. Describe your meal than have AI generate the foods

### See where you stand

- **Calories first, macros underneath.** Protein, carbs and fat each show your progress toward your daily target.
- **Your history stays put.** Correct a food later and the days you already logged stay as they were.

### Trust the numbers

- **Labels in any format.** Enter values per 100 g or per portion, exactly as the package prints them. Snacktime does the maths.
- **Catches bad entries.** You get a warning when a product's macros don't add up to its calories.

Snacktime runs on your own free Supabase project, so your data stays yours. The steps below get you set up.

---

## 1. Set up Supabase

1. Create a free account and a new project at <https://supabase.com>. Pick the region closest to you.
2. Create the database tables from this folder:

   ```bash
   npm install
   npx supabase login
   npx supabase link --project-ref <your-project-ref>   # the ref is in the project's URL
   npx supabase db push --remote
   ```

3. Go to **Authentication → Users → Add user → Create new user**. Add an account with email and password for each person who will use the app, and tick **Auto confirm user**.
4. Go to **Authentication → Sign In / Providers** and turn **off** "Allow new users to sign up", so only the accounts you added can sign in.
5. Go to **Project Settings → API Keys**. Copy the **Project URL** and the **publishable key** (the legacy _anon_ key also works).

> Free Supabase projects pause after about a week without use. Daily logging keeps it awake, and you can un-pause it from the dashboard.

## 2. Run it locally

```bash
cp .env.example .env.local      # then fill in the URL and key from step 1.5
npm run dev
```

Open the URL it prints. The camera only works over **HTTPS** (or on `localhost`), so try the scanner on your phone once the app is deployed (step 3).

**Just looking around?** `npm run preview:mock` starts the app on http://localhost:5199 with sample data and no Supabase. Nothing is saved.

## 3. Deploy

Any static host works. Cloudflare is free and deploys every push for you:

1. Push this folder to a GitHub repo.
2. In Cloudflare, go to **Workers & Pages → Create** and import the GitHub repo. Use build command `npm run build` and `dist` as the output directory, and add the build variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (the publishable key, never the secret one) before the first deploy. The values are built into the app, so after changing them, retry the latest deployment.
3. Under **Settings → Build → Branch control**, build only `main`. Builds of other branches need a Wrangler configuration file this project doesn't have.
4. Optional: add your own domain under **Custom domains**, and turn on **Always Use HTTPS** for it.
5. In Supabase, set **Authentication → URL Configuration → Site URL** to the app's address.

The Node version comes from `.node-version`, which Cloudflare reads too. Netlify and Vercel work the same way: build command `npm run build`, output `dist`, and the same two variables.

## 4. Install on your phone

- **Android (Chrome):** open the URL → ⋮ menu → **Install app** (or _Add to Home screen_).
- **iPhone (Safari):** open the URL → Share button → **Add to Home Screen**.

Sign in once inside the installed app. On iPhone, the home-screen app keeps its own login, separate from Safari, which is why the app signs in with a password rather than email links.

## 5. Log with AI (optional)

Describe a meal or snap a photo, and an AI suggests the foods and grams for you to check. Snacktime doesn't come with an AI: you bring your own, from any provider that speaks the Anthropic Messages format, such as [NanoGPT](https://nano-gpt.com) or [Anthropic](https://console.anthropic.com). Each meal costs a fraction of a cent, or nothing extra with a model included in a NanoGPT subscription, such as MiniMax M3. Pick a model that accepts images and tool calls.

1. Create an API key with your provider, ideally with a spending limit.
2. Deploy the functions and give them your settings (see [`supabase/functions/.env.example`](supabase/functions/.env.example) for examples):

   ```bash
   npx supabase functions deploy estimate-meal
   npx supabase functions deploy match-nevo
   npx supabase functions deploy read-label
   npx supabase secrets set AI_BASE_URL=https://api.nano-gpt.com/api AI_MODEL=minimax/minimax-m3
   npx supabase secrets set AI_API_KEY=<your key>
   ```

The key stays in Supabase and never reaches the phone. Your meal descriptions and photos go to the provider you chose, under its privacy terms. Without these settings, the app simply says AI logging isn't set up.

The same settings serve `match-nevo`. When you scan a product that Open Food Facts knows without nutrition values, it fills them in from the closest food in [NEVO](https://www.rivm.nl/en/dutch-food-composition-database), the Dutch food composition table of RIVM (NEVO-Online 2025 9.0, RIVM, Bilthoven). The AI only picks the food; the values are NEVO's own. To update the table, download the CSV from RIVM into `data/nevo/` and run `node scripts/build-nevo.mjs`.

`read-label` is behind **Scan nutrition label** in the food form: take a photo of the table on a pack, and the AI reads its values per 100 g (or 100 ml) into the form for you to check.
