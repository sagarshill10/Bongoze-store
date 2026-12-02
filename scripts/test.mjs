import { spawn } from 'node:child_process';
import { existsSync, unlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const dbPath = path.join(
  os.tmpdir(),
  `bongoze-test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`,
);
const port = 18000 + Math.floor(Math.random() * 10000);
const base = `http://127.0.0.1:${port}`;

const failures = [];
let count = 0;
function check(label, cond, extra = '') {
  count += 1;
  if (cond) {
    console.log(`PASS ${label}`);
  } else {
    failures.push(label);
    console.log(`FAIL ${label}${extra ? ` — ${extra}` : ''}`);
  }
}

async function get(pathname) {
  const r = await fetch(base + pathname);
  let j = null;
  try {
    j = await r.json();
  } catch {
    // keep null
  }
  return { status: r.status, json: j };
}

async function post(pathname, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(base + pathname, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  let j = null;
  try {
    j = await r.json();
  } catch {
    // keep null
  }
  return { status: r.status, json: j };
}

let child = null;
try {
  child = spawn(process.execPath, ['scripts/dev.mjs'], {
    cwd: root,
    env: {
      ...process.env,
      DATABASE_URL: `file:${dbPath}`,
      PORT: String(port),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  child.stdout.on('data', (d) => {
    serverLog += d.toString();
  });
  child.stderr.on('data', (d) => {
    serverLog += d.toString();
  });

  // Wait until the server responds.
  let ready = false;
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(base + '/api/storefront');
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {
      // not up yet
    }
    await sleep(200);
  }
  check('server starts', ready, serverLog.slice(-500));
  if (!ready) throw new Error('dev server did not start');

  // (a) GET /api/storefront returns ok with empty products/banners
  const sf0 = await get('/api/storefront');
  check(
    '(a) storefront empty',
    sf0.json?.ok === true &&
      Array.isArray(sf0.json.products) &&
      sf0.json.products.length === 0 &&
      Array.isArray(sf0.json.banners) &&
      sf0.json.banners.length === 0 &&
      sf0.json.settings?.siteName === 'BONGOZE STORE',
    JSON.stringify(sf0.json),
  );

  // (b) POST /api/admin status -> hasAdmin false
  const st0 = await post('/api/admin', { action: 'status' });
  check(
    '(b) status hasAdmin false',
    st0.json?.ok === true && st0.json.hasAdmin === false,
    JSON.stringify(st0.json),
  );

  // (c) setup with a test admin email/password -> ok + token
  const setup = await post('/api/admin', {
    action: 'setup',
    email: 'admin@test.com',
    password: 'admin123',
  });
  const adminToken = setup.json?.token;
  check(
    '(c) admin setup',
    setup.json?.ok === true &&
      typeof adminToken === 'string' &&
      adminToken.length > 0,
    JSON.stringify(setup.json),
  );

  // (d) status -> hasAdmin true
  const st1 = await post('/api/admin', { action: 'status' });
  check(
    '(d) status hasAdmin true',
    st1.json?.ok === true && st1.json.hasAdmin === true,
    JSON.stringify(st1.json),
  );

  // (e) admin login with wrong password fails
  const badLogin = await post('/api/admin', {
    action: 'login',
    email: 'admin@test.com',
    password: 'wrongpass',
  });
  check(
    '(e) admin login wrong password fails',
    badLogin.json?.ok === false,
    JSON.stringify(badLogin.json),
  );

  // (f) signup a customer (valid BD phone + email) -> ok; duplicate fails; bad phone fails
  const signup = await post('/api/auth', {
    action: 'signup',
    name: 'Test User',
    phone: '01712345678',
    email: 'customer@test.com',
    password: 'secret1',
  });
  const custToken = signup.json?.token;
  check(
    '(f1) customer signup',
    signup.json?.ok === true && typeof custToken === 'string',
    JSON.stringify(signup.json),
  );
  const dup = await post('/api/auth', {
    action: 'signup',
    name: 'Test User',
    phone: '01712345678',
    email: 'customer@test.com',
    password: 'secret1',
  });
  check(
    '(f2) duplicate signup fails',
    dup.json?.ok === false,
    JSON.stringify(dup.json),
  );
  const badPhone = await post('/api/auth', {
    action: 'signup',
    name: 'Bad Phone',
    phone: '01234',
    email: 'bad@test.com',
    password: 'secret1',
  });
  check(
    '(f3) bad phone signup fails',
    badPhone.json?.ok === false,
    JSON.stringify(badPhone.json),
  );

  // (g) customer login via phone -> ok
  const custLogin = await post('/api/auth', {
    action: 'login',
    identifier: '01712345678',
    password: 'secret1',
  });
  const custToken2 = custLogin.json?.token;
  check(
    '(g) customer login via phone',
    custLogin.json?.ok === true &&
      custLogin.json.role === 'customer' &&
      typeof custToken2 === 'string',
    JSON.stringify(custLogin.json),
  );

  // (h) admin data with admin token -> ok
  const data = await post('/api/admin', { action: 'data' }, adminToken);
  check(
    '(h) admin data',
    data.json?.ok === true && data.json.stats !== undefined,
    JSON.stringify(data.json)?.slice(0, 300),
  );

  // (i) saveProduct (a test product) -> ok
  const saved = await post(
    '/api/admin',
    {
      action: 'saveProduct',
      title: 'Test Ebook',
      creator: 'Tester',
      category: 'ebook',
      price: 990,
      oldPrice: 1800,
      stock: 10,
      cover: 'https://example.com/cover.jpg',
      chips: ['PDF'],
      format: 'PDF',
      description: 'A test ebook',
      sampleUrl: '',
      sampleName: '',
      active: 1,
    },
    adminToken,
  );
  const productId = saved.json?.product?.id;
  check(
    '(i) saveProduct',
    saved.json?.ok === true && Number.isInteger(productId),
    JSON.stringify(saved.json),
  );

  // (j) GET /api/storefront now lists that product
  const sf1 = await get('/api/storefront');
  check(
    '(j) storefront lists product',
    sf1.json?.ok === true &&
      sf1.json.products.length === 1 &&
      sf1.json.products[0].title === 'Test Ebook',
    JSON.stringify(sf1.json),
  );

  // (k) GET /api/product?id= -> ok
  const prod = await get(`/api/product?id=${productId}`);
  check(
    '(k) product detail',
    prod.json?.ok === true && prod.json.product?.id === productId,
    JSON.stringify(prod.json),
  );

  // (l) place an order (logged-in customer, bkash, valid sender number, trxId)
  const placed = await post('/api/orders', {
    action: 'place',
    items: [{ id: productId, qty: 2 }],
    method: 'bkash',
    senderNumber: '01712345678',
    trxId: 'TRX123456',
    token: custToken2,
  });
  const orderNo = placed.json?.order?.orderNo;
  check(
    '(l) place order',
    placed.json?.ok === true &&
      typeof orderNo === 'string' &&
      orderNo.startsWith('BZ') &&
      placed.json.order.total === 1980 &&
      placed.json.order.status === 'পেন্ডিং',
    JSON.stringify(placed.json),
  );

  // (m) product stock/sold updated
  const prod2 = await get(`/api/product?id=${productId}`);
  check(
    '(m) stock/sold updated',
    prod2.json?.ok === true &&
      prod2.json.product.stock === 8 &&
      prod2.json.product.sold === 2,
    JSON.stringify(prod2.json?.product),
  );

  // (n) mine returns the order
  const mine = await post(
    '/api/orders',
    { action: 'mine', token: custToken2 },
  );
  check(
    '(n) mine returns order',
    mine.json?.ok === true &&
      Array.isArray(mine.json.orders) &&
      mine.json.orders.length === 1 &&
      mine.json.orders[0].orderNo === orderNo,
    JSON.stringify(mine.json),
  );

  // (o) track with orderNo+phone returns it; wrong phone fails
  const tracked = await post('/api/orders', {
    action: 'track',
    orderNo,
    phone: '01712345678',
  });
  check(
    '(o1) track with correct phone',
    tracked.json?.ok === true && tracked.json.order?.orderNo === orderNo,
    JSON.stringify(tracked.json),
  );
  const trackedBad = await post('/api/orders', {
    action: 'track',
    orderNo,
    phone: '01800000000',
  });
  check(
    '(o2) track with wrong phone fails',
    trackedBad.json?.ok === false,
    JSON.stringify(trackedBad.json),
  );

  // (p) setOrderStatus to 'বাতিল' restores stock
  const data2 = await post('/api/admin', { action: 'data' }, adminToken);
  const orderRow = data2.json?.orders?.find((o) => o.orderNo === orderNo);
  check('(p0) admin data has order id', Number.isInteger(orderRow?.id));
  const cancelled = await post(
    '/api/admin',
    { action: 'setOrderStatus', id: orderRow?.id, status: 'বাতিল' },
    adminToken,
  );
  check(
    '(p1) setOrderStatus to বাতিল',
    cancelled.json?.ok === true,
    JSON.stringify(cancelled.json),
  );
  const prod3 = await get(`/api/product?id=${productId}`);
  check(
    '(p2) stock restored after cancel',
    prod3.json?.ok === true &&
      prod3.json.product.stock === 10 &&
      prod3.json.product.sold === 0,
    JSON.stringify(prod3.json?.product),
  );

  // (q) logout works
  const logout = await post('/api/auth', {
    action: 'logout',
    token: custToken2,
  });
  check('(q1) logout', logout.json?.ok === true, JSON.stringify(logout.json));
  const sess = await post('/api/auth', {
    action: 'session',
    token: custToken2,
  });
  check(
    '(q2) session null after logout',
    sess.json?.ok === true && sess.json.session === null,
    JSON.stringify(sess.json),
  );
} catch (e) {
  failures.push(`exception: ${e.message}`);
  console.log(`FAIL exception — ${e.message}`);
} finally {
  if (child) {
    child.kill('SIGTERM');
    await Promise.race([
      new Promise((r) => child.on('exit', r)),
      sleep(3000),
    ]);
    if (child.exitCode === null) child.kill('SIGKILL');
  }
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const f = dbPath + suffix;
    if (existsSync(f)) {
      try {
        unlinkSync(f);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

if (failures.length > 0) {
  console.log(`\n${failures.length} of ${count} checks failed`);
  process.exit(1);
}
console.log(`\nAll ${count} checks passed`);
process.exit(0);
