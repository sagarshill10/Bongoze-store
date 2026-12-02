import { ensureSchema, all, get } from '../lib/db.js';
import { json, mapProduct, mapBanner, mapSettings } from '../lib/util.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'GET') {
      return json(res, 405, { ok: false, error: 'পদ্ধতি অনুমোদিত নয়' });
    }
    await ensureSchema();
    const settingsRow = await get('SELECT * FROM settings WHERE id = 1');
    const banners = await all(
      'SELECT * FROM banners WHERE active = 1 ORDER BY sort ASC, id ASC',
    );
    const products = await all(
      'SELECT * FROM products WHERE active = 1 ORDER BY sort ASC, id ASC',
    );
    return json(res, 200, {
      ok: true,
      settings: mapSettings(settingsRow),
      banners: banners.map((b) => mapBanner(b)),
      products: products.map((p) => mapProduct(p)),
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
