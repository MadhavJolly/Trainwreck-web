# Trainwreck (web)

A vinyl beatmatching game. Vite + React + TypeScript, audio through a Web Audio worklet.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

## Ship it to Vercel

Option A, from the terminal:

```bash
npx vercel         # first time: log in, accept the defaults
npx vercel --prod  # push to your live URL
```

Option B, from GitHub: push this folder to a repo, then on vercel.com choose Add New → Project → import the repo. Vercel reads `vercel.json`, so there's nothing to set.

## Where things live

- `src/game/` the game: seeds and scoring (`core.ts`), the mix loop (`mix.ts`), audio (`engine.ts`), lessons, leagues, save data (`store.ts`, kept in localStorage)
- `src/screens/` one file per screen: Home, Deck, Result, Learn, League, Social, Onboarding
- `src/ui/` shared pieces (keys, cards, vinyl, top bar)
- `public/mixer-worklet.js` the two-deck mixer, runs on the audio thread
- `public/tracks/` the 2-minute loops plus `crate.json`
- The Figma file (Trainwreck Branding, Components page) is the source of truth for anything visual

Routing is by hash (`#play`, `#learn`, `#league`), so no server rewrites are needed.
