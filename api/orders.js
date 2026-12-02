import { getDb, ensureSchema, get, all } from '../lib/db.js';
import {
  json,
  readBody,
  validBdPhone,
  validEmail,
  resolveSession,
  getBearer,
  parseJson,
} from '../lib/util.js';

const METHODS = ['bkash', 'nagad', 'rocket'];

// Runs fn(executor) inside a write transaction when the client supports it,
// otherwise runs the statements sequentially on the plain client.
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

    if (action === 'place') {
      const itemsIn = Array.isArray(body.items) ? body.items : [];
      if (!itemsIn.length) {
        return json(res, 400, { ok: false, error: 'কোনো প্রোডাক্ট নেই' });
      }
      const method = body.method;
      if (!METHODS.includes(method)) {
        return json(res, 400, { ok: false, error: 'সঠিক পেমেন্ট মাধ্যম দিন' });
      }
      const senderNumber = validBdPhone(body.senderNumber);
      if (!senderNumber) {
        return json(res, 400, { ok: false, error: 'সঠিক সেন্ডার নম্বর দিন' });
      }
      const trxId =
        typeof body.trxId === 'string' ? body.trxId.trim() : '';
      if (!trxId) {
        return json(res, 400, { ok: false, error: 'ট্রানজাকশন আইডি দিন' });
      }

      // Logged-in customer (if any) supplies name/phone/email by default.
      let customer = null;
      const token = body.token || getBearer(req);
      if (token) {
        const session = await resolveSession(db, req, token);
        if (session && session.role === 'customer') {
          customer = await get('SELECT * FROM customers WHERE id = ?', [
            session.userId,
          ]);
        }
      }
      const name = (
        customer?.name || (typeof body.name === 'string' ? body.name : '')
      ).trim();
      const phone = validBdPhone(customer?.phone || body.phone);
      const email = (
        customer?.email || (typeof body.email === 'string' ? body.email : '')
      ).trim();
      if (!name) return json(res, 400, { ok: false, error: 'নাম দিন' });
      if (!phone) {
        return json(res, 400, { ok: false, error: 'সঠিক মোবাইল নম্বর দিন' });
      }
      if (email && !validEmail(email)) {
        return json(res, 400, { ok: false, error: 'সঠিক ইমেইল দিন' });
      }

      // Merge duplicate product ids, validate quantities.
      const merged = new Map();
      for (const item of itemsIn) {
        if (!item || !Number.isInteger(item.id)) {
          return json(res, 400, { ok: false, error: 'সঠিক প্রোডাক্ট দিন' });
        }
        if (!Number.isInteger(item.qty) || item.qty < 1) {
          return json(res, 400, { ok: false, error: 'সঠিক পরিমাণ দিন' });
        }
        merged.set(item.id, (merged.get(item.id) || 0) + item.qty);
      }

      // Re-read every product from the DB; compute the total from stored prices.
      const orderItems = [];
      let total = 0;
      for (const [id, qty] of merged) {
        const product = await get('SELECT * FROM products WHERE id = ?', [id]);
        if (!product) {
          return json(res, 400, { ok: false, error: 'প্রোডাক্ট পাওয়া যায়নি' });
        }
        if (product.active !== 1) {
          return json(res, 400, {
            ok: false,
            error: 'প্রোডাক্টটি এখন উপলব্ধ নয়',
          });
        }
        if (product.stock !== -1 && product.stock < qty) {
          return json(res, 400, { ok: false, error: 'পর্যাপ্ত স্টক নেই' });
        }
        orderItems.push({
          id: product.id,
          title: product.title,
          price: product.price,
          qty,
        });
        total += product.price * qty;
      }

      const order = await runTx(db, async (tx) => {
        const inserted = await exec(
          tx,
          'INSERT INTO orders (order_no, customer_id, customer_name, phone, email, items, total, method, sender_number, trx_id, status, created_at) VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            customer ? customer.id : null,
            name,
            phone,
            email,
            JSON.stringify(orderItems),
            total,
            method,
            senderNumber,
            trxId,
            'পেন্ডিং',
            new Date().toISOString(),
          ],
        );
        const id = Number(inserted.lastInsertRowid);
        const orderNo = 'BZ' + (1000 + id);
        await exec(tx, 'UPDATE orders SET order_no = ? WHERE id = ?', [
          orderNo,
          id,
        ]);
        for (const item of orderItems) {
          await exec(
            tx,
            'UPDATE products SET stock = CASE WHEN stock = -1 THEN -1 ELSE stock - ? END, sold = sold + ? WHERE id = ?',
            [item.qty, item.qty, item.id],
          );
        }
        return { orderNo, total, status: 'পেন্ডিং' };
      });

      return json(res, 200, { ok: true, order });
    }

    if (action === 'mine') {
      const token = body.token || getBearer(req);
      const session = token ? await resolveSession(db, req, token) : null;
      if (!session || session.role !== 'customer') {
        return json(res, 401, { ok: false, error: 'লগইন প্রয়োজন' });
      }
      const rows = await all(
        'SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC',
        [session.userId],
      );
      return json(res, 200, {
        ok: true,
        orders: rows.map((o) => ({
          orderNo: o.order_no,
          total: o.total,
          method: o.method,
          trxId: o.trx_id,
          status: o.status,
          items: parseJson(o.items, []),
          createdAt: o.created_at,
        })),
      });
    }

    if (action === 'track') {
      const orderNo =
        typeof body.orderNo === 'string' ? body.orderNo.trim() : '';
      const phone = validBdPhone(body.phone);
      if (!orderNo || !phone) {
        return json(res, 404, { ok: false, error: 'অর্ডার পাওয়া যায়নি' });
      }
      const order = await get('SELECT * FROM orders WHERE order_no = ?', [
        orderNo,
      ]);
      if (!order || order.phone !== phone) {
        return json(res, 404, { ok: false, error: 'অর্ডার পাওয়া যায়নি' });
      }
      return json(res, 200, {
        ok: true,
        order: {
          orderNo: order.order_no,
          total: order.total,
          status: order.status,
          items: parseJson(order.items, []),
          createdAt: order.created_at,
        },
      });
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
