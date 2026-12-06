import { ensureSchema, all, get } from '../lib/db.js';
import { json, mapProduct } from '../lib/util.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'GET') {
      return json(res, 405, { ok: false, error: 'পদ্ধতি অনুমোদিত নয়' });
    }
    await ensureSchema();
    const id = Number(req.query?.id);
    if (!Number.isInteger(id) || id < 1) {
      return json(res, 404, { ok: false, error: 'প্রোডাক্ট পাওয়া যায়নি' });
    }
    const row = await get(
      'SELECT * FROM products WHERE id = ? AND active = 1',
      [id],
    );
    if (!row) {
      return json(res, 404, { ok: false, error: 'প্রোডাক্ট পাওয়া যায়নি' });
    }
    const related = await all(
      'SELECT * FROM products WHERE category = ? AND id != ? AND active = 1 ORDER BY sort ASC, id ASC LIMIT 4',
      [row.category, id],
    );
    // Real customer reviews only — starts empty; nothing is ever invented.
    const reviews = await all(
      'SELECT id, name, rating, comment, created_at FROM reviews WHERE product_id = ? ORDER BY id DESC LIMIT 20',
      [id],
    );
    const countRow = await get('SELECT COUNT(*) AS n FROM reviews WHERE product_id = ?', [id]);
    return json(res, 200, {
      ok: true,
      product: mapProduct(row),
      related: related.map((p) => mapProduct(p)),
      reviews: reviews.map((r) => ({
        id: r.id,
        name: r.name,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.created_at,
      })),
      reviewCount: countRow ? countRow.n : 0,
    });
  } catch (e) {
    if (e && typeof e.status === 'number' && e.error) {
      return json(res, e.status, { ok: false, error: e.error });
    }
    console.error(e);
    return json(res, 500, {
      ok: false,
      error: 'সার্ভার সমস্যা হয়েছে, পরে আবার চেষ্টা করুন',
    });
  }
}
