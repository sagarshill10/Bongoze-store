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

export function mapSettings(row) {
  const defaults = {
    siteName: 'BONGOZE STORE',
    tagline: '',
    hotline: '',
    supportEmail: '',
    whatsapp: '',
    pay: { bkash: '', nagad: '', rocket: '', note: '' },
    marquee: [],
    tracking: { gaId: '', fbPixelId: '' },
  };
  if (!row) return defaults;
  return {
    siteName: row.site_name ?? defaults.siteName,
    tagline: row.tagline ?? '',
    hotline: row.hotline ?? '',
    supportEmail: row.support_email ?? '',
    whatsapp: row.whatsapp ?? '',
    pay: {
      bkash: row.pay_bkash ?? '',
      nagad: row.pay_nagad ?? '',
      rocket: row.pay_rocket ?? '',
      note: row.pay_note ?? '',
    },
    marquee: parseJson(row.marquee, []),
    tracking: { gaId: '', fbPixelId: '', ...parseJson(row.tracking, {}) },
  };
}
