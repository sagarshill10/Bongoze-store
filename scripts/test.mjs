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
  // (r) saveSettings with logo/favicon links -> ok; storefront returns them
  const savedSettings = await post(
    '/api/admin',
    {
      action: 'saveSettings',
      siteName: 'BONGOZE STORE',
      logoUrl: 'https://example.com/logo.png',
      faviconUrl: 'https://example.com/favicon.png',
    },
    adminToken,
  );
  check(
    '(r1) saveSettings with logo',
    savedSettings.json?.ok === true,
    JSON.stringify(savedSettings.json),
  );
  const sf2 = await get('/api/storefront');
  check(
    '(r2) storefront returns logo/favicon',
    sf2.json?.ok === true &&
      sf2.json.settings?.logoUrl === 'https://example.com/logo.png' &&
      sf2.json.settings?.faviconUrl === 'https://example.com/favicon.png',
    JSON.stringify(sf2.json?.settings),
  );

  // (s) saveCoupon (10% off) -> ok; duplicate code fails; validate previews discount
  const coupon = await post(
    '/api/admin',
    {
      action: 'saveCoupon',
      code: 'WELCOME10',
      type: 'percent',
      value: 10,
      minTotal: 0,
      maxUses: 0,
      expiresAt: '',
      active: 1,
    },
    adminToken,
  );
  check(
    '(s1) saveCoupon',
    coupon.json?.ok === true && coupon.json.coupon?.code === 'WELCOME10',
    JSON.stringify(coupon.json),
  );
  const dupCoupon = await post(
    '/api/admin',
    { action: 'saveCoupon', code: 'welcome10', type: 'percent', value: 5 },
    adminToken,
  );
  check(
    '(s2) duplicate coupon code fails',
    dupCoupon.json?.ok === false,
    JSON.stringify(dupCoupon.json),
  );
  const validated = await post('/api/orders', {
    action: 'validateCoupon',
    code: 'welcome10',
    items: [{ id: productId, qty: 2 }],
  });
  check(
    '(s3) validateCoupon 10% of 1980',
    validated.json?.ok === true &&
      validated.json.subtotal === 1980 &&
      validated.json.discount === 198 &&
      validated.json.total === 1782,
    JSON.stringify(validated.json),
  );
  const badCoupon = await post('/api/orders', {
    action: 'validateCoupon',
    code: 'NOPE99',
    items: [{ id: productId, qty: 1 }],
  });
  check(
    '(s4) validateCoupon bad code fails',
    badCoupon.json?.ok === false,
    JSON.stringify(badCoupon.json),
  );
  const minCoupon = await post(
    '/api/admin',
    {
      action: 'saveCoupon',
      code: 'BIGSAVE',
      type: 'flat',
      value: 500,
      minTotal: 5000,
      maxUses: 0,
      expiresAt: '',
      active: 1,
    },
    adminToken,
  );
  check('(s5) saveCoupon flat with minTotal', minCoupon.json?.ok === true);
  const minFail = await post('/api/orders', {
    action: 'validateCoupon',
    code: 'BIGSAVE',
    items: [{ id: productId, qty: 1 }],
  });
  check(
    '(s6) validateCoupon below minTotal fails',
    minFail.json?.ok === false,
    JSON.stringify(minFail.json),
  );

  // (t) place an order with the coupon (lowercase code) -> discounted total
  const custLogin2 = await post('/api/auth', {
    action: 'login',
    identifier: '01712345678',
    password: 'secret1',
  });
  const custToken3 = custLogin2.json?.token;
  const placedCoupon = await post('/api/orders', {
    action: 'place',
    items: [{ id: productId, qty: 2 }],
    method: 'bkash',
    senderNumber: '01712345678',
    trxId: 'TRX999999',
    couponCode: 'welcome10',
    token: custToken3,
  });
  check(
    '(t1) place order with coupon',
    placedCoupon.json?.ok === true &&
      placedCoupon.json.order.total === 1782 &&
      placedCoupon.json.order.discount === 198 &&
      placedCoupon.json.order.couponCode === 'WELCOME10',
    JSON.stringify(placedCoupon.json),
  );
  const data3 = await post('/api/admin', { action: 'data' }, adminToken);
  const couponRow = data3.json?.coupons?.find((c) => c.code === 'WELCOME10');
  check(
    '(t2) coupon usedCount is 1',
    couponRow?.usedCount === 1,
    JSON.stringify(couponRow),
  );
  const couponOrder = data3.json?.orders?.find(
    (o) => o.orderNo === placedCoupon.json?.order?.orderNo,
  );
  check(
    '(t3) admin order records coupon + discount',
    couponOrder?.couponCode === 'WELCOME10' && couponOrder?.discount === 198,
    JSON.stringify(couponOrder),
  );

  // (u) AI chatbot — fallback mode (no GEMINI_API_KEY set in tests)
  const chatHi = await post('/api/chat', { message: 'হ্যালো' });
  check(
    '(u1) chat greeting (fallback)',
    chatHi.json?.ok === true &&
      chatHi.json.source === 'fallback' &&
      typeof chatHi.json.reply === 'string' &&
      chatHi.json.reply.includes('নমস্কার'),
    JSON.stringify(chatHi.json),
  );
  const chatPrice = await post('/api/chat', { message: 'Test Ebook এর দাম কত?' });
  check(
    '(u2) chat answers product price from live data',
    chatPrice.json?.ok === true && chatPrice.json.reply?.includes('990'),
    JSON.stringify(chatPrice.json),
  );
  const chatNoProduct = await post('/api/chat', { message: 'হিমু সমগ্র এর দাম কত?' });
  check(
    '(u2b) chat says plainly when product is not in store',
    chatNoProduct.json?.ok === true && chatNoProduct.json.reply?.includes('স্টোরে নেই'),
    JSON.stringify(chatNoProduct.json),
  );
  const chatOff = await post('/api/chat', { message: 'আজকের আবহাওয়া কেমন?' });
  check(
    '(u3) chat refuses off-topic question',
    chatOff.json?.ok === true &&
      chatOff.json.reply?.includes('শুধু') &&
      chatOff.json.reply?.includes('BONGOZE STORE'),
    JSON.stringify(chatOff.json),
  );
  const chatCoupon = await post('/api/chat', { message: 'কুপন আছে?' });
  check(
    '(u4) chat lists active coupon',
    chatCoupon.json?.ok === true && chatCoupon.json.reply?.includes('WELCOME10'),
    JSON.stringify(chatCoupon.json),
  );
  const chatPay = await post('/api/chat', { message: 'কিভাবে পেমেন্ট করবো?' });
  check(
    '(u5) chat explains manual payment',
    chatPay.json?.ok === true && chatPay.json.reply?.includes('বিকাশ'),
    JSON.stringify(chatPay.json),
  );
  const chatEmpty = await post('/api/chat', { message: '' });
  check('(u6) chat empty message fails', chatEmpty.json?.ok === false);
  const chatLong = await post('/api/chat', { message: 'x'.repeat(1001) });
  check('(u7) chat over-long message fails', chatLong.json?.ok === false);

  // (v) reviews — real customer reviews, starts empty
  const revList0 = await post('/api/reviews', { action: 'list', productId });
  check(
    '(v1) reviews start empty',
    revList0.json?.ok === true && revList0.json.count === 0 && revList0.json.avgRating === 0,
    JSON.stringify(revList0.json),
  );
  const revAnon = await post('/api/reviews', {
    action: 'submit', productId, rating: 5, comment: 'anon',
  });
  check('(v2) review without login fails', revAnon.json?.ok === false);
  const rev1 = await post(
    '/api/reviews',
    { action: 'submit', productId, rating: 5, comment: 'খুব ভালো প্রোডাক্ট' },
    custToken3,
  );
  check(
    '(v3) logged-in customer submits review',
    rev1.json?.ok === true && rev1.json.avgRating === 5,
    JSON.stringify(rev1.json),
  );
  const prodRev = await get(`/api/product?id=${productId}`);
  check(
    '(v4) product shows rating 5 + 1 review',
    prodRev.json?.ok === true &&
      prodRev.json.product?.rating === 5 &&
      prodRev.json.reviewCount === 1 &&
      prodRev.json.reviews?.[0]?.comment === 'খুব ভালো প্রোডাক্ট',
    JSON.stringify(prodRev.json?.reviews),
  );
  const rev2 = await post(
    '/api/reviews',
    { action: 'submit', productId, rating: 4, comment: 'ভালো, আপডেট করলাম' },
    custToken3,
  );
  const revList1 = await post('/api/reviews', { action: 'list', productId });
  check(
    '(v5) re-submit updates same review, avg 4',
    rev2.json?.ok === true &&
      rev2.json.avgRating === 4 &&
      revList1.json?.count === 1,
    JSON.stringify(revList1.json),
  );
  const revBad = await post(
    '/api/reviews',
    { action: 'submit', productId, rating: 6, comment: 'bad' },
    custToken3,
  );
  check('(v6) rating 6 fails', revBad.json?.ok === false);
  const adminReviews = await post('/api/admin', { action: 'reviews' }, adminToken);
  const reviewId = adminReviews.json?.reviews?.[0]?.id;
  check(
    '(v7a) admin reviews list has 1 review',
    adminReviews.json?.ok === true && adminReviews.json.reviews?.length === 1,
    JSON.stringify(adminReviews.json),
  );
  const revDel = await post(
    '/api/admin',
    { action: 'deleteReview', id: reviewId },
    adminToken,
  );
  const revList2 = await post('/api/reviews', { action: 'list', productId });
  const prodRev2 = await get(`/api/product?id=${productId}`);
  check(
    '(v7b) admin deletes review, rating back to 0',
    revDel.json?.ok === true &&
      revList2.json?.count === 0 &&
      prodRev2.json?.product?.rating === 0,
    JSON.stringify(revList2.json),
  );

  // (w) digital delivery link — only after admin marks the order delivered
  const savedDelivery = await post(
    '/api/admin',
    {
      action: 'saveProduct',
      id: productId,
      title: 'Test Ebook',
      creator: 'Tester',
      category: 'ebook',
      price: 990,
      oldPrice: 1800,
      stock: 8,
      cover: 'https://example.com/cover.jpg',
      chips: ['PDF'],
      format: 'PDF',
      description: 'A test ebook',
      sampleUrl: '',
      sampleName: '',
      deliveryUrl: 'https://example.com/download/test-ebook.zip',
      deliveryNote: 'ডাউনলোড করে পড়ুন',
      active: 1,
    },
    adminToken,
  );
  check(
    '(w1) saveProduct with delivery link',
    savedDelivery.json?.ok === true &&
      savedDelivery.json.product?.deliveryUrl === 'https://example.com/download/test-ebook.zip',
    JSON.stringify(savedDelivery.json),
  );
  const placedDelivery = await post('/api/orders', {
    action: 'place',
    items: [{ id: productId, qty: 1 }],
    method: 'bkash',
    senderNumber: '01712345678',
    trxId: 'TRXDELIVERY1',
    token: custToken3,
  });
  const orderNo2 = placedDelivery.json?.order?.orderNo;
  const trackedPending = await post('/api/orders', {
    action: 'track',
    orderNo: orderNo2,
    phone: '01712345678',
  });
  check(
    '(w2) pending order hides delivery link',
    trackedPending.json?.ok === true &&
      trackedPending.json.order?.items?.[0]?.deliveryUrl === undefined,
    JSON.stringify(trackedPending.json),
  );
  const data4 = await post('/api/admin', { action: 'data' }, adminToken);
  const orderRow2 = data4.json?.orders?.find((o) => o.orderNo === orderNo2);
  const delivered = await post(
    '/api/admin',
    { action: 'setOrderStatus', id: orderRow2?.id, status: 'ডেলিভারি সম্পন্ন' },
    adminToken,
  );
  check('(w3) admin marks order delivered', delivered.json?.ok === true);
  const trackedDone = await post('/api/orders', {
    action: 'track',
    orderNo: orderNo2,
    phone: '01712345678',
  });
  check(
    '(w4) delivered order shows delivery link in track',
    trackedDone.json?.ok === true &&
      trackedDone.json.order?.items?.[0]?.deliveryUrl === 'https://example.com/download/test-ebook.zip' &&
      trackedDone.json.order?.items?.[0]?.deliveryNote === 'ডাউনলোড করে পড়ুন',
    JSON.stringify(trackedDone.json),
  );
  const mine2 = await post('/api/orders', { action: 'mine', token: custToken3 });
  const mineOrder = mine2.json?.orders?.find((o) => o.orderNo === orderNo2);
  check(
    '(w5) delivered order shows delivery link in mine',
    mineOrder?.items?.[0]?.deliveryUrl === 'https://example.com/download/test-ebook.zip',
    JSON.stringify(mineOrder),
  );
  const sf3 = await get('/api/storefront');
  check(
    '(w6) storefront never exposes delivery link',
    sf3.json?.ok === true &&
      sf3.json.products?.find((p) => p.id === productId)?.deliveryUrl === undefined,
    JSON.stringify(sf3.json?.products?.[0]),
  );

  // (x) FAQ — admin-editable, defaults when empty
  const faqSave = await post(
    '/api/admin',
    {
      action: 'saveSettings',
      faq: [{ q: 'টেস্ট প্রশ্ন?', a: 'টেস্ট উত্তর।' }],
    },
    adminToken,
  );
  const sfFaq = await get('/api/storefront');
  check(
    '(x1) admin FAQ saved and served',
    faqSave.json?.ok === true &&
      sfFaq.json?.settings?.faq?.[0]?.q === 'টেস্ট প্রশ্ন?' &&
      sfFaq.json?.settings?.faq?.[0]?.a === 'টেস্ট উত্তর।',
    JSON.stringify(sfFaq.json?.settings?.faq),
  );
  await post('/api/admin', { action: 'saveSettings', faq: [] }, adminToken);
  const sfFaq2 = await get('/api/storefront');
  check(
    '(x2) empty FAQ falls back to defaults',
    sfFaq2.json?.settings?.faq?.length === 5 &&
      sfFaq2.json?.settings?.faq?.[0]?.q === 'পেমেন্টের পর প্রোডাক্ট কীভাবে পাব?',
    JSON.stringify(sfFaq2.json?.settings?.faq),
  );

  // (y) track returns receipt fields
  const trackedCoupon = await post('/api/orders', {
    action: 'track',
    orderNo: placedCoupon.json?.order?.orderNo,
    phone: '01712345678',
  });
  check(
    '(y) track returns method, trxId, customerName',
    trackedCoupon.json?.ok === true &&
      trackedCoupon.json.order?.method === 'bkash' &&
      trackedCoupon.json.order?.trxId === 'TRX999999' &&
      trackedCoupon.json.order?.customerName === 'Test User',
    JSON.stringify(trackedCoupon.json),
  );

  // (u8) chat rate limit — last, because it burns the per-IP quota.
  // 7 chat requests already used above; 25 more here guarantees > 20/min.
  let rateLimitedCount = 0;
  for (let i = 0; i < 25; i++) {
    const r = await post('/api/chat', { message: 'হাই' });
    if (r.status === 429) rateLimitedCount += 1;
  }
  check(
    '(u8) chat rate limit kicks in after 20/min',
    rateLimitedCount >= 1,
    `429s seen: ${rateLimitedCount}`,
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
