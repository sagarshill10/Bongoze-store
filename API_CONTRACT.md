# BONGOZE STORE — API Contract (Vercel rebuild)

This file is the single source of truth for the frontend ↔ backend contract.
Both sides MUST follow it exactly. Do not invent extra fields or rename anything.

## Conventions

- Base: same origin. Frontend calls `/api/storefront`, `/api/product`, `/api/auth`,
  `/api/orders`, `/api/admin`.
- All responses are JSON: `{ok:true, ...}` on success, `{ok:false, error:'...'}` on failure.
  User-facing error strings are in Bangla.
- Auth: `Authorization: Bearer <token>` header. Tokens are random 32-byte hex strings
  stored in the `sessions` table (role `admin` | `customer`, `expires_at` = now + 30 days),
  resolved per request. No JWT secret needed.
- Money is integer Taka (৳). Discount % is NEVER stored — computed wherever shown:
  `oldPrice > price ? Math.round((1 - price/oldPrice) * 100) : 0`.
- Dates: ISO strings (`new Date().toISOString()`).
- Bangladeshi phone: normalize by stripping spaces/dashes, converting `+880`/`880` prefix
  to `0`; valid iff `/^01[3-9]\d{8}$/`.
- Email: `/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/`.
- Categories (fixed): `ebook`, `course`, `template`, `preset`, `software`, `bundle`.
  Bangla names live in the frontend: ইবুক, অনলাইন কোর্স, টেমপ্লেট, প্রিসেট ও LUTs,
  সফটওয়্যার ও টুলস, বান্ডল প্যাক.

## Database (SQLite / libSQL — Turso)

Schema lives in `db/schema.sql` (idempotent `CREATE TABLE IF NOT EXISTS`).
Tables: `settings` (single row, id=1), `admins`, `customers`, `sessions`,
`products`, `banners`, `coupons`, `orders`, `reviews`. Columns added after the
first deploy (`logo_url`, `favicon_url`, `coupon_code`, `discount`, `faq`,
`delivery_url`, `delivery_note`) are added by `ensureSchema()` in `lib/db.js`
when missing, so an existing live database upgrades itself on the next
request or `npm run migrate`.

- `settings`: site_name, tagline, hotline, support_email, whatsapp,
  logo_url, favicon_url, pay_bkash, pay_nagad, pay_rocket, pay_note,
  marquee (JSON array of strings), faq (JSON array of `{q, a}` — empty =
  the 5 default questions), tracking (JSON object, e.g. `{gaId:'', fbPixelId:''}`).
- `coupons`: id, code UNIQUE (uppercase A–Z0–9-, 3–20 chars),
  type (`percent` 1–90 | `flat` >= 1 ৳), value, min_total (0 = none),
  max_uses (0 = unlimited), used_count, active, expires_at (`YYYY-MM-DD`
  or '' = no expiry), created_at.
- `admins`: id, email UNIQUE, pass_hash (bcryptjs), created_at.
- `customers`: id, name, phone UNIQUE, email UNIQUE, pass_hash, created_at.
- `sessions`: token PRIMARY KEY, role, user_id, email, created_at, expires_at.
- `products`: id, title, creator, category, price, old_price, stock (-1 = unlimited),
  cover (image URL), chips (JSON array), format, description, sample_url, sample_name,
  delivery_url (download link, link only — shown to the buyer only on their own
  order after it is delivered; NEVER in the public storefront), delivery_note,
  rating REAL DEFAULT 0 (average of reviews, recomputed server-side), sold INT DEFAULT 0,
  active INT DEFAULT 1, sort INT DEFAULT 0, created_at.
- `reviews`: id, product_id, customer_id, name, rating (1–5), comment,
  created_at. UNIQUE (product_id, customer_id) — one review per customer per
  product; re-submitting updates it. Starts empty; nothing is ever invented.
- `banners`: id, tag, title, sub, price NULL, old_price NULL, bg_image (URL),
  btn_text, btn_link, btn2_text, btn2_link, cards (JSON array of image URLs, max 3),
  product_id NULL, sort INT DEFAULT 0, active INT DEFAULT 1, created_at.
