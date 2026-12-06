// BONGOZE STORE — product reviews & ratings.
//
// POST /api/reviews  { action: 'list' | 'submit', ... }
//
//   list   { productId }            → public: latest reviews + average rating.
//   submit { productId, rating, comment } + customer Bearer token
//          → one review per customer per product (re-submitting updates it).
//            The product's `rating` column is recomputed server-side as the
//            average of all reviews, so card stars are always real data.
//            Reviews start EMPTY — nothing is ever invented.
//
// Admin deletion lives in /api/admin.js (action: deleteReview).

import { getDb, ensureSchema, all, get, run } from '../lib/db.js';
import { json, readBody, resolveSession } from '../lib/util.js';

const MAX_COMMENT_LEN = 500;

async function recomputeRating(productId) {
  const row = await get(
    'SELECT AVG(rating) AS avg, COUNT(*) AS n FROM reviews WHERE product_id = ?',
    [productId],
  );
  const avg = row && row.n > 0 ? Math.round(Number(row.avg) * 10) / 10 : 0;
  await run('UPDATE products SET rating = ? WHERE id = ?', [avg, productId]);
  return avg;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' });
  await ensureSchema();

  let body;
  try {
    body = await readBody(req);
  } catch {
    return json(res, 400, { ok: false, error: 'অবৈধ অনুরোধ।' });
  }

  const action = body.action || 'list';
  const productId = Number(body.productId);

  if (action === 'list') {
    if (!productId) return json(res, 400, { ok: false, error: 'productId দিন।' });
    const product = await get('SELECT id, rating FROM products WHERE id = ?', [productId]);
    if (!product) return json(res, 404, { ok: false, error: 'প্রোডাক্ট পাওয়া যায়নি।' });
    const reviews = await all(
      'SELECT id, name, rating, comment, created_at FROM reviews WHERE product_id = ? ORDER BY id DESC LIMIT 20',
      [productId],
    );
    const countRow = await get('SELECT COUNT(*) AS n FROM reviews WHERE product_id = ?', [productId]);
    return json(res, 200, {
      ok: true,
      reviews: reviews.map((r) => ({
        id: r.id,
        name: r.name,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.created_at,
      })),
      count: countRow ? countRow.n : 0,
      avgRating: product.rating || 0,
    });
  }

  if (action === 'submit') {
    const session = await resolveSession(getDb(), req);
    if (!session || session.role !== 'customer') {
      return json(res, 401, { ok: false, error: 'রিভিউ দিতে লগইন করুন।' });
    }
    const customer = await get('SELECT id, name FROM customers WHERE id = ?', [
      session.userId,
    ]);
    if (!customer) return json(res, 401, { ok: false, error: 'রিভিউ দিতে লগইন করুন।' });
    if (!productId) return json(res, 400, { ok: false, error: 'productId দিন।' });
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return json(res, 400, { ok: false, error: 'রেটিং ১ থেকে ৫-এর মধ্যে দিন।' });
    }
    const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
    if (comment.length > MAX_COMMENT_LEN) {
      return json(res, 400, { ok: false, error: `মন্তব্য ${MAX_COMMENT_LEN} অক্ষরের মধ্যে লিখুন।` });
    }
    const product = await get('SELECT id, active FROM products WHERE id = ?', [productId]);
    if (!product || !product.active) {
      return json(res, 404, { ok: false, error: 'প্রোডাক্ট পাওয়া যায়নি।' });
    }
    const existing = await get(
      'SELECT id FROM reviews WHERE product_id = ? AND customer_id = ?',
      [productId, customer.id],
    );
    if (existing) {
      await run(
        'UPDATE reviews SET rating = ?, comment = ?, created_at = datetime(\'now\') WHERE id = ?',
        [rating, comment, existing.id],
      );
    } else {
      await run(
        'INSERT INTO reviews (product_id, customer_id, name, rating, comment) VALUES (?, ?, ?, ?, ?)',
        [productId, customer.id, customer.name || 'গ্রাহক', rating, comment],
      );
    }
    const avg = await recomputeRating(productId);
    return json(res, 200, { ok: true, avgRating: avg });
  }

  return json(res, 400, { ok: false, error: 'অজানা action।' });
}
