import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';

export function json(res, status, obj) {
  if (res && typeof res.status === 'function') {
    res.status(status).json(obj);
    return;
  }
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

export async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
      if (!req.body.trim()) return {};
      try {
        return JSON.parse(req.body);
      } catch {
        return {};
      }
    }
  }
  if (typeof req[Symbol.asyncIterator] !== 'function') return {};
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

// Normalize a Bangladeshi phone number. Returns the normalized 01XXXXXXXXX
// form, or null when invalid.
export function validBdPhone(v) {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  let s = String(v).replace(/[\s-]/g, '');
  if (s.startsWith('+880')) s = '0' + s.slice(4);
  else if (s.startsWith('880')) s = '0' + s.slice(3);
  return /^01[3-9]\d{8}$/.test(s) ? s : null;
}

export function validEmail(v) {
  return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export function newToken() {
  return randomBytes(32).toString('hex');
}

export function getBearer(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim() || null;
  }
  return null;
}

export async function createSession(db, role, userId, email) {
  const token = newToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await db.execute({
    sql: 'INSERT INTO sessions (token, role, user_id, email, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
    args: [token, role, userId, email, now.toISOString(), expiresAt],
  });
  return token;
}

// Resolves a session from the Authorization header or req.body.token.
// Returns {role, userId, email, token} or null (missing / expired).
export async function resolveSession(db, req, tokenOverride) {
  const token =
    tokenOverride ||
    getBearer(req) ||
    (req.body && typeof req.body === 'object' ? req.body.token : null) ||
    null;
  if (!token || typeof token !== 'string') return null;
  const result = await db.execute({
    sql: 'SELECT * FROM sessions WHERE token = ?',
    args: [token],
  });
  const row = result.rows[0];
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    await db
      .execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] })
      .catch(() => {});
    return null;
  }
  return { role: row.role, userId: row.user_id, email: row.email, token };
}

export async function requireAdmin(db, req) {
  const session = await resolveSession(db, req);
  if (!session || session.role !== 'admin') {
    throw { status: 401, error: 'অ্যাডমিন লগইন প্রয়োজন' };
  }
  return session;
}

export function discPct(price, oldPrice) {
  return oldPrice > price ? Math.round((1 - price / oldPrice) * 100) : 0;
}