- `orders`: id, order_no UNIQUE (`BZ` + (1000 + id)), customer_id NULL,
  customer_name, phone, email, items (JSON array of {id, title, price, qty}),
  total (after any coupon discount), coupon_code ('' when none),
  discount (0 when none), method (`bkash`|`nagad`|`rocket`), sender_number, trx_id,
  status (`পেন্ডিং`|`ডেলিভারি সম্পন্ন`|`বাতিল`), created_at.
  A coupon's `used_count` increments only on a successful order; cancelling
  an order does NOT refund the coupon use.

## Endpoints

### GET /api/storefront
Returns public data for the storefront.
Response:
```json
{ "ok": true,
  "settings": { "siteName": "...", "tagline": "...", "hotline": "", "supportEmail": "",
                "whatsapp": "", "logoUrl": "", "faviconUrl": "",
                "pay": { "bkash": "", "nagad": "", "rocket": "", "note": "" },
                "marquee": [], "faq": [{ "q": "...", "a": "..." }],
                "tracking": { "gaId": "", "fbPixelId": "" } },
  "banners": [ { "id": 1, "tag": "", "title": "...", "sub": "", "price": null, "oldPrice": null,
                 "bgImage": "", "btnText": "", "btnLink": "", "btn2Text": "", "btn2Link": "",
                 "cards": ["https://..."], "productId": null } ],
  "products": [ { "id": 1, "title": "...", "creator": "", "category": "ebook", "price": 990,
                  "oldPrice": 1800, "stock": -1, "cover": "https://...", "chips": [],
                  "format": "", "description": "", "sampleUrl": "", "sampleName": "",
                  "rating": 0, "sold": 0 } ] }
```
Only `active = 1` rows, ordered by `sort ASC, id ASC`.

### GET /api/product?id=N
Response: `{ok:true, product:{...same shape...}, related:[...up to 4 same-category, other ids...], reviews:[{id, name, rating, comment, createdAt}] (latest 20), reviewCount}`.
404 → `{ok:false, error:'প্রোডাক্ট পাওয়া যায়নি'}`.

### POST /api/auth — body {action, ...}
- `signup` {name, phone, email, password}
  Validate: name non-empty; phone valid BD; email valid; password >= 6.
  Reject duplicate phone → `এই নম্বর দিয়ে ইতিমধ্যে অ্যাকাউন্ট আছে`;
  duplicate email → `এই ইমেইল দিয়ে ইতিমধ্যে অ্যাকাউন্ট আছে`;
  email equal to the admin email → `এই ইমেইলটি অ্যাডমিনের — অন্য ইমেইল ব্যবহার করুন`.
  → `{ok:true, token, role:'customer', user:{id, name, phone, email}}`
- `login` {identifier, password}
  If identifier contains `@`: check `admins` first, then `customers`.
  Else (phone): check `customers` only.
  Wrong/missing → `অ্যাকাউন্ট পাওয়া যায়নি` / `পাসওয়ার্ড মিলছে না`.
  → `{ok:true, token, role, user:{id, name?, phone?, email}}`
  (admin user object: `{id, email}` only.)
- `session` {token} → `{ok:true, session:{role, user} | null}` (expired/missing → null).
- `logout` {token} → `{ok:true}` (delete the session row).

### POST /api/orders — body {action, ...}
- `validateCoupon` {code, items:[{id, qty}]}
  Re-reads prices from the DB, checks the coupon (active, not expired,
  use limit, minimum order) and returns
  `{ok:true, coupon:{code, type, value}, subtotal, discount, total}`.
  Display-only: `place` re-validates and re-computes.
