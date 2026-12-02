import { getDb, ensureSchema, get, all, run } from '../lib/db.js';
import {
  json,
  readBody,
  validEmail,
  hashPassword,
  verifyPassword,
  createSession,
  requireAdmin,
  mapProduct,
  mapBanner,
  mapSettings,
  parseJson,
} from '../lib/util.js';

const CATEGORIES = ['ebook', 'course', 'template', 'preset', 'software', 'bundle'];
const ORDER_STATUSES = ['পেন্ডিং', 'ডেলিভারি সম্পন্ন', 'বাতিল'];

function toInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) ? n : fallback;
}

function str(value, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

async function runTx(db, fn) {
  if (typeof db.transaction === 'function') {
    const tx = await db.transaction('write');
    try {
      const out = await fn(tx);
      await tx.commit();
      return out;
    } catch (e) {
      try {
        await tx.rollback();
      } catch {
        // ignore rollback errors
      }
      throw e;
    }
  }
  return fn(db);
}

function exec(target, sql, args) {
  return target.execute({ sql, args });
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      return json(res, 405, { ok: false, error: 'পদ্ধতি অনুমোদিত নয়' });
    }
    await ensureSchema();
    const db = getDb();
    const body = await readBody(req);
    req.body = body;
    const action = body.action;

    if (action === 'status') {
      const row = await get('SELECT COUNT(*) AS n FROM admins');
      return json(res, 200, { ok: true, hasAdmin: (row?.n ?? 0) > 0 });
    }

    if (action === 'setup') {
      const existing = await get('SELECT id FROM admins LIMIT 1');
      if (existing) {
        return json(res, 400, {
          ok: false,
          error: 'অ্যাডমিন ইতিমধ্যে সেট করা আছে',
        });
      }
      const email = typeof body.email === 'string' ? body.email.trim() : '';
      const password = body.password;
      if (!validEmail(email)) {
        return json(res, 400, { ok: false, error: 'সঠিক ইমেইল দিন' });
      }
      if (typeof password !== 'string' || password.length < 6) {
        return json(res, 400, {
          ok: false,
          error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে',
        });
      }
      const customer = await get('SELECT id FROM customers WHERE email = ?', [
        email,
      ]);
      if (customer) {
        return json(res, 400, {
          ok: false,
          error:
            'এই ইমেইল দিয়ে কাস্টমার অ্যাকাউন্ট আছে — অন্য ইমেইল ব্যবহার করুন',
        });
      }
      const passHash = await hashPassword(password);
      const inserted = await run(
        'INSERT INTO admins (email, pass_hash, created_at) VALUES (?, ?, ?)',
        [email, passHash, new Date().toISOString()],
      );
      const id = Number(inserted.lastInsertRowid);
      const token = await createSession(db, 'admin', id, email);
      return json(res, 200, { ok: true, token });
    }

    if (action === 'login') {
      const email = typeof body.email === 'string' ? body.email.trim() : '';
      const password = body.password;
      const admin = email
        ? await get('SELECT * FROM admins WHERE email = ?', [email])
        : null;
      if (!admin) {
        return json(res, 404, { ok: false, error: 'অ্যাকাউন্ট পাওয়া যায়নি' });
      }
      if (
        typeof password !== 'string' ||
        !(await verifyPassword(password, admin.pass_hash))
      ) {
        return json(res, 401, { ok: false, error: 'পাসওয়ার্ড মিলছে না' });
      }
      const token = await createSession(db, 'admin', admin.id, admin.email);
      return json(res, 200, { ok: true, token });
    }

    // Everything below requires an admin session.
    const session = await requireAdmin(db, req);

    if (action === 'data') {
      const products = await all(
        'SELECT * FROM products ORDER BY sort ASC, id ASC',
      );
      const banners = await all(
        'SELECT * FROM banners ORDER BY sort ASC, id ASC',
      );
      const orders = await all('SELECT * FROM orders ORDER BY id DESC');
      const customers = await all('SELECT * FROM customers ORDER BY id DESC');
      const settingsRow = await get('SELECT * FROM settings WHERE id = 1');
      const revenue = orders
        .filter((o) => o.status !== 'বাতিল')
        .reduce((sum, o) => sum + (o.total || 0), 0);
      const pending = orders.filter((o) => o.status === 'পেন্ডিং').length;
      const categories = new Set(products.map((p) => p.category)).size;
      const soldItems = products.reduce((sum, p) => sum + (p.sold || 0), 0);
      return json(res, 200, {
        ok: true,
        stats: {
          products: products.length,
          orders: orders.length,
          revenue,
          customers: customers.length,
          banners: banners.length,
          pending,
          categories,
          soldItems,
        },
        products: products.map((p) => mapProduct(p, true)),
        banners: banners.map((b) => mapBanner(b, true)),
        orders: orders.map((o) => ({
          id: o.id,
          orderNo: o.order_no,
          customerName: o.customer_name,
          phone: o.phone,
          email: o.email ?? '',
          items: parseJson(o.items, []),
          total: o.total,
          method: o.method,
          senderNumber: o.sender_number,
          trxId: o.trx_id,
          status: o.status,
          createdAt: o.created_at,
        })),
        customers: customers.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          email: c.email,
          createdAt: c.created_at,
        })),
        settings: mapSettings(settingsRow),
      });
    }

    if (action === 'saveProduct') {
      const title = str(body.title).trim();
      const category = body.category;
      const price = toInt(body.price, NaN);
      const oldPrice = toInt(body.oldPrice, NaN);
      const stock = toInt(body.stock, NaN);
      if (!title) {
        return json(res, 400, { ok: false, error: 'প্রোডাক্টের নাম দিন' });
      }
      if (!CATEGORIES.includes(category)) {
        return json(res, 400, { ok: false, error: 'সঠিক ক্যাটাগরি দিন' });
      }
      if (!Number.isInteger(price) || price < 1) {
        return json(res, 400, { ok: false, error: 'সঠিক দাম দিন' });
      }
      if (!Number.isInteger(oldPrice) || oldPrice < 0) {
        return json(res, 400, { ok: false, error: 'সঠিক পুরোনো দাম দিন' });
      }
      if (!Number.isInteger(stock)) {
        return json(res, 400, { ok: false, error: 'সঠিক স্টক দিন' });
      }
      const creator = str(body.creator);
      const cover = str(body.cover);
      const chips = Array.isArray(body.chips)
        ? body.chips.filter((c) => typeof c === 'string')
        : [];
      const format = str(body.format);
      const description = str(body.description);
      const sampleUrl = str(body.sampleUrl);
      const sampleName = str(body.sampleName);
      const active = body.active === undefined ? 1 : body.active ? 1 : 0;
      const sort = toInt(body.sort, 0);
      const id = toInt(body.id, null);
      let row;
      if (id) {
        const existing = await get('SELECT id FROM products WHERE id = ?', [id]);
        if (!existing) {
          return json(res, 404, { ok: false, error: 'প্রোডাক্ট পাওয়া যায়নি' });
        }
        await run(
          'UPDATE products SET title = ?, creator = ?, category = ?, price = ?, old_price = ?, stock = ?, cover = ?, chips = ?, format = ?, description = ?, sample_url = ?, sample_name = ?, active = ?, sort = ? WHERE id = ?',
          [
            title,
            creator,
            category,
            price,
            oldPrice,
            stock,
            cover,
            JSON.stringify(chips),
            format,
            description,
            sampleUrl,
            sampleName,
            active,
            sort,
            id,
          ],
        );
        row = await get('SELECT * FROM products WHERE id = ?', [id]);
      } else {
        const inserted = await run(
          'INSERT INTO products (title, creator, category, price, old_price, stock, cover, chips, format, description, sample_url, sample_name, active, sort, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            title,
            creator,
            category,
            price,
            oldPrice,
            stock,
            cover,
            JSON.stringify(chips),
            format,
            description,
            sampleUrl,
            sampleName,
            active,
            sort,
            new Date().toISOString(),
          ],
        );
        row = await get('SELECT * FROM products WHERE id = ?', [
          Number(inserted.lastInsertRowid),
        ]);
      }
      return json(res, 200, { ok: true, product: mapProduct(row, true) });
    }

    if (action === 'deleteProduct') {
      const id = toInt(body.id, null);
      if (!id) {
        return json(res, 400, { ok: false, error: 'প্রোডাক্ট পাওয়া যায়নি' });
      }
      await run('DELETE FROM products WHERE id = ?', [id]);
      return json(res, 200, { ok: true });
    }

    if (action === 'saveBanner') {
      const title = str(body.title).trim();
      const cards = Array.isArray(body.cards) ? body.cards : [];
      if (!title) {
        return json(res, 400, { ok: false, error: 'ব্যানারের শিরোনাম দিন' });
      }
      if (cards.length > 3 || cards.some((c) => typeof c !== 'string')) {
        return json(res, 400, {
          ok: false,
          error: 'কার্ড সর্বোচ্চ ৩টি হতে পারে',
        });
      }
      const price = body.price === null || body.price === undefined
        ? null
        : toInt(body.price, NaN);
      const oldPrice = body.oldPrice === null || body.oldPrice === undefined
        ? null
        : toInt(body.oldPrice, NaN);
      if (
        (price !== null && (!Number.isInteger(price) || price < 0)) ||
        (oldPrice !== null && (!Number.isInteger(oldPrice) || oldPrice < 0))
      ) {
        return json(res, 400, { ok: false, error: 'সঠিক দাম দিন' });
      }
      const productId =
        body.productId === null || body.productId === undefined
          ? null
          : toInt(body.productId, null);
      const active = body.active === undefined ? 1 : body.active ? 1 : 0;
      const sort = toInt(body.sort, 0);
      const id = toInt(body.id, null);
      const values = [
        str(body.tag),
        title,
        str(body.sub),
        price,
        oldPrice,
        str(body.bgImage),
        str(body.btnText),
        str(body.btnLink),
        str(body.btn2Text),
        str(body.btn2Link),
        JSON.stringify(cards),
        productId,
        sort,
        active,
      ];
      let row;
      if (id) {
        const existing = await get('SELECT id FROM banners WHERE id = ?', [id]);
        if (!existing) {
          return json(res, 404, { ok: false, error: 'ব্যানার পাওয়া যায়নি' });
        }
        await run(
          'UPDATE banners SET tag = ?, title = ?, sub = ?, price = ?, old_price = ?, bg_image = ?, btn_text = ?, btn_link = ?, btn2_text = ?, btn2_link = ?, cards = ?, product_id = ?, sort = ?, active = ? WHERE id = ?',
          [...values, id],
        );
        row = await get('SELECT * FROM banners WHERE id = ?', [id]);
      } else {
        const inserted = await run(
          'INSERT INTO banners (tag, title, sub, price, old_price, bg_image, btn_text, btn_link, btn2_text, btn2_link, cards, product_id, sort, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [...values, new Date().toISOString()],
        );
        row = await get('SELECT * FROM banners WHERE id = ?', [
          Number(inserted.lastInsertRowid),
        ]);
      }
      return json(res, 200, { ok: true, banner: mapBanner(row, true) });
    }

    if (action === 'deleteBanner') {
      const id = toInt(body.id, null);
      if (!id) {
        return json(res, 400, { ok: false, error: 'ব্যানার পাওয়া যায়নি' });
      }
      await run('DELETE FROM banners WHERE id = ?', [id]);
      return json(res, 200, { ok: true });
    }

    if (action === 'saveSettings') {
      if (body.marquee !== undefined && !Array.isArray(body.marquee)) {
        return json(res, 400, { ok: false, error: 'মার্কি সঠিকভাবে দিন' });
      }
      if (
        body.tracking !== undefined &&
        (typeof body.tracking !== 'object' || body.tracking === null)
      ) {
        return json(res, 400, { ok: false, error: 'ট্র্যাকিং সঠিকভাবে দিন' });
      }
      const current = await get('SELECT * FROM settings WHERE id = 1');
      const marquee = Array.isArray(body.marquee)
        ? body.marquee.filter((m) => typeof m === 'string')
        : parseJson(current?.marquee, []);
      const tracking =
        body.tracking && typeof body.tracking === 'object'
          ? body.tracking
          : parseJson(current?.tracking, {});
      await run(
        'UPDATE settings SET site_name = ?, tagline = ?, hotline = ?, support_email = ?, whatsapp = ?, marquee = ?, tracking = ? WHERE id = 1',
        [
          body.siteName !== undefined
            ? str(body.siteName)
            : (current?.site_name ?? 'BONGOZE STORE'),
          body.tagline !== undefined ? str(body.tagline) : (current?.tagline ?? ''),
          body.hotline !== undefined ? str(body.hotline) : (current?.hotline ?? ''),
          body.supportEmail !== undefined
            ? str(body.supportEmail)
            : (current?.support_email ?? ''),
          body.whatsapp !== undefined
            ? str(body.whatsapp)
            : (current?.whatsapp ?? ''),
          JSON.stringify(marquee),
          JSON.stringify(tracking),
        ],
      );
      return json(res, 200, { ok: true });
    }

    if (action === 'savePayment') {
      await run(
        'UPDATE settings SET pay_bkash = ?, pay_nagad = ?, pay_rocket = ?, pay_note = ? WHERE id = 1',
        [
          str(body.bkash),
          str(body.nagad),
          str(body.rocket),
          str(body.note),
        ],
      );
      return json(res, 200, { ok: true });
    }

    if (action === 'setOrderStatus') {
      const id = toInt(body.id, null);
      const status = body.status;
      if (!id) {
        return json(res, 400, { ok: false, error: 'অর্ডার পাওয়া যায়নি' });
      }
      if (!ORDER_STATUSES.includes(status)) {
        return json(res, 400, { ok: false, error: 'সঠিক স্ট্যাটাস দিন' });
      }
      const order = await get('SELECT * FROM orders WHERE id = ?', [id]);
      if (!order) {
        return json(res, 404, { ok: false, error: 'অর্ডার পাওয়া যায়নি' });
      }
      await runTx(db, async (tx) => {
        if (status === 'বাতিল' && order.status !== 'বাতিল') {
          const items = parseJson(order.items, []);
          for (const item of items) {
            await exec(
              tx,
              'UPDATE products SET stock = CASE WHEN stock = -1 THEN -1 ELSE stock + ? END, sold = MAX(0, sold - ?) WHERE id = ?',
              [item.qty, item.qty, item.id],
            );
          }
        }
        await exec(tx, 'UPDATE orders SET status = ? WHERE id = ?', [
          status,
          id,
        ]);
      });
      return json(res, 200, { ok: true });
    }

    if (action === 'changeEmail') {
      const email = typeof body.email === 'string' ? body.email.trim() : '';
      const password = body.password;
      const admin = await get('SELECT * FROM admins WHERE id = ?', [
        session.userId,
      ]);
      if (
        !admin ||
        typeof password !== 'string' ||
        !(await verifyPassword(password, admin.pass_hash))
      ) {
        return json(res, 401, { ok: false, error: 'পাসওয়ার্ড মিলছে না' });
      }
      if (!validEmail(email)) {
        return json(res, 400, { ok: false, error: 'সঠিক ইমেইল দিন' });
      }
      const customer = await get('SELECT id FROM customers WHERE email = ?', [
        email,
      ]);
      if (customer) {
        return json(res, 400, {
          ok: false,
          error:
            'এই ইমেইল দিয়ে কাস্টমার অ্যাকাউন্ট আছে — অন্য ইমেইল ব্যবহার করুন',
        });
      }
      await run('UPDATE admins SET email = ? WHERE id = ?', [
        email,
        admin.id,
      ]);
      await run(
        "UPDATE sessions SET email = ? WHERE role = 'admin' AND user_id = ?",
        [email, admin.id],
      );
      return json(res, 200, { ok: true });
    }

    if (action === 'changePassword') {
      const currentPassword = body.currentPassword;
      const newPassword = body.newPassword;
      const admin = await get('SELECT * FROM admins WHERE id = ?', [
        session.userId,
      ]);
      if (
        !admin ||
        typeof currentPassword !== 'string' ||
        !(await verifyPassword(currentPassword, admin.pass_hash))
      ) {
        return json(res, 401, {
          ok: false,
          error: 'বর্তমান পাসওয়ার্ড মিলছে না',
        });
      }
      if (typeof newPassword !== 'string' || newPassword.length < 6) {
        return json(res, 400, {
          ok: false,
          error: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে',
        });
      }
      await run('UPDATE admins SET pass_hash = ? WHERE id = ?', [
        await hashPassword(newPassword),
        admin.id,
      ]);
      return json(res, 200, { ok: true });
    }

    return json(res, 400, { ok: false, error: 'অজানা অ্যাকশন' });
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
