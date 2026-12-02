import { getDb, ensureSchema, get, run } from '../lib/db.js';
import {
  json,
  readBody,
  validBdPhone,
  validEmail,
  hashPassword,
  verifyPassword,
  createSession,
  resolveSession,
  getBearer,
} from '../lib/util.js';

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

    if (action === 'signup') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const phone = validBdPhone(body.phone);
      const email = typeof body.email === 'string' ? body.email.trim() : '';
      const password = body.password;
      if (!name) return json(res, 400, { ok: false, error: 'নাম দিন' });
      if (!phone) {
        return json(res, 400, { ok: false, error: 'সঠিক মোবাইল নম্বর দিন' });
      }
      if (!validEmail(email)) {
        return json(res, 400, { ok: false, error: 'সঠিক ইমেইল দিন' });
      }
      if (typeof password !== 'string' || password.length < 6) {
        return json(res, 400, {
          ok: false,
          error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে',
        });
      }
      const admin = await get('SELECT id FROM admins WHERE email = ?', [email]);
      if (admin) {
        return json(res, 400, {
          ok: false,
          error: 'এই ইমেইলটি অ্যাডমিনের — অন্য ইমেইল ব্যবহার করুন',
        });
      }
      const dupPhone = await get('SELECT id FROM customers WHERE phone = ?', [
        phone,
      ]);
      if (dupPhone) {
        return json(res, 400, {
          ok: false,
          error: 'এই নম্বর দিয়ে ইতিমধ্যে অ্যাকাউন্ট আছে',
        });
      }
      const dupEmail = await get('SELECT id FROM customers WHERE email = ?', [
        email,
      ]);
      if (dupEmail) {
        return json(res, 400, {
          ok: false,
          error: 'এই ইমেইল দিয়ে ইতিমধ্যে অ্যাকাউন্ট আছে',
        });
      }
      const passHash = await hashPassword(password);
      const inserted = await run(
        'INSERT INTO customers (name, phone, email, pass_hash, created_at) VALUES (?, ?, ?, ?, ?)',
        [name, phone, email, passHash, new Date().toISOString()],
      );
      const id = Number(inserted.lastInsertRowid);
      const token = await createSession(db, 'customer', id, email);
      return json(res, 200, {
        ok: true,
        token,
        role: 'customer',
        user: { id, name, phone, email },
      });
    }

    if (action === 'login') {
      const identifier =
        typeof body.identifier === 'string' ? body.identifier.trim() : '';
      const password = body.password;
      if (!identifier) {
        return json(res, 404, { ok: false, error: 'অ্যাকাউন্ট পাওয়া যায়নি' });
      }
      if (identifier.includes('@')) {
        const admin = await get('SELECT * FROM admins WHERE email = ?', [
          identifier,
        ]);
        if (admin) {
          if (
            typeof password !== 'string' ||
            !(await verifyPassword(password, admin.pass_hash))
          ) {
            return json(res, 401, { ok: false, error: 'পাসওয়ার্ড মিলছে না' });
          }
          const token = await createSession(db, 'admin', admin.id, admin.email);
          return json(res, 200, {
            ok: true,
            token,
            role: 'admin',
            user: { id: admin.id, email: admin.email },
          });
        }
        const customer = await get('SELECT * FROM customers WHERE email = ?', [
          identifier,
        ]);
        if (!customer) {
          return json(res, 404, { ok: false, error: 'অ্যাকাউন্ট পাওয়া যায়নি' });
        }
        if (
          typeof password !== 'string' ||
          !(await verifyPassword(password, customer.pass_hash))
        ) {
          return json(res, 401, { ok: false, error: 'পাসওয়ার্ড মিলছে না' });
        }
        const token = await createSession(
          db,
          'customer',
          customer.id,
          customer.email,
        );
        return json(res, 200, {
          ok: true,
          token,
          role: 'customer',
          user: {
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email,
          },
        });
      }
      const phone = validBdPhone(identifier);
      const customer = phone
        ? await get('SELECT * FROM customers WHERE phone = ?', [phone])
        : null;
      if (!customer) {
        return json(res, 404, { ok: false, error: 'অ্যাকাউন্ট পাওয়া যায়নি' });
      }
      if (
        typeof password !== 'string' ||
        !(await verifyPassword(password, customer.pass_hash))
      ) {
        return json(res, 401, { ok: false, error: 'পাসওয়ার্ড মিলছে না' });
      }
      const token = await createSession(
        db,
        'customer',
        customer.id,
        customer.email,
      );
      return json(res, 200, {
        ok: true,
        token,
        role: 'customer',
        user: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
        },
      });
    }

    if (action === 'session') {
      const token = body.token || getBearer(req);
      if (!token) return json(res, 200, { ok: true, session: null });
      const session = await resolveSession(db, req, token);
      if (!session) return json(res, 200, { ok: true, session: null });
      let user = null;
      if (session.role === 'admin') {
        const admin = await get('SELECT id, email FROM admins WHERE id = ?', [
          session.userId,
        ]);
        if (admin) user = { id: admin.id, email: admin.email };
      } else {
        const customer = await get(
          'SELECT id, name, phone, email FROM customers WHERE id = ?',
          [session.userId],
        );
        if (customer) {
          user = {
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            email: customer.email,
          };
        }
      }
      if (!user) return json(res, 200, { ok: true, session: null });
      return json(res, 200, {
        ok: true,
        session: { role: session.role, user },
      });
    }

    if (action === 'logout') {
      const token = body.token || getBearer(req);
      if (token) {
        await run('DELETE FROM sessions WHERE token = ?', [token]);
      }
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