- `place` {items:[{id, qty}], method, senderNumber, trxId, name, phone, email?, couponCode?, token?}
  - `items` non-empty; `method` in bkash/nagad/rocket; `senderNumber` valid BD phone;
    `trxId` non-empty; `name` + `phone` required (from token's customer if logged in,
    else from body).
  - Server re-reads every product from the DB, computes `total` from stored prices,
    validates `active=1` and stock (`stock = -1` unlimited, else `stock >= qty`).
    Any failure → `{ok:false, error:'...'}` and NO order is created.
  - If `couponCode` is given, the coupon is validated again here (same rules as
    `validateCoupon`); the discount is subtracted from the subtotal, the order
    stores `couponCode` + `discount`, and the coupon's `used_count` rises by 1.
  - On success: insert order (status `পেন্ডিং`, order_no `BZ` + (1000 + id)),
    decrement stock, increment `sold`. → `{ok:true, order:{orderNo, total, discount, couponCode, status}}`
- `mine` {token} → customer role only. `{ok:true, orders:[{orderNo, total, discount, couponCode, method, trxId, status, items, createdAt}]}` newest first.
  When an order's status is `ডেলিভারি সম্পন্ন`, each item that has a delivery
  link also carries `deliveryUrl` + `deliveryNote`; otherwise those fields are
  absent (never sent for pending/cancelled orders).
- `track` {orderNo, phone} → `{ok:true, order:{orderNo, customerName, total, discount, couponCode, method, trxId, status, items, createdAt}}`
  (same delivery-link rule as `mine`)
  or `{ok:false, error:'অর্ডার পাওয়া যায়নি'}` (phone must match).

### POST /api/admin — body {action, ...}
Admin token required for everything EXCEPT `status`, `setup`, `login`.
Missing/invalid/expired token → `{ok:false, error:'অ্যাডমিন লগইন প্রয়োজন'}` (HTTP 401).
- `status` {} → `{ok:true, hasAdmin: boolean}`
- `setup` {email, password}
  Reject if an admin already exists → `অ্যাডমিন ইতিমধ্যে সেট করা আছে`.
  Validate email + password >= 6. Reject email already a customer →
  `এই ইমেইল দিয়ে কাস্টমার অ্যাকাউন্ট আছে — অন্য ইমেইল ব্যবহার করুন`.
  Creates the ONE admin, returns `{ok:true, token}` (role admin session).
- `login` {email, password} → `{ok:true, token}` or `অ্যাকাউন্ট পাওয়া যায়নি` / `পাসওয়ার্ড মিলছে না`.
- `data` {} → `{ok:true,
    stats:{products, orders, revenue, customers, banners, pending, categories, soldItems},
    products:[all, incl. inactive, same shape as storefront],
    banners:[all],
    coupons:[{id, code, type, value, minTotal, maxUses, usedCount, active, expiresAt, createdAt}],
    orders:[{id, orderNo, customerName, phone, email, items, total, couponCode, discount, method, senderNumber, trxId, status, createdAt}] newest first,
    customers:[{id, name, phone, email, createdAt}] newest first,
    settings:{siteName, tagline, hotline, supportEmail, whatsapp, logoUrl, faviconUrl,
              pay:{bkash, nagad, rocket, note}, marquee:[], tracking:{gaId, fbPixelId}}}`
  `revenue` = sum of totals of non-cancelled orders. `soldItems` = sum of sold.
- `saveProduct` {id?, title, creator, category, price, oldPrice, stock, cover, chips, format, description, sampleUrl, sampleName, deliveryUrl, deliveryNote, active}
  Validate: title non-empty; category in fixed list; price >= 1 integer;
  oldPrice >= 0; stock integer (-1 unlimited). Insert or update. → `{ok:true, product}`
  (`deliveryUrl`/`deliveryNote` are returned only in the admin shape — the
  public storefront never sees them.)
- `deleteProduct` {id} → `{ok:true}`
- `saveBanner` {id?, tag, title, sub, price, oldPrice, bgImage, btnText, btnLink, btn2Text, btn2Link, cards[], productId, active, sort}
  Validate: title non-empty; cards = array of URLs, max 3. → `{ok:true, banner}`
- `deleteBanner` {id} → `{ok:true}`
- `saveCoupon` {id?, code, type, value, minTotal, maxUses, expiresAt, active}
  Validate: code `^[A-Z0-9-]{3,20}$` (uppercased server-side); type `percent`
  1–90 or `flat` >= 1; minTotal >= 0; maxUses >= 0 (0 = unlimited);
  expiresAt '' or `YYYY-MM-DD`; code must be unique. Insert or update.
  → `{ok:true, coupon}`
