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
`products`, `banners`, `orders`.

- `settings`: site_name, tagline, hotline, support_email, whatsapp,
  pay_bkash, pay_nagad, pay_rocket, pay_note, marquee (JSON array of strings),
  tracking (JSON object, e.g. `{gaId:'', fbPixelId:''}`).
- `admins`: id, email UNIQUE, pass_hash (bcryptjs), created_at.
- `customers`: id, name, phone UNIQUE, email UNIQUE, pass_hash, created_at.
- `sessions`: token PRIMARY KEY, role, user_id, email, created_at, expires_at.
- `products`: id, title, creator, category, price, old_price, stock (-1 = unlimited),
  cover (image URL), chips (JSON array), format, description, sample_url, sample_name,
  rating REAL DEFAULT 0, sold INT DEFAULT 0, active INT DEFAULT 1, sort INT DEFAULT 0,
  created_at.
- `banners`: id, tag, title, sub, price NULL, old_price NULL, bg_image (URL),
  btn_text, btn_link, btn2_text, btn2_link, cards (JSON array of image URLs, max 3),
  product_id NULL, sort INT DEFAULT 0, active INT DEFAULT 1, created_at.
- `orders`: id, order_no UNIQUE (`BZ` + (1000 + id)), customer_id NULL,
  customer_name, phone, email, items (JSON array of {id, title, price, qty}),
  total, method (`bkash`|`nagad`|`rocket`), sender_number, trx_id,
  status (`পেন্ডিং`|`ডেলিভারি সম্পন্ন`|`বাতিল`), created_at.

## Endpoints

### GET /api/storefront
Returns public data for the storefront.
Response:
```json
{ "ok": true,
  "settings": { "siteName": "...", "tagline": "...", "hotline": "", "supportEmail": "",
                "whatsapp": "", "pay": { "bkash": "", "nagad": "", "rocket": "", "note": "" },
                "marquee": [], "tracking": { "gaId": "", "fbPixelId": "" } },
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
Response: `{ok:true, product:{...same shape...}, related:[...up to 4 same-category, other ids...]}`.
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
- `place` {items:[{id, qty}], method, senderNumber, trxId, name, phone, email?, token?}
  - `items` non-empty; `method` in bkash/nagad/rocket; `senderNumber` valid BD phone;
    `trxId` non-empty; `name` + `phone` required (from token's customer if logged in,
    else from body).
  - Server re-reads every product from the DB, computes `total` from stored prices,
    validates `active=1` and stock (`stock = -1` unlimited, else `stock >= qty`).
    Any failure → `{ok:false, error:'...'}` and NO order is created.
  - On success: insert order (status `পেন্ডিং`, order_no `BZ` + (1000 + id)),
    decrement stock, increment `sold`. → `{ok:true, order:{orderNo, total, status}}`
- `mine` {token} → customer role only. `{ok:true, orders:[{orderNo, total, method, trxId, status, items, createdAt}]}` newest first.
- `track` {orderNo, phone} → `{ok:true, order:{orderNo, total, status, items, createdAt}}`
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
    orders:[{id, orderNo, customerName, phone, email, items, total, method, senderNumber, trxId, status, createdAt}] newest first,
    customers:[{id, name, phone, email, createdAt}] newest first,
    settings:{siteName, tagline, hotline, supportEmail, whatsapp,
              pay:{bkash, nagad, rocket, note}, marquee:[], tracking:{gaId, fbPixelId}}}`
  `revenue` = sum of totals of non-cancelled orders. `soldItems` = sum of sold.
- `saveProduct` {id?, title, creator, category, price, oldPrice, stock, cover, chips, format, description, sampleUrl, sampleName, active}
  Validate: title non-empty; category in fixed list; price >= 1 integer;
  oldPrice >= 0; stock integer (-1 unlimited). Insert or update. → `{ok:true, product}`
- `deleteProduct` {id} → `{ok:true}`
- `saveBanner` {id?, tag, title, sub, price, oldPrice, bgImage, btnText, btnLink, btn2Text, btn2Link, cards[], productId, active, sort}
  Validate: title non-empty; cards = array of URLs, max 3. → `{ok:true, banner}`
- `deleteBanner` {id} → `{ok:true}`
- `saveSettings` {siteName, tagline, hotline, supportEmail, whatsapp, marquee[], tracking{}}
  marquee = array of strings (one per line in the admin form). → `{ok:true}`
- `savePayment` {bkash, nagad, rocket, note} → `{ok:true}`
- `setOrderStatus` {id, status} — status in `পেন্ডিং`, `ডেলিভারি সম্পন্ন`, `বাতিল`.
  When changing TO `বাতিল` from another status, restore each item's stock/sold.
  → `{ok:true}`
- `changeEmail` {email, password} — requires current admin password; new email must be
  valid and not a customer email. → `{ok:true}`
- `changePassword` {currentPassword, newPassword} — new password >= 6. → `{ok:true}`

## Frontend storage rules (MUST follow)

- `localStorage` may hold ONLY: session token (`bz_token`), role (`bz_role`),
  cart (`bz_cart`: `{productId: qty}`), wishlist (`bz_wish`: `{productId: true}`).
- NEVER store products, banners, orders, customers, settings, or admin credentials
  in localStorage. All of that comes from the API only.
- Cart/wishlist updates must NOT re-render the product grid (no blink): update the
  button/count in place.
- Admin is reached ONLY via the `#admin` hash route. No admin button/link anywhere
  on the storefront. The storefront ALWAYS renders first; `#admin` shows setup/login/shell.
