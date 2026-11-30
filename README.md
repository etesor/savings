# Ahorros — a private, local-first savings tracker

Track your savings as **buckets** (e.g. *Fondo de emergencia*, *Berlin*), record every
deposit and withdrawal, watch your history build up, and see color-coded progress toward
each goal. Everything runs on your own machine and your data lives in a plain `.json` file
that **you** own — nothing is ever uploaded to a server.

## Why local-first

- **Private by design** — your financial data never leaves your computer.
- **You own the file** — the app reads and writes a single `savings.json`. Drop it in
  Dropbox/iCloud to back it up or sync it between devices; commit it to a private repo; or
  keep it on a USB stick. It's just JSON.
- **No account, no cloud, no subscription.**

## Features

- Create savings **buckets** with a goal and account (bank or investment/broker).
- Say what each goal *is*, because it changes what spending means:
  - **Ahorro para algo** — a trip, a purchase, a payment. When you take money out
    *for that thing*, the goal stays covered: paying for the flight is the goal working,
    not the goal slipping.
  - **Fondo que mantengo** — an emergency fund, car maintenance. Spending it is a hole
    you have to refill before you're back at your goal.
- Update a bucket two ways, whichever matches what you have in front of you:
  - **Actualizar saldo** — type the balance you see in your bank account and the app
    works out the movement for you. This is the default: it's what you can read off a
    statement without remembering what changed since last time.
  - **Movimiento** — record a deposit or withdrawal directly, when you know the amount.
- Either way it's the same thing underneath: one dated, signed entry in an append-only log.
- **Historical view** per bucket (balance over time) — because balances are *derived* from
  the log, your history is captured automatically from day one.
- **Overall total** across all buckets, split by bank vs. investment.
- **Goals & visual cues**: progress bars colored red → amber → green, with a 🎉 when a goal
  is reached.
- **Backup**: one-click JSON export/import, works in any browser.

### Motivation: milestones and achievements

Far-off goals are easier to keep at when there's something to celebrate along the way.
Under **Configurar metas** you set up:

- **What counts as wealth.** Tick the buckets you're building (savings, investments) and
  leave out money that's already committed (a card payment, a holiday fund). Only wealth
  buckets move the milestones; the rest are tagged *Reserva*.
- **A North Star**: one big, long-term destination.
- **Milestones**: a ladder of totals on the way there. Only one is active at a time, and the
  next one doesn't light up until you've celebrated the last.
- **A monthly plan (optional)**: how much you intend to save per month. Together with your
  actual pace over the last months, it gives a rough date range for the next milestone. This
  is an estimate, not a promise: your real pace includes whatever the market did.

When a milestone, the North Star or a bucket's goal is reached, the app asks you to save it
as an **achievement**: the date, the amount, the celebration you planned, and an optional
note. Achievements are kept for good. If the balance drops later, the goal shows
*Logrado · hoy debajo* (or *Por rellenar* for a fund you maintain) rather than being undone.

Nothing about your goals is built into the app; it all lives in your data file.

## How your data is stored

The app uses the browser's **File System Access API** to read/write a real file you pick.
This needs a Chromium-based browser (Chrome/Edge/Brave/Arc) and a secure context
(`localhost`), so run it with the dev/preview server below rather than opening the built
HTML directly. On unsupported browsers it automatically falls back to `localStorage`, and
you can still export/import a backup file manually.

## Setup

This project pins its Node version with [`nvm`](https://github.com/nvm-sh/nvm) and installs
everything **locally** — no global installs.

```bash
nvm install        # installs the version in .nvmrc (Node 22)
nvm use
npm install        # installs into ./node_modules only

npm run dev        # start the dev server, then open the printed http://localhost URL
```

Other scripts:

```bash
npm run build      # type-check + production build into ./dist
npm run preview    # serve the production build locally (also a secure context)
npm run lint       # oxlint
npm test           # unit tests (vitest)
```

### First run

1. Open the app — you'll be asked where to keep your data.
2. Choose **Crear archivo nuevo** and save a `savings.json` wherever you like
   (e.g. in a Dropbox/iCloud folder).
3. Create your buckets. For each one, enter what you already have saved as the
   *Saldo inicial* — that seeds your history.

See [`savings.example.json`](./savings.example.json) for the data shape.

## Data model (for hacking on it)

Everything derives from an append-only list of **movements**; a bucket's balance is never
stored, only the sum of its movements. That's what makes the history, totals, and goal
percentages always consistent. The core logic lives in
[`src/model/calculations.ts`](./src/model/calculations.ts).

A bucket has two numbers, and they answer different questions:

- **`balance`** — cash actually in it, the sum of every movement. Reconciles against
  what your bank shows.
- **`funded`** — how much of the goal is taken care of, and what the progress bar
  measures. For an `ongoing` bucket that's just the balance. For a `target` bucket it's
  `balance + spent`, where `spent` sums the movements of kind `spend` — money that left
  for the very thing you were saving for.

So a withdrawal comes in two flavours: `spend` (went to the purpose; progress holds) and
`withdrawal` (went elsewhere; progress drops). Both are still negative amounts, so cash
totals and the history chart don't care about the difference.

Because `spent` is 0 for any bucket that has never had a `spend` movement, `funded`
collapses to `balance` — which is why files written before this existed load with every
number unchanged, and why switching a bucket's type is non-destructive and reversible.

The `motivation` section holds the goals you set and the achievements you've saved.
Achievements are the one thing that's *stored* rather than derived: they record a moment,
so editing old movements later doesn't rewrite them. The derived numbers live in
[`src/model/motivation.ts`](./src/model/motivation.ts).

The app keeps fields it doesn't recognise. If it opens a file saved by a newer version
(`schemaVersion` higher than its own), it shows the data but saves nothing, so an outdated
copy can't overwrite fields it doesn't understand.

## Privacy note

Because this repo is public, your real `savings.json` is git-ignored and must never be
committed. Only the schema-only `savings.example.json` is tracked.

## License

MIT — see [LICENSE](./LICENSE).