- `deleteCoupon` {id} → `{ok:true}`
- `saveSettings` {siteName, tagline, hotline, supportEmail, whatsapp, logoUrl, faviconUrl, marquee[], faq[], tracking{}}
  marquee = array of strings (one per line in the admin form).
  faq = array of `{q, a}` (max 20, each trimmed; empty array = the 5 default
  questions on the storefront).
  `logoUrl` / `faviconUrl` are image links only (no uploads); empty keeps the
  default bag icon, and an empty favicon falls back to the logo link. → `{ok:true}`
- `savePayment` {bkash, nagad, rocket, note} → `{ok:true}`
- `setOrderStatus` {id, status} — status in `পেন্ডিং`, `ডেলিভারি সম্পন্ন`, `বাতিল`.
  When changing TO `বাতিল` from another status, restore each item's stock/sold.
  → `{ok:true}`
- `changeEmail` {email, password} — requires current admin password; new email must be
  valid and not a customer email. → `{ok:true}`
- `changePassword` {currentPassword, newPassword} — new password >= 6. → `{ok:true}`
- `reviews` {} → `{ok:true, reviews:[{id, productId, productTitle, name, rating, comment, createdAt}]}` newest first (admin moderation list).
- `deleteReview` {id} → deletes the review and recomputes that product's average rating. → `{ok:true}`

### POST /api/chat — body {message, history?}
AI chatbot for the storefront. `message` = visitor's question (max 1000 chars);
`history` = optional array of `{role:'user'|'bot', text}` (max 10 turns, kept by
the browser only — nothing is stored server-side).
- Loads LIVE store context from Turso on every request (settings, active
  products, active coupons, banners, manual payment numbers).
- If `GEMINI_API_KEY` is set: answers via Google Gemini (`GEMINI_MODEL` env,
  default `gemini-2.0-flash`) with a strict store-only system instruction +
  the live context. The key never leaves the server. If Gemini fails (bad key,
  network, quota), it falls back silently to the offline answers.
- Without a key: answers from the live context with server-side keyword
  matching (greeting, product price lookup, product list, coupons, payment
  steps, delivery, store info). Off-topic questions get a polite Bangla
  refusal. A price asked for a product that is not in the store is answered
  plainly ("ওই নামের প্রোডাক্টটি এখন আমাদের স্টোরে নেই") — never invented.
- Order status is NEVER checked here (visitors use Track Order).
- Security: max 20 messages/minute/IP (in-memory window, HTTP 429 after that);
  message > 1000 chars → 400. No conversation logging to the DB.
- Response: `{ok:true, reply:'...', source:'gemini'|'fallback'}`.

### POST /api/reviews — body {action, ...}
- `list` {productId} → `{ok:true, reviews:[{id, name, rating, comment, createdAt}] (latest 20), count, avgRating}`.
- `submit` {productId, rating, comment} + customer Bearer token
  Validate: rating integer 1–5; comment max 500 chars; product exists and is
  active. One review per customer per product — re-submitting updates it.
  The product's `rating` is recomputed server-side as the average of all
  reviews. → `{ok:true, avgRating}`.
  Not logged in → 401 `রিভিউ দিতে লগইন করুন`.

## Frontend storage rules (MUST follow)

- `localStorage` may hold ONLY: session token (`bz_token`), role (`bz_role`),
  cart (`bz_cart`: `{productId: qty}`), wishlist (`bz_wish`: `{productId: true}`).
  The chatbot conversation is kept in memory only — never in localStorage.
- NEVER store products, banners, orders, customers, settings, or admin credentials
  in localStorage. All of that comes from the API only.
- Cart/wishlist updates must NOT re-render the product grid (no blink): update the
  button/count in place.
- Admin is reached ONLY via the `#admin` hash route. No admin button/link anywhere
  on the storefront. The storefront ALWAYS renders first; `#admin` shows setup/login/shell.
