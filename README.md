# BONGOZE STORE — Vercel-ready rebuild

A Bangla-first digital products store (ebooks, courses, templates, presets,
software, bundles) rebuilt as a standalone repo, ready to deploy on Vercel.

**What makes this the "ready-made" version:** every product, banner, order,
customer and setting lives in a shared hosted database, and admin login is
checked on the server — not in page code. When the admin changes something,
every visitor sees it immediately. No re-upload, no per-device storage.

- Frontend: vanilla SPA (`public/`) — orange + white, Bangla-first, responsive.
- Backend: Vercel Serverless Functions, Node.js (`api/`).
- Database: Turso (libSQL / SQLite) — see [Why Turso](#why-turso) below.
- Passwords: bcryptjs. Sessions: random tokens stored server-side, 30-day expiry.
- Starts with an **empty catalog**: no demo products, prices, or payment numbers.
  The admin adds everything after the first-run setup.

## Deploy to Vercel (production)

### 1. Create the database (Turso, free tier)

1. Create a free account at [turso.tech](https://turso.tech) (sign in with GitHub).
2. Create a database, e.g. `bongoze-store`.
3. From the database page, copy:
   - the **URL** — looks like `libsql://bongoze-store-<org>.turso.io`
   - an **auth token** — create one on the database page (or `turso db tokens create <name>`).

### 2. Create the tables (migrations)

From the repo root, with the Turso URL + token:

```bash
npm install
DATABASE_URL='libsql://bongoze-store-<org>.turso.io' \
TURSO_AUTH_TOKEN='<token>' \
npm run migrate
```

You should see `OK`. This creates `settings`, `admins`, `customers`,
`sessions`, `products`, `banners`, `coupons`, `orders`, `reviews` — all empty.
Columns added later (`faq`, `delivery_url`, `delivery_note`) are added
automatically to an existing live database by `ensureSchema()`, so a redeploy
upgrades Joy's Turso DB without any manual step.

> The schema is idempotent (`CREATE TABLE IF NOT EXISTS`), so running migrate
> again is safe. The same schema also auto-runs on the server's first request,
> but running it explicitly here is the verified path.

### 3. Deploy on Vercel

Option A — Vercel CLI:

```bash
npm i -g vercel
vercel login
vercel --prod
```

Option B — GitHub import (recommended for a real shop):

1. Push this repo to GitHub.
2. In the Vercel dashboard: **Add New → Project → Import** the repo.
3. Framework preset: **Other**. Build command: none needed (static `public/` +
   serverless `api/`). Output directory: `public`.

### 4. Set environment variables (Vercel project → Settings → Environment Variables)

| Variable | Value |
|---|---|
| `DATABASE_URL` | `libsql://bongoze-store-<org>.turso.io` |
| `TURSO_AUTH_TOKEN` | the token from step 1 |
| `GEMINI_API_KEY` | *(optional — chatbot only)* free Gemini key from Google AI Studio (see [AI Chatbot](#ai-chatbot) below) |
| `GEMINI_MODEL` | *(optional)* model name, default `gemini-2.0-flash` |

Set them for **Production** (and Preview if you use preview deploys), then
**redeploy** so the functions pick them up.

### 5. First-run admin setup (do this BEFORE sharing the link)

1. Open the deployed store URL, then add `#admin` to the end of the address
   and press Enter — e.g. `https://bongoze-store.vercel.app/#admin`.
2. The **অ্যাডমিন সেটআপ** form appears (it only ever appears when no admin
   exists yet). Enter the admin email + a password of at least 6 characters.
3. From then on, logging in on the storefront with that admin email goes
   straight to the admin dashboard.

**Use a different email for admin than for your customer account.** Login
checks the admin account first, so a customer account using the admin email
would stop being reachable.

**The storefront always opens first for every visitor.** There is no admin
button or link anywhere on the storefront — `#admin` is the only way in.

### 6. Add real products + real payment numbers

In the admin panel: **পেমেন্ট সেটিংস** → your real bKash / Nagad / Rocket
send-money numbers; **প্রোডাক্ট** → your real products (name, creator,
category, current price, old price, stock, cover image link, optional PDF
sample link). Discount % is computed automatically from current vs old price.
The top scrolling marquee (offers, hotline hours) is editable in
**সাইট সেটিংস**, along with tracking IDs.

**Logo & favicon:** also in **সাইট সেটিংস** — paste a logo image link and a
favicon image link (links only, no uploads). The logo replaces the bag icon
in the header and footer; an empty favicon field falls back to the logo link.

**Coupons:** admin panel → **কুপন** — create a code (e.g. `WELCOME10`),
choose % or flat ৳ discount, optional minimum order, use limit and expiry
date. Customers apply the code at checkout; the discount is checked on the
server, subtracted from the amount they send, and recorded on the order.

**FAQ:** admin panel → **সাইট সেটিংস** → "সাধারণ জিজ্ঞাসা" — one
`প্রশ্ন || উত্তর` per line. The storefront FAQ section renders from these;
leaving it empty shows the default 5 questions.

**Digital delivery:** in the product form, add a **ডেলিভারি লিংক**
(download link, link only) and an optional **ডেলিভারি নোট**. The link is
never shown on the storefront — it appears on the buyer's own order
(Profile → "আমার অর্ডার", or the Track Order page) only after the admin
marks that order **ডেলিভারি সম্পন্ন**.

**Reviews:** logged-in customers can leave a 1–5 star review + comment on a
product's details page (one review per customer per product; re-submitting
updates it). The product's rating is the real average of its reviews,
recomputed server-side. The list starts empty — no fake reviews ever.
Admins can delete a review from the admin panel → **রিভিউ**.

**Order receipt:** on Profile → "আমার অর্ডার" and on the Track Order page,
each order has a **রসিদ দেখুন** button — a printable receipt (items,
subtotal, coupon discount, total, payment method, TrxID, status).

### 7. Domain (optional)

Vercel gives a free `*.vercel.app` link. To use your own domain
(~$10–15/year): Vercel dashboard → **Domains** → add it, then point the
domain's DNS at Vercel as instructed there.

## Run locally

```bash
npm install
npm run migrate          # creates ./data/store.db (local file, git-ignored)
npm run dev              # http://localhost:3000
```

Local dev needs no account: `DATABASE_URL=file:./data/store.db` is the
default. The same code runs against Turso in production with zero changes.

Useful scripts:

| Command | What it does |
|---|---|
| `npm run dev` | Dev server (static `public/` + `/api/*` functions) on http://localhost:3000 |
| `npm run migrate` | Run `db/schema.sql` against `DATABASE_URL` |
| `npm run build` | Syntax-check every JS file (`node --check`) |
| `npm test` | End-to-end API test on a throwaway temp DB (61 checks) |

## AI Chatbot

A floating chat button (bottom-right of the storefront, orange, Bangla UI)
opens an AI helper that answers **only about BONGOZE STORE** — product
prices, which products exist, how to buy, how manual payment works, coupons,
digital delivery, store info. Anything outside the store gets a polite Bangla
refusal that steers back to the store. It never invents products, prices,
discounts, order statuses or contact details; if the store has no answer, it
says so plainly. Quick-suggestion chips, a typing indicator, and the
conversation is kept in memory only — nothing is logged to the database.

How it answers, in order:

1. **Live AI (Gemini)** — when the `GEMINI_API_KEY` env var is set, the
   serverless function `api/chat.js` calls Google's Gemini API
   (`gemini-2.0-flash` by default, override with `GEMINI_MODEL`) with a strict
   store-only instruction plus the LIVE store context loaded from Turso on
   every request (settings, active products, active coupons, banners, payment
   numbers). The key stays server-side only — it is never sent to the browser.
2. **Offline fallback** — when no key is set (or Gemini fails), the same
   endpoint answers from the live store context with server-side keyword
   matching. The chatbot always works, with or without a key.

**Free key:** get one at [Google AI Studio](https://aistudio.google.com)
(sign in with a Google account → **Get API key** → **Create API key**), then
add it in Vercel as the `GEMINI_API_KEY` environment variable and redeploy.
No key in the code, ever.

Security: max 20 messages/minute per IP, message capped at 1000 characters,
history capped at 10 turns, no conversation logging, and the response only
ever contains public storefront data. Order status is never checked in chat —
visitors use the Track Order page (order no + phone).

## Why Turso

| Option | Free tier | Fit for this store |
|---|---|---|
| **Turso (libSQL/SQLite) — chosen** | 100 DBs, 5 GB storage, 500M row reads/mo, 10M writes/mo. Free DBs are archived after 10 days idle. | Same `@libsql/client` driver works for a local `file:` database AND remote Turso — local dev needs no account and no code changes for production. HTTP driver, ideal for serverless. Most generous free tier. |
| Neon (Postgres) | ~0.5–1 GB storage, ~100 CU-hours/mo, scales to zero after 5 min idle. | Vercel's official Postgres partner (one-click Marketplace integration). Pick this instead if you prefer Postgres — it needs a different driver (`@neondatabase/serverless`) and the schema ported from SQLite to Postgres. |
| Supabase (Postgres) | 500 MB DB, 2 projects, pauses after 1 week idle. | Weaker free tier than the two above; third choice. |

Notes: Turso has announced it is joining Supabase — watch the free tier at
build time, it is not a blocker today. The code only depends on the
`DATABASE_URL`/`TURSO_AUTH_TOKEN` pair, so switching providers later means
changing the driver + schema dialect, not the store logic.

## Cost

- **Turso free tier:** $0 for this store's size.
- **Vercel:** the Hobby plan is for personal / non-commercial projects.
  BONGOZE STORE is a commercial shop, so it likely needs **Pro ($20/month)**.
  Confirm on Vercel's pricing page after connecting — treat Pro as the likely
  real cost. Domain ~$10–15/year on top.

## Security notes

- **No demo credentials exist anywhere in this repo.** The first-run admin
  account is created by the owner in the `#admin` setup form and stored only
  as a bcrypt hash in the database.
- Admin login is checked on the server per request (Bearer token → `sessions`
  table). There is no client-side admin check to bypass.
- All SQL uses parameterized queries. All prices/totals are computed on the
  server from stored prices; stock is validated and decremented server-side.
- All product/banner images are links only — there is no upload endpoint, so
  no user-supplied files ever touch the host.
- `.env` (real secrets) is git-ignored. `.env.example` shows the shape only.

## Project structure

```
public/
  index.html      SPA shell (storefront + admin root, no data hardcoded)
  styles.css      Orange/white theme, hero slider + fanned cards, admin shell
  app.js          SPA: routing, slider, cart/wishlist, auth, checkout, admin
api/
  storefront.js   GET public settings + banners + products
  product.js      GET one product + related + reviews
  auth.js         POST signup / login / session / logout
  orders.js       POST place / mine / track (+ validateCoupon)
  admin.js        POST status / setup / login / data / CRUD / settings / reviews
  chat.js         POST AI chatbot (Gemini when GEMINI_API_KEY is set, else offline fallback)
  reviews.js      POST list / submit product reviews
lib/
  db.js           @libsql/client singleton + ensureSchema()
  util.js         validation, bcrypt, sessions, response helpers
db/
  schema.sql      All tables (idempotent)
scripts/
  dev.mjs         Local dev server
  migrate.mjs     Run schema.sql against DATABASE_URL
  check.mjs       node --check on every JS file
  test.mjs        End-to-end API test (61 checks, throwaway DB)
API_CONTRACT.md   The exact frontend ↔ backend contract
vercel.json       Serverless function config
.env.example      Env var shape (no real values)
```

## API at a glance

| Endpoint | Purpose |
|---|---|
| `GET /api/storefront` | Public settings, active banners, active products |
| `GET /api/product?id=N` | One product + related + reviews |
| `POST /api/auth` | `signup` / `login` / `session` / `logout` |
| `POST /api/orders` | `place` / `mine` / `track` |
| `POST /api/admin` | `status` / `setup` / `login` / `data` / product+ banner CRUD / settings / payment / order status / email+password change / reviews |
| `POST /api/chat` | AI chatbot (Gemini when key set, offline fallback otherwise) |
| `POST /api/reviews` | `list` / `submit` product reviews |

Full request/response shapes: [`API_CONTRACT.md`](API_CONTRACT.md).

## What this store does NOT do

- No online payment gateway — payment is manual bKash/Nagad/Rocket
  send-money with a TrxID, confirmed by the admin (as specified).
- No email sending — after the admin marks an order delivered, the
  per-product delivery/download link appears in the buyer's account
  (Profile → "আমার অর্ডার" and the Track Order page); add an email provider
  later if needed.
- No file uploads — all images are links, by design (saves hosting).