export function parseJson(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value;
  try {
    const parsed = JSON.parse(value);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

export function mapProduct(row, admin = false) {
  if (!row) return null;
  const product = {
    id: row.id,
    title: row.title,
    creator: row.creator ?? '',
    category: row.category,
    price: row.price,
    oldPrice: row.old_price ?? 0,
    stock: row.stock,
    cover: row.cover ?? '',
    chips: parseJson(row.chips, []),
    format: row.format ?? '',
    description: row.description ?? '',
    sampleUrl: row.sample_url ?? '',
    sampleName: row.sample_name ?? '',
    rating: row.rating ?? 0,
    sold: row.sold ?? 0,
  };
  if (admin) {
    product.active = row.active ? 1 : 0;
    product.sort = row.sort ?? 0;
    // Delivery link is admin-only here — the storefront never sees it.
    // Buyers see it only on their own order, after the admin marks it
    // delivered (see api/orders.js).
    product.deliveryUrl = row.delivery_url ?? '';
    product.deliveryNote = row.delivery_note ?? '';
  }
  return product;
}

export function mapBanner(row, admin = false) {
  if (!row) return null;
  const banner = {
    id: row.id,
    tag: row.tag ?? '',
    title: row.title,
    sub: row.sub ?? '',
    price: row.price ?? null,
    oldPrice: row.old_price ?? null,
    bgImage: row.bg_image ?? '',
    btnText: row.btn_text ?? '',
    btnLink: row.btn_link ?? '',
    btn2Text: row.btn2_text ?? '',
    btn2Link: row.btn2_link ?? '',
    cards: parseJson(row.cards, []),
    productId: row.product_id ?? null,
  };
  if (admin) {
    banner.active = row.active ? 1 : 0;
    banner.sort = row.sort ?? 0;
  }
  return banner;
}

export function mapCoupon(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    type: row.type ?? 'percent',
    value: row.value ?? 0,
    minTotal: row.min_total ?? 0,
    maxUses: row.max_uses ?? 0,
    usedCount: row.used_count ?? 0,
    active: row.active ? 1 : 0,
    expiresAt: row.expires_at ?? '',
    createdAt: row.created_at ?? '',
  };
}

// Returns {ok:true, discount} or {ok:false, error} (Bangla) for a coupon
// against a subtotal. `today` is 'YYYY-MM-DD' (UTC date part).
export function couponDiscount(coupon, subtotal, today) {
  if (!coupon || coupon.active !== 1) {
    return { ok: false, error: 'কুপন কোডটি সঠিক নয়' };
  }
  if (coupon.expires_at && today > coupon.expires_at) {
    return { ok: false, error: 'কুপনের মেয়াদ শেষ হয়ে গেছে' };
  }
  if (coupon.max_uses > 0 && (coupon.used_count ?? 0) >= coupon.max_uses) {
    return { ok: false, error: 'কুপনটির ব্যবহারের সীমা শেষ' };
  }
  if (subtotal < (coupon.min_total ?? 0)) {
    return {
      ok: false,
      error: 'এই কুপনের জন্য ন্যূনতম ৳' + (coupon.min_total || 0) + ' অর্ডার করতে হবে',
    };
  }
  const discount =
    coupon.type === 'flat'
      ? Math.min(coupon.value, subtotal)
      : Math.min(Math.floor((subtotal * coupon.value) / 100), subtotal);
  return { ok: true, discount };
}

export function mapSettings(row) {
  const defaults = {
    siteName: 'BONGOZE STORE',
    tagline: '',
    hotline: '',
    supportEmail: '',
    whatsapp: '',
    logoUrl: '',
    faviconUrl: '',
    pay: { bkash: '', nagad: '', rocket: '', note: '' },
    marquee: [],
    faq: DEFAULT_FAQ,
    tracking: { gaId: '', fbPixelId: '' },
  };
  if (!row) return defaults;
  const storedFaq = parseJson(row.faq, []);
  return {
    siteName: row.site_name ?? defaults.siteName,
    tagline: row.tagline ?? '',
    hotline: row.hotline ?? '',
    supportEmail: row.support_email ?? '',
    whatsapp: row.whatsapp ?? '',
    logoUrl: row.logo_url ?? '',
    faviconUrl: row.favicon_url ?? '',
    pay: {
      bkash: row.pay_bkash ?? '',
      nagad: row.pay_nagad ?? '',
      rocket: row.pay_rocket ?? '',
      note: row.pay_note ?? '',
    },
    marquee: parseJson(row.marquee, []),
    // Empty (never set by admin) = the default questions below.
    faq: Array.isArray(storedFaq) && storedFaq.length ? storedFaq : DEFAULT_FAQ,
    tracking: { gaId: '', fbPixelId: '', ...parseJson(row.tracking, {}) },
  };
}

// Default FAQ shown on the storefront until the admin edits it in
// Site Settings. Delivery answers describe the REAL flow: the admin
// verifies the manual payment, then the download link appears in the
// buyer's account (Orders page) — never "instant email delivery".
export const DEFAULT_FAQ = [
  {
    q: 'পেমেন্টের পর প্রোডাক্ট কীভাবে পাব?',
    a: 'অর্ডার করার সময় যে মাধ্যমে পেমেন্ট করেছেন, সেই নম্বরে টাকা পাঠিয়ে TrxID দিলে অর্ডারটি জমা হয়। অ্যাডমিন পেমেন্ট যাচাই করে অর্ডারটি "ডেলিভারি সম্পন্ন" করলেই আপনার অ্যাকাউন্টের "আমার অর্ডার" পেজে ডাউনলোড লিংক পেয়ে যাবেন — ইবুক ও টেমপ্লেটে ডাউনলোড লিংক, কোর্সে অ্যাকাউন্ট অ্যাক্সেস, আর সফটওয়্যারে লাইসেন্স কি। কোনো ডেলিভারি চার্জ নেই।',
  },
  {
    q: 'কোন কোন মাধ্যমে পেমেন্ট করা যাবে?',
    a: 'বিকাশ, নগদ ও রকেট — তিনটি মোবাইল ব্যাংকিং মাধ্যমেই সেন্ড মানি করে পেমেন্ট করা যাবে।',
  },
  {
    q: 'কোর্স কিনলে কতদিন অ্যাক্সেস থাকবে?',
    a: 'সব কোর্সেই লাইফটাইম অ্যাক্সেস — একবার কিনলেই যেকোনো সময়, যেকোনো ডিভাইস থেকে দেখতে পারবেন। কোর্সে নতুন লেসন যোগ হলে তাও ফ্রি পেয়ে যাবেন।',
  },
  {
    q: 'সফটওয়্যারের লাইসেন্স কি কীভাবে পাব?',
    a: 'পেমেন্ট যাচাই হলে লাইসেন্স কি আপনার অ্যাকাউন্টের অর্ডার পেজে ডেলিভারি লিংক হিসেবে দেওয়া হবে, সঙ্গে থাকবে ধাপে ধাপে অ্যাক্টিভেশন গাইড। কোনো সমস্যা হলে আমাদের সাপোর্ট টিম সাহায্য করবে।',
  },
  {
    q: 'প্রোডাক্টে সমস্যা হলে রিফান্ড পাব?',
    a: 'হ্যাঁ। ডাউনলোড লিংক কাজ না করলে, ফাইল নষ্ট থাকলে বা বর্ণনার সঙ্গে প্রোডাক্ট না মিললে ৭ দিনের মধ্যে জানালেই সম্পূর্ণ টাকা ফেরত দেওয়া হবে — একই পেমেন্ট মাধ্যমে।',
  },
];
