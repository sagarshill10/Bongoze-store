/* BONGOZE STORE — vanilla SPA frontend.
   All data comes from /api/* only (see API_CONTRACT.md).
   localStorage holds ONLY: bz_token, bz_role, bz_cart, bz_wish. */
'use strict';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
function bn(v) { return String(v).replace(/[0-9]/g, d => BN_DIGITS[+d]); }
function taka(n) { return '৳' + bn(Number(n || 0).toLocaleString('en-US')); }
function discPct(p) { return p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0; }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function normPhone(v) {
  let p = String(v || '').replace(/[\s\-]/g, '');
  if (p.startsWith('+880')) p = '0' + p.slice(4);
  else if (p.startsWith('880')) p = '0' + p.slice(3);
  return p;
}
const PHONE_RE = /^01[3-9]\d{8}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CATS = [
  { id: 'ebook', bn: 'ইবুক', desc: 'পড়ুন যেকোনো সময়, যেকোনো ডিভাইসে' },
  { id: 'course', bn: 'অনলাইন কোর্স', desc: 'ভিডিও লেসন + লাইফটাইম অ্যাক্সেস' },
  { id: 'template', bn: 'টেমপ্লেট', desc: 'রেডি ডিজাইন, এক ক্লিকে ব্যবহার' },
  { id: 'preset', bn: 'প্রিসেট ও LUTs', desc: 'ছবি-ভিডিওতে প্রো লুক' },
  { id: 'software', bn: 'সফটওয়্যার ও টুলস', desc: 'লাইসেন্স কি + গাইডসহ' },
  { id: 'bundle', bn: 'বান্ডল প্যাক', desc: 'একসঙ্গে কিনলেই বড় ছাড়' },
];
const CAT_BN = Object.fromEntries(CATS.map(c => [c.id, c.bn]));
/* Default FAQ (same as server-side DEFAULT_FAQ) — used only if the
   storefront API has not loaded settings yet. */
const DEFAULT_FAQ = [
  { q: 'পেমেন্টের পর প্রোডাক্ট কীভাবে পাব?', a: 'অর্ডার করার সময় যে মাধ্যমে পেমেন্ট করেছেন, সেই নম্বরে টাকা পাঠিয়ে TrxID দিলে অর্ডারটি জমা হয়। অ্যাডমিন পেমেন্ট যাচাই করে অর্ডারটি "ডেলিভারি সম্পন্ন" করলেই আপনার অ্যাকাউন্টের "আমার অর্ডার" পেজে ডাউনলোড লিংক পেয়ে যাবেন — ইবুক ও টেমপ্লেটে ডাউনলোড লিংক, কোর্সে অ্যাকাউন্ট অ্যাক্সেস, আর সফটওয়্যারে লাইসেন্স কি। কোনো ডেলিভারি চার্জ নেই।' },
  { q: 'কোন কোন মাধ্যমে পেমেন্ট করা যাবে?', a: 'বিকাশ, নগদ ও রকেট — তিনটি মোবাইল ব্যাংকিং মাধ্যমেই সেন্ড মানি করে পেমেন্ট করা যাবে।' },
  { q: 'কোর্স কিনলে কতদিন অ্যাক্সেস থাকবে?', a: 'সব কোর্সেই লাইফটাইম অ্যাক্সেস — একবার কিনলেই যেকোনো সময়, যেকোনো ডিভাইস থেকে দেখতে পারবেন। কোর্সে নতুন লেসন যোগ হলে তাও ফ্রি পেয়ে যাবেন।' },
  { q: 'সফটওয়্যারের লাইসেন্স কি কীভাবে পাব?', a: 'পেমেন্ট যাচাই হলে লাইসেন্স কি আপনার অ্যাকাউন্টের অর্ডার পেজে ডেলিভারি লিংক হিসেবে দেওয়া হবে, সঙ্গে থাকবে ধাপে ধাপে অ্যাক্টিভেশন গাইড। কোনো সমস্যা হলে আমাদের সাপোর্ট টিম সাহায্য করবে।' },
  { q: 'প্রোডাক্টে সমস্যা হলে রিফান্ড পাব?', a: 'হ্যাঁ। ডাউনলোড লিংক কাজ না করলে, ফাইল নষ্ট থাকলে বা বর্ণনার সঙ্গে প্রোডাক্ট না মিললে ৭ দিনের মধ্যে জানালেই সম্পূর্ণ টাকা ফেরত দেওয়া হবে — একই পেমেন্ট মাধ্যমে।' },
];
const CAT_ICON = {
  ebook: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  course: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/>',
  template: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
  preset: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  software: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3"/>',
  bundle: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7l8.7 5 8.7-5M12 22V12"/>',
};
function icon(name, cls) {
  return '<svg class="' + (cls || 'ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + (CAT_ICON[name] || CAT_ICON.bundle) + '</svg>';
}
const HEART = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l8.8-8.8 1-1a5.5 5.5 0 0 0-1-7.8z"/></svg>';
const STAR = '<svg class="ic" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>';
function starsRow(rating) {
  let out = '';
  for (let i = 1; i <= 5; i++) {
    out += '<span style="color:' + (i <= Math.round(rating || 0) ? 'var(--star)' : '#D8C9BB') + '">' + STAR + '</span>';
  }
  return '<span class="stars" style="display:inline-flex;gap:1px;vertical-align:middle">' + out + '</span>';
}

/* ---------- state ---------- */
let settings = { siteName: 'BONGOZE STORE', tagline: '', hotline: '', supportEmail: '', whatsapp: '', logoUrl: '', faviconUrl: '', pay: { bkash: '', nagad: '', rocket: '', note: '' }, marquee: [], tracking: { gaId: '', fbPixelId: '' } };
let banners = [];
let products = [];
let user = null; // {id,name?,phone?,email, role}
let activeCat = 'all';
let query = '';
let sortBy = 'popular';
let viewMode = 'grid';
let heroIdx = 0;
let heroTimer = null;
let drawerMethod = 'bkash';
let checkoutMethod = 'bkash';
let appliedCoupon = null; // {code, discount, total} — set only by server validation
let adminData = null;
let adminSec = 'dashboard';
let trackingInjected = { ga: false, fb: false };
const LOGO_SVG = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l1.2 13.2a1 1 0 0 1-1 1.1H5.8a1 1 0 0 1-1-1.1L6 7z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/></svg>';
function logoMarkHtml(url) {
  return url ? '<img src="' + esc(url) + '" alt="" style="width:100%;height:100%;object-fit:contain;border-radius:11px;display:block">' : LOGO_SVG;
}
function effectiveTotal() {
  return Math.max(0, cartTotals().total - (appliedCoupon ? appliedCoupon.discount : 0));
}

/* ---------- localStorage (only the 4 allowed keys) ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
let cart = store.get('bz_cart', {});
let wish = store.get('bz_wish', {});
const token = () => store.get('bz_token', null);
const role = () => store.get('bz_role', null);
function saveCart() { store.set('bz_cart', cart); updateCounts(); }
function saveWish() { store.set('bz_wish', wish); updateCounts(); }

/* ---------- API ---------- */
async function api(path, opts) {
  opts = opts || {};
  const headers = { 'Content-Type': 'application/json' };
  const t = token();
  if (t && opts.auth !== false) headers['Authorization'] = 'Bearer ' + t;
  let res;
  try {
    res = await fetch(path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  } catch (e) {
    return { ok: false, error: 'ইন্টারনেট সংযোগে সমস্যা হচ্ছে — আবার চেষ্টা করুন' };
  }
  let data = {};
  try { data = await res.json(); } catch (e) { data = {}; }
  data.__status = res.status;
  if (!data.ok && !data.error) data.error = 'কিছু একটা ভুল হয়েছে — আবার চেষ্টা করুন';
  return data;
}

/* ---------- toast / confirm ---------- */
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}
let confirmResolve = null;
function confirmDlg(msg) {
  $('#confirmMsg').textContent = msg;
  $('#confirmModal').classList.add('show');
  return new Promise(res => { confirmResolve = res; });
}
$('#confirmYes').addEventListener('click', () => { $('#confirmModal').classList.remove('show'); if (confirmResolve) confirmResolve(true); });
$('#confirmNo').addEventListener('click', () => { $('#confirmModal').classList.remove('show'); if (confirmResolve) confirmResolve(false); });

/* ---------- header counts ---------- */
function cartQtyTotal() { return Object.values(cart).reduce((a, b) => a + (+b || 0), 0); }
function updateCounts() {
  $('#cartCount').textContent = bn(cartQtyTotal());
  $('#wishCount').textContent = bn(Object.keys(wish).length);
  const cc = $('#cartCount'), wc = $('#wishCount');
  cc.style.display = cartQtyTotal() ? '' : 'none';
  wc.style.display = Object.keys(wish).length ? '' : 'none';
}
function updateHeaderAuth() {
  const btn = $('#loginBtnTxt');
  if (user && user.name) btn.textContent = user.name;
  else if (user && user.email) btn.textContent = user.email;
  else btn.textContent = 'Login / Sign Up';
}

/* ---------- settings / storefront render ---------- */
function applySettings() {
  const name = settings.siteName || 'BONGOZE STORE';
  document.title = name + ' | সব ডিজিটাল প্রোডাক্ট — ইবুক, কোর্স, টেমপ্লেট, সফটওয়্যার';
  const parts = name.split(/\s+/);
  $('#brandName').innerHTML = esc(parts.slice(0, -1).join(' ') || name) + (parts.length > 1 ? ' <em>' + esc(parts[parts.length - 1]) + '</em>' : '');
  $('#footBrand').innerHTML = esc(parts.slice(0, -1).join(' ') || name) + (parts.length > 1 ? ' <em>' + esc(parts[parts.length - 1]) + '</em>' : '');
  // Logo + favicon from settings (link only, no uploads). Empty = default bag icon.
  const headMark = document.querySelector('#logoLink .logo-mark');
  if (headMark) headMark.innerHTML = logoMarkHtml(settings.logoUrl || '');
  const footMark = document.querySelector('.foot-brand .logo-mark');
  if (footMark) footMark.innerHTML = logoMarkHtml(settings.logoUrl || '');
  const favHref = settings.faviconUrl || settings.logoUrl || '';
  let fav = document.querySelector('link[rel="icon"]');
  if (favHref) {
    if (!fav) { fav = document.createElement('link'); fav.rel = 'icon'; document.head.appendChild(fav); }
    fav.href = favHref;
  } else if (fav) { fav.remove(); }
  $('#footCopy').textContent = '© ' + bn(new Date().getFullYear()) + ' ' + name + ' — সর্বস্বত্ব সংরক্ষিত।';
  $('#footAbout').textContent = name + ' — ইবুক, অনলাইন কোর্স, টেমপ্লেট, প্রিসেট, সফটওয়্যার ও বান্ডল: সব ডিজিটাল প্রোডাক্ট এক ঠিকানায়, নিরাপদ পেমেন্ট ও ডেলিভারিসহ।';
  $('#hotlineNum').textContent = settings.hotline || '';
  const hl = $('#hotlineLink');
  hl.href = settings.hotline ? 'tel:' + settings.hotline.replace(/[\s\-]/g, '') : 'tel:';
  hl.style.display = settings.hotline ? '' : 'none';
  const fe = $('#footEmail');
  fe.textContent = settings.supportEmail || '';
  fe.href = settings.supportEmail ? 'mailto:' + settings.supportEmail : 'mailto:';
  fe.style.display = settings.supportEmail ? '' : 'none';
  const fh = $('#footHotline');
  fh.textContent = settings.hotline ? 'হটলাইন: ' + settings.hotline : '';
  fh.href = settings.hotline ? 'tel:' + settings.hotline.replace(/[\s\-]/g, '') : 'tel:';
  fh.style.display = settings.hotline ? '' : 'none';
  const wa = $('#fbWa');
  if (settings.whatsapp) { wa.href = settings.whatsapp; wa.hidden = false; } else wa.hidden = true;
  const fc = $('#fbCall');
  if (settings.hotline) { fc.href = 'tel:' + settings.hotline.replace(/[\s\-]/g, ''); fc.hidden = false; } else fc.hidden = true;
  // marquee
  const items = (settings.marquee || []).filter(x => String(x).trim());
  const track = $('#marqueeTrack');
  if (!items.length) { track.closest('.topbar').style.display = 'none'; }
  else {
    track.closest('.topbar').style.display = '';
    const chunk = '<span>' + items.map(x => esc(x)).join(' &nbsp;·&nbsp; ') + ' &nbsp;·&nbsp; </span>';
    track.innerHTML = chunk + chunk;
  }
  $('#heroDefaultTitle').textContent = name;
  $('#heroDefaultTag').textContent = settings.tagline || 'ইবুক, কোর্স, টেমপ্লেট, প্রিসেট, সফটওয়্যার ও বান্ডল — সব ডিজিটাল প্রোডাক্ট এক ঠিকানায়।';
  injectTracking();
}
function injectTracking() {
  const tr = settings.tracking || {};
  if (tr.gaId && !trackingInjected.ga) {
    trackingInjected.ga = true;
    const s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(tr.gaId);
    document.head.appendChild(s);
    const s2 = document.createElement('script');
    s2.textContent = "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','" + tr.gaId.replace(/'/g, '') + "');";
    document.head.appendChild(s2);
  }
  if (tr.fbPixelId && !trackingInjected.fb) {
    trackingInjected.fb = true;
    const s = document.createElement('script');
    s.textContent = "!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','" + tr.fbPixelId.replace(/'/g, '') + "');fbq('track','PageView');";
    document.head.appendChild(s);
  }
}

async function refreshStorefront() {
  const res = await api('/api/storefront', { auth: false });
  if (!res.ok) { toast(res.error || 'স্টোরের তথ্য লোড করা যায়নি'); return false; }
  settings = res.settings || settings;
  banners = res.banners || [];
  products = res.products || [];
  applySettings();
  renderFaq();
  renderNav();
  renderCats();
  renderHero();
  renderGrid();
  renderBundles();
  return true;
}

/* ---------- FAQ (from admin-editable settings; defaults above) ---------- */
function renderFaq() {
  const list = (settings.faq && settings.faq.length) ? settings.faq : DEFAULT_FAQ;
  $('#faqList').innerHTML = list.map(f =>
    '<div class="faq-item"><button class="faq-q" type="button">' + esc(f.q) + '<span class="faq-ic">+</span></button>' +
    '<div class="faq-a"><p>' + esc(f.a) + '</p></div></div>'
  ).join('');
}
$('#faqList').addEventListener('click', e => {
  const q = e.target.closest('.faq-q');
  if (!q) return;
  const item = q.closest('.faq-item');
  const wasOpen = item.classList.contains('open');
  $$('#faqList .faq-item').forEach(i => { i.classList.remove('open'); $('.faq-a', i).style.maxHeight = null; });
  if (!wasOpen) { item.classList.add('open'); const a = $('.faq-a', item); a.style.maxHeight = a.scrollHeight + 'px'; }
});

/* ---------- nav / categories ---------- */
function renderNav() {
  const nav = $('#catNav');
  const counts = {};
  products.forEach(p => { counts[p.category] = (counts[p.category] || 0) + 1; });
  let html = '<button type="button" data-cat="all" class="' + (activeCat === 'all' ? 'active' : '') + '">সব প্রোডাক্ট</button>';
  CATS.forEach(c => {
    html += '<button type="button" data-cat="' + c.id + '" class="' + (activeCat === c.id ? 'active' : '') + '">' + esc(c.bn) + '</button>';
  });
  nav.innerHTML = html;
  $$('button', nav).forEach(b => b.addEventListener('click', () => {
    activeCat = b.dataset.cat;
    renderNav(); renderCats(); renderGrid();
    $('#products').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
}
function renderCats() {
  const counts = {};
  products.forEach(p => { counts[p.category] = (counts[p.category] || 0) + 1; });
  $('#catGrid').innerHTML = CATS.map(c =>
    '<button type="button" class="cat-card' + (activeCat === c.id ? ' active' : '') + '" data-cat="' + c.id + '">' +
    '<span class="cat-ic">' + icon(c.id) + '</span>' +
    '<span><b>' + esc(c.bn) + '</b><span>' + esc(c.desc) + ' · ' + bn(counts[c.id] || 0) + 'টি প্রোডাক্ট</span></span></button>'
  ).join('');
  $$('#catGrid .cat-card').forEach(b => b.addEventListener('click', () => {
    activeCat = b.dataset.cat;
    renderNav(); renderCats(); renderGrid();
    $('#products').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
}

/* ---------- hero slider ---------- */
function slideBtnHtml(b) {
  let html = '';
  const link = b.productId ? '#/product/' + b.productId : (b.btnLink || '');
  if (b.btnText) html += '<a class="btn btn-cta" href="' + esc(link || '#products') + '">' + esc(b.btnText) + '</a>';
  if (b.btn2Text) html += '<a class="btn btn-ghost" href="' + esc(b.btn2Link || '#products') + '">' + esc(b.btn2Text) + '</a>';
  if (!html) html = '<a class="btn btn-cta" href="#products">প্রোডাক্ট দেখুন</a>';
  return html;
}
function renderHero() {
  const slider = $('#heroSlider'), def = $('#heroDefault');
  stopHeroTimer();
  if (!banners.length) { slider.hidden = true; def.hidden = false; return; }
  def.hidden = true; slider.hidden = false;
  heroIdx = 0;
  $('#slidesTrack').innerHTML = banners.map(b => {
    const cards = (b.cards || []).slice(0, 3);
    const fan = cards.length
      ? '<div class="fan">' + cards.map((c, i) => '<div class="fan-card c' + (i + 1) + '"><img src="' + esc(c) + '" alt="" loading="lazy"></div>').join('') + '</div>'
      : '';
    const price = (b.price != null)
      ? '<div class="price-row"><span class="price-now">' + taka(b.price) + '</span>' +
        (b.oldPrice > b.price ? '<span class="price-old">' + taka(b.oldPrice) + '</span><span class="save-badge">' + bn(discPct({ price: b.price, oldPrice: b.oldPrice })) + '% ছাড়</span>' : '') + '</div>'
      : '';
    return '<div class="slide">' +
      (b.bgImage ? '<img class="slide-bg" src="' + esc(b.bgImage) + '" alt="" loading="lazy">' : '') +
      '<div class="slide-shade"></div>' +
      '<div class="slide-in"><div>' +
      (b.tag ? '<span class="slide-tag">' + esc(b.tag) + '</span>' : '') +
      '<h2>' + esc(b.title) + '</h2>' +
      (b.sub ? '<p>' + esc(b.sub) + '</p>' : '') + price +
      '<div class="slide-btns">' + slideBtnHtml(b) + '</div></div>' +
      (fan || '<div></div>') + '</div></div>';
  }).join('');
  $('#slideDots').innerHTML = banners.map((_, i) => '<button type="button" aria-label="ব্যানার ' + bn(i + 1) + '" class="' + (i === 0 ? 'active' : '') + '"></button>').join('');
  $$('#slideDots button').forEach((d, i) => d.addEventListener('click', () => goSlide(i)));
  updateSlidePos();
  startHeroTimer();
}
function updateSlidePos() {
  $('#slidesTrack').style.transform = 'translateX(-' + (heroIdx * 100) + '%)';
  $$('#slideDots button').forEach((d, i) => d.classList.toggle('active', i === heroIdx));
}
function goSlide(i) {
  if (!banners.length) return;
  heroIdx = (i + banners.length) % banners.length;
  updateSlidePos();
  startHeroTimer();
}
function startHeroTimer() {
  stopHeroTimer();
  if (banners.length < 2) return;
  heroTimer = setInterval(() => { if (!document.hidden) goSlide(heroIdx + 1); }, 5500);
}
function stopHeroTimer() { if (heroTimer) { clearInterval(heroTimer); heroTimer = null; } }
$('#slidePrev').addEventListener('click', () => goSlide(heroIdx - 1));
$('#slideNext').addEventListener('click', () => goSlide(heroIdx + 1));
$('#heroSlider').addEventListener('mouseenter', stopHeroTimer);
$('#heroSlider').addEventListener('mouseleave', startHeroTimer);
document.addEventListener('visibilitychange', () => { if (!document.hidden) startHeroTimer(); else stopHeroTimer(); });
(function () {
  let x0 = null;
  const s = $('#heroSlider');
  s.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  s.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) goSlide(heroIdx + (dx < 0 ? 1 : -1));
    x0 = null;
  }, { passive: true });
})();

/* ---------- product grid ---------- */
function filteredProducts() {
  let list = products.slice();
  if (activeCat !== 'all') list = list.filter(p => p.category === activeCat);
  if (query) {
    const q = query.toLowerCase();
    list = list.filter(p => (p.title + ' ' + (p.creator || '') + ' ' + (CAT_BN[p.category] || '')).toLowerCase().includes(q));
  }
  if (sortBy === 'popular') list.sort((a, b) => (b.sold || 0) - (a.sold || 0));
  else if (sortBy === 'rating') list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  else if (sortBy === 'priceAsc') list.sort((a, b) => a.price - b.price);
  else if (sortBy === 'priceDesc') list.sort((a, b) => b.price - a.price);
  else if (sortBy === 'discount') list.sort((a, b) => discPct(b) - discPct(a));
  return list;
}
function cardHtml(p) {
  const d = discPct(p);
  const inCart = !!cart[p.id];
  const inWish = !!wish[p.id];
  const out = p.stock === 0;
  const chips = (p.chips || []).slice(0, 3).map(c => '<span>' + esc(c) + '</span>').join('');
  const stars = p.rating > 0
    ? '<span class="stars">' + STAR + bn(Number(p.rating).toFixed(1).replace('.', '.')) + '</span>' : '';
  const sold = p.sold > 0 ? '<span>' + bn(p.sold) + 'টি বিক্রি</span>' : '';
  const fmt = p.format ? '<span>' + esc(p.format) + '</span>' : '';
  return '<article class="book" data-id="' + p.id + '">' +
    '<div class="cover" data-open="' + p.id + '">' +
    (p.cover ? '<img class="ph" src="' + esc(p.cover) + '" alt="' + esc(p.title) + '" loading="lazy">' : '') +
    '<div class="cover-shade"></div>' +
    '<div class="c-info"><span class="c-cat">' + icon(p.category) + esc(CAT_BN[p.category] || p.category) + '</span>' +
    '<span class="c-title">' + esc(p.title) + '</span>' +
    (p.creator ? '<span class="c-author">' + esc(p.creator) + '</span>' : '') + '</div>' +
    (d ? '<span class="disc">' + bn(d) + '% ছাড়</span>' : '') +
    '<button type="button" class="wish' + (inWish ? ' on' : '') + '" data-wish="' + p.id + '" aria-label="পছন্দের তালিকায় যোগ করুন">' + HEART + '</button>' +
    '</div>' +
    '<div class="book-body">' +
    '<span class="b-cat">' + esc(CAT_BN[p.category] || p.category) + '</span>' +
    '<h3 data-open="' + p.id + '">' + esc(p.title) + '</h3>' +
    (p.creator ? '<span class="author">' + esc(p.creator) + '</span>' : '') +
    '<div class="meta">' + fmt + chips + stars + sold + '</div>' +
    '<div class="price-row"><span class="price-now">' + taka(p.price) + '</span>' +
    (p.oldPrice > p.price ? '<span class="price-old">' + taka(p.oldPrice) + '</span>' : '') + '</div>' +
    '<div class="card-btns">' +
    '<button type="button" class="add-btn' + (inCart ? ' added' : '') + '" data-add="' + p.id + '"' + (out ? ' disabled' : '') + '>' + (out ? 'স্টক শেষ' : inCart ? 'কার্টে আছে ✓' : 'কার্টে যোগ করুন') + '</button>' +
    '<button type="button" class="buy-btn" data-buy="' + p.id + '"' + (out ? ' disabled' : '') + '>অর্ডার করুন</button>' +
    '</div></div></article>';
}
function renderGrid() {
  const grid = $('#bookGrid');
  const list = filteredProducts();
  $('#productsTitle').textContent = activeCat === 'all' ? 'সব প্রোডাক্ট' : CAT_BN[activeCat];
  $('#resultCount').textContent = list.length ? bn(list.length) + 'টি প্রোডাক্ট পাওয়া গেছে' : '';
  grid.classList.toggle('list', viewMode === 'list');
  if (!products.length) {
    grid.innerHTML = '<div class="empty-state"><b>এখনো কোনো প্রোডাক্ট যোগ করা হয়নি</b><p>অ্যাডমিন থেকে প্রথম প্রোডাক্ট যোগ করুন — যোগ করার সঙ্গে সঙ্গেই এখানে দেখা যাবে।</p></div>';
    return;
  }
  if (!list.length) {
    grid.innerHTML = '<div class="empty-state"><b>কোনো প্রোডাক্ট পাওয়া যায়নি</b><p>অন্য ক্যাটাগরি বা অন্য কিছু লিখে খুঁজে দেখুন।</p></div>';
    return;
  }
  grid.innerHTML = list.map(cardHtml).join('');
  bindGrid(grid);
}
function bindGrid(grid) {
  $$('[data-open]', grid).forEach(el => el.addEventListener('click', e => {
    if (e.target.closest('[data-wish]')) return;
    location.hash = '#/product/' + el.dataset.open;
  }));
  $$('[data-wish]', grid).forEach(btn => btn.addEventListener('click', e => {
    e.stopPropagation();
    toggleWish(+btn.dataset.wish, btn);
  }));
  $$('[data-add]', grid).forEach(btn => btn.addEventListener('click', () => addToCart(+btn.dataset.add, btn)));
  $$('[data-buy]', grid).forEach(btn => btn.addEventListener('click', () => {
    addToCart(+btn.dataset.buy, null);
    location.hash = '#/checkout';
  }));
}
/* In-place updates only — the grid is NEVER re-rendered on cart/wish changes. */
function addToCart(id, btnEl) {
  const p = products.find(x => x.id === id);
  if (!p) return;
  if (p.stock === 0) { toast('এই প্রোডাক্টের স্টক শেষ'); return; }
  if (p.stock > 0 && (cart[id] || 0) >= p.stock) { toast('স্টকে আর নেই'); return; }
  cart[id] = (cart[id] || 0) + 1;
  saveCart();
  if (btnEl) { btnEl.classList.add('added'); btnEl.textContent = 'কার্টে আছে ✓'; }
  toast('কার্টে যোগ হয়েছে: ' + p.title);
}
function toggleWish(id, btnEl) {
  const p = products.find(x => x.id === id);
  if (wish[id]) { delete wish[id]; if (btnEl) btnEl.classList.remove('on'); toast('পছন্দের তালিকা থেকে সরানো হয়েছে'); }
  else { wish[id] = true; if (btnEl) btnEl.classList.add('on'); toast('পছন্দের তালিকায় যোগ হয়েছে' + (p ? ': ' + p.title : '')); }
  saveWish();
  if (location.hash.startsWith('#/wishlist')) renderWishlistPage();
}
function cartEntries() {
  return Object.entries(cart).map(([id, qty]) => {
    const p = products.find(x => x.id === +id);
    return p ? { p, qty } : null;
  }).filter(Boolean);
}
function cartTotals() {
  let qty = 0, total = 0, save = 0;
  cartEntries().forEach(({ p, qty: q }) => {
    qty += q; total += p.price * q;
    if (p.oldPrice > p.price) save += (p.oldPrice - p.price) * q;
  });
  return { qty, total, save };
}

/* ---------- bundles ---------- */
function renderBundles() {
  const list = products.filter(p => p.category === 'bundle');
  const sec = $('#bundles');
  if (!list.length) { sec.hidden = true; $('#bundleGrid').innerHTML = ''; return; }
  sec.hidden = false;
  $('#bundleGrid').innerHTML = list.map(p => {
    const d = discPct(p);
    return '<article class="bundle" data-id="' + p.id + '">' +
      (p.cover ? '<img class="b-img" src="' + esc(p.cover) + '" alt="' + esc(p.title) + '" loading="lazy">' : '') +
      '<div class="b-body"><span class="b-tag">বান্ডল প্যাক</span><h3>' + esc(p.title) + '</h3>' +
      '<p>' + esc((p.description || '').slice(0, 140)) + '</p>' +
      '<div class="price-row"><span class="price-now">' + taka(p.price) + '</span>' +
      (p.oldPrice > p.price ? '<span class="price-old">' + taka(p.oldPrice) + '</span><span class="save-badge">' + bn(d) + '% ছাড়</span>' : '') + '</div>' +
      '<button type="button" data-buy="' + p.id + '">কার্টে যোগ করুন</button></div></article>';
  }).join('');
  $$('#bundleGrid [data-buy]').forEach(btn => btn.addEventListener('click', () => {
    addToCart(+btn.dataset.buy, null);
    location.hash = '#/checkout';
  }));
  $$('#bundleGrid .bundle').forEach(el => el.addEventListener('click', e => {
    if (e.target.closest('button')) return;
    location.hash = '#/product/' + el.dataset.id;
  }));
}

/* ---------- toolbar / search / faq / footer links ---------- */
$('#sortSel').addEventListener('change', e => { sortBy = e.target.value; renderGrid(); });
$('#viewGrid').addEventListener('click', () => { viewMode = 'grid'; $('#viewGrid').classList.add('active'); $('#viewList').classList.remove('active'); renderGrid(); });
$('#viewList').addEventListener('click', () => { viewMode = 'list'; $('#viewList').classList.add('active'); $('#viewGrid').classList.remove('active'); renderGrid(); });
$('#searchForm').addEventListener('submit', e => {
  e.preventDefault();
  query = $('#searchInput').value.trim();
  renderGrid();
  $('#products').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('#searchInput').addEventListener('input', e => { query = e.target.value.trim(); renderGrid(); });
$$('[data-cat-link]').forEach(a => a.addEventListener('click', () => {
  activeCat = a.dataset.catLink; renderNav(); renderCats(); renderGrid();
}));
$('#navOffer').addEventListener('click', e => { e.preventDefault(); activeCat = 'all'; query = ''; $('#searchInput').value = ''; renderNav(); renderCats(); renderGrid(); $('#products').scrollIntoView({ behavior: 'smooth' }); });
$('#topBtn').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
$('#pageBack').addEventListener('click', () => { location.hash = '#/'; });

/* ---------- AI chatbot (floating widget) ---------- */
/* Conversation lives in memory only — nothing is saved or logged. */
const CHAT_CHIPS = ['কোন প্রোডাক্ট আছে?', 'কিভাবে কিনবো?', 'পেমেন্ট কিভাবে করবো?', 'কুপন আছে?'];
let chatHistory = []; // [{role:'user'|'bot', text}] — sent with each request for context
let chatOpened = false;
let chatBusy = false;

function chatAppend(role, text) {
  const body = $('#chatBody');
  const div = document.createElement('div');
  div.className = 'chat-msg ' + role;
  div.textContent = text;
  body.appendChild(div);
  body.scrollTop = body.scrollHeight;
  return div;
}
function openChat() {
  $('#chatPanel').hidden = false;
  if (!chatOpened) {
    chatOpened = true;
    chatAppend('bot', 'নমস্কার! আমি ' + (settings.siteName || 'BONGOZE STORE') + '-এর AI সহায়ক। প্রোডাক্ট, দাম, কিভাবে কিনবেন, পেমেন্ট বা কুপন নিয়ে যেকোনো প্রশ্ন করুন।');
    $('#chatChips').innerHTML = CHAT_CHIPS.map(c => '<button type="button" data-chip="' + esc(c) + '">' + esc(c) + '</button>').join('');
    $$('#chatChips [data-chip]').forEach(b => b.addEventListener('click', () => sendChat(b.dataset.chip)));
  }
  $('#chatText').focus();
}
function closeChat() { $('#chatPanel').hidden = true; }
async function sendChat(text) {
  const msg = String(text || '').trim();
  if (!msg || chatBusy) return;
  if (msg.length > 1000) { toast('প্রশ্নটি অনেক বড় — ১০০০ অক্ষরের মধ্যে লিখুন'); return; }
  openChat();
  chatBusy = true;
  $('#chatText').value = '';
  chatAppend('user', msg);
  const typing = document.createElement('div');
  typing.className = 'chat-msg bot typing';
  typing.innerHTML = '<i></i><i></i><i></i>';
  $('#chatBody').appendChild(typing);
  $('#chatBody').scrollTop = $('#chatBody').scrollHeight;
  const res = await api('/api/chat', { method: 'POST', auth: false, body: { message: msg, history: chatHistory.slice(-10) } });
  typing.remove();
  chatBusy = false;
  const reply = res.ok && res.reply
    ? res.reply
    : (res.error || 'দুঃখিত, এখন উত্তর দিতে পারছি না — একটু পরে আবার চেষ্টা করুন।');
  chatAppend('bot', reply);
  chatHistory.push({ role: 'user', text: msg }, { role: 'bot', text: reply });
  if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);
}
$('#chatFab').addEventListener('click', () => {
  if ($('#chatPanel').hidden) openChat(); else closeChat();
});
$('#chatClose').addEventListener('click', closeChat);
$('#chatForm').addEventListener('submit', e => {
  e.preventDefault();
  sendChat($('#chatText').value);
});

/* ---------- router ---------- */
function showPage(title, html) {
  $('#pageTitle').textContent = title;
  $('#pageBody').innerHTML = html;
  $('#pageView').classList.add('show');
  $('#pageView').scrollTop = 0;
  window.scrollTo(0, 0);
}
function hidePage() { $('#pageView').classList.remove('show'); }
function route() {
  const h = location.hash || '#/';
  closeDrawer();
  if (h === '#admin' || h.startsWith('#admin')) { enterAdmin(); return; }
  $('#adminView').hidden = true;
  $('#storeView').hidden = false;
  if (h === '#/' || h === '' || h === '#/products') { hidePage(); return; }
  if (h.startsWith('#/product/')) { renderDetailsPage(+h.split('/')[2]); return; }
  if (h === '#/cart') { renderCartPage(); return; }
  if (h === '#/wishlist') { renderWishlistPage(); return; }
  if (h === '#/profile') { renderProfilePage(); return; }
  if (h === '#/checkout') { renderCheckoutPage(); return; }
  if (h === '#/track') { renderTrackPage(); return; }
  hidePage();
}
window.addEventListener('hashchange', route);

/* ---------- product details ---------- */
async function renderDetailsPage(id) {
  showPage('প্রোডাক্ট বিবরণ', '<div class="empty-state"><p>লোড হচ্ছে...</p></div>');
  const res = await api('/api/product?id=' + id, { auth: false });
  if (!res.ok || !res.product) { showPage('প্রোডাক্ট পাওয়া যায়নি', '<div class="empty-state"><b>প্রোডাক্ট পাওয়া যায়নি</b><p>হয়তো এটি সরিয়ে নেওয়া হয়েছে।</p></div>'); return; }
  const p = res.product;
  const d = discPct(p);
  const inWish = !!wish[p.id];
  const out = p.stock === 0;
  const chips = (p.chips || []).map(c => '<span>' + esc(c) + '</span>').join('');
  const stars = p.rating > 0 ? '<span class="stars">' + STAR + bn(Number(p.rating).toFixed(1)) + '</span>' : '';
  const sold = p.sold > 0 ? '<span>' + bn(p.sold) + 'টি বিক্রি</span>' : '';
  const related = (res.related || []).map(r =>
    '<button type="button" class="rel-card" data-rel="' + r.id + '"><img src="' + esc(r.cover || '') + '" alt="' + esc(r.title) + '" loading="lazy"><span class="rc-body"><b>' + esc(r.title) + '</b><span>' + taka(r.price) + '</span></span></button>'
  ).join('');
  /* Reviews — real customer reviews only; starts empty. */
  const reviews = res.reviews || [];
  const reviewCount = res.reviewCount || 0;
  const reviewsHtml =
    '<div class="review-sec"><div class="sec-head"><div><h2>কাস্টমার রিভিউ (' + bn(reviewCount) + ')</h2>' +
    (p.rating > 0
      ? '<p>গড় রেটিং: ' + bn(Number(p.rating).toFixed(1)) + ' / ৫</p>'
      : '<p>এখনো কোনো রিভিউ নেই — প্রথম রিভিউটি আপনিই দিন।</p>') + '</div></div>' +
    (reviews.length
      ? '<div class="review-list">' + reviews.map(r =>
          '<div class="review-item"><div class="rv-head"><b>' + esc(r.name) + '</b>' + starsRow(r.rating) + '<span>' + esc((r.createdAt || '').slice(0, 10)) + '</span></div>' +
          (r.comment ? '<p>' + esc(r.comment) + '</p>' : '') + '</div>'
        ).join('') + '</div>'
      : '') +
    (user && role() === 'customer'
      ? '<div class="review-form"><h3>আপনার রিভিউ দিন</h3>' +
        '<div class="review-stars" id="rvStars">' + [1, 2, 3, 4, 5].map(n => '<button type="button" data-star="' + n + '" aria-label="' + bn(n) + ' তারা">' + STAR + '</button>').join('') + '</div>' +
        '<textarea id="rvComment" maxlength="500" placeholder="প্রোডাক্টটি কেমন লাগলো? (ঐচ্ছিক)"></textarea>' +
        '<p class="co-err" id="rvErr"></p>' +
        '<div class="form-actions"><button class="btn btn-cta" id="rvSubmit" type="button">রিভিউ জমা দিন</button></div></div>'
      : '<p style="margin-top:14px"><button type="button" class="btn btn-line" id="rvLoginBtn">রিভিউ দিতে লগইন করুন</button></p>') +
    '</div>';
  showPage(p.title,
    '<div class="detail-grid">' +
    '<div class="detail-cover"><img src="' + esc(p.cover || '') + '" alt="' + esc(p.title) + '">' + (d ? '<span class="disc">' + bn(d) + '% ছাড়</span>' : '') + '</div>' +
    '<div><span class="b-cat" style="font-size:12px;font-weight:700;color:var(--orange-deep);text-transform:uppercase;letter-spacing:.05em">' + esc(CAT_BN[p.category] || p.category) + '</span>' +
    '<h2 style="margin:6px 0 4px;font-size:28px">' + esc(p.title) + '</h2>' +
    (p.creator ? '<p style="color:var(--ink2);margin:0 0 10px">' + esc(p.creator) + '</p>' : '') +
    '<div class="meta" style="margin-bottom:12px">' + (p.format ? '<span>' + esc(p.format) + '</span>' : '') + chips + stars + sold + '</div>' +
    '<div class="price-row"><span class="price-now" style="font-size:30px">' + taka(p.price) + '</span>' +
    (p.oldPrice > p.price ? '<span class="price-old">' + taka(p.oldPrice) + '</span><span class="save-badge">' + bn(d) + '% ছাড়</span>' : '') + '</div>' +
    '<p style="color:var(--ink2);font-size:14px">স্টক: ' + (p.stock === -1 ? 'আনলিমিটেড' : bn(p.stock) + 'টি') + '</p>' +
    (p.description ? '<p style="white-space:pre-line">' + esc(p.description) + '</p>' : '') +
    '<div class="card-btns" style="max-width:420px">' +
    '<button type="button" class="add-btn" id="dtAdd"' + (out ? ' disabled' : '') + '>' + (out ? 'স্টক শেষ' : 'কার্টে যোগ করুন') + '</button>' +
    '<button type="button" class="buy-btn" id="dtBuy"' + (out ? ' disabled' : '') + '>অর্ডার করুন</button>' +
    '<button type="button" class="btn btn-line" id="dtWish">' + (inWish ? 'পছন্দ থেকে সরান' : 'পছন্দে যোগ করুন') + '</button>' +
    '</div>' +
    (p.sampleUrl ? '<div class="sample-box"><span class="sb-txt"><b>নমুনা দেখুন</b><span>' + esc(p.sampleName || 'ফ্রি নমুনা') + ' — কিনবার আগে একটু দেখে নিন</span></span><a class="btn btn-line" href="' + esc(p.sampleUrl) + '" target="_blank" rel="noopener">নমুনা ডাউনলোড</a></div>' : '') +
    '</div></div>' +
    (related ? '<div class="sec-head" style="margin-top:36px"><div><h2>সম্পর্কিত প্রোডাক্ট</h2></div></div><div class="rel-grid">' + related + '</div>' : '') +
    reviewsHtml
  );
  $('#dtAdd').addEventListener('click', e => addToCart(p.id, e.currentTarget));
  $('#dtBuy').addEventListener('click', () => { addToCart(p.id, null); location.hash = '#/checkout'; });
  $('#dtWish').addEventListener('click', e => {
    toggleWish(p.id, null);
    e.currentTarget.textContent = wish[p.id] ? 'পছন্দ থেকে সরান' : 'পছন্দে যোগ করুন';
  });
  $$('#pageBody [data-rel]').forEach(el => el.addEventListener('click', () => { location.hash = '#/product/' + el.dataset.rel; }));
  /* Review form bindings (only rendered for logged-in customers). */
  let rvRating = 5;
  const rvStars = $('#rvStars');
  if (rvStars) {
    const paint = () => $$('#rvStars [data-star]').forEach(b => b.classList.toggle('on', +b.dataset.star <= rvRating));
    paint();
    $$('#rvStars [data-star]').forEach(b => b.addEventListener('click', () => { rvRating = +b.dataset.star; paint(); }));
    $('#rvSubmit').addEventListener('click', async () => {
      const err = $('#rvErr');
      const res2 = await api('/api/reviews', { method: 'POST', body: { action: 'submit', productId: p.id, rating: rvRating, comment: $('#rvComment').value.trim() } });
      if (!res2.ok) { err.textContent = res2.error || 'রিভিউ জমা দেওয়া যায়নি'; return; }
      toast('রিভিউ জমা হয়েছে — ধন্যবাদ!');
      renderDetailsPage(p.id);
    });
  }
  const rvLogin = $('#rvLoginBtn');
  if (rvLogin) rvLogin.addEventListener('click', () => openAuth('login'));
}

/* ---------- cart page / drawer ---------- */
function cartItemRow(entry, page) {
  const { p, qty } = entry;
  return '<div class="cart-page-item" data-row="' + p.id + '">' +
    '<img src="' + esc(p.cover || '') + '" alt="' + esc(p.title) + '">' +
    '<div class="ci-txt"><b>' + esc(p.title) + '</b><small>' + esc(CAT_BN[p.category] || p.category) + (p.creator ? ' · ' + esc(p.creator) : '') + '</small><br>' +
    '<span class="price-now" style="font-size:18px">' + taka(p.price) + '</span>' +
    (p.oldPrice > p.price ? ' <span class="price-old">' + taka(p.oldPrice) + '</span>' : '') + '</div>' +
    '<div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end">' +
    '<span class="qty"><button type="button" data-dec="' + p.id + '" aria-label="কমান">−</button><span data-qty="' + p.id + '">' + bn(qty) + '</span><button type="button" data-inc="' + p.id + '" aria-label="বাড়ান">+</button></span>' +
    '<button type="button" class="btn-sm btn-del" data-rm="' + p.id + '">সরান</button></div></div>';
}
function bindQtyControls(root) {
  $$('[data-inc]', root).forEach(b => b.addEventListener('click', () => {
    const id = +b.dataset.inc; const p = products.find(x => x.id === id);
    if (p && p.stock > 0 && (cart[id] || 0) >= p.stock) { toast('স্টকে আর নেই'); return; }
    cart[id] = (cart[id] || 0) + 1; saveCart(); refreshCartViews();
  }));
  $$('[data-dec]', root).forEach(b => b.addEventListener('click', () => {
    const id = +b.dataset.dec;
    cart[id] = (cart[id] || 0) - 1;
    if (cart[id] <= 0) delete cart[id];
    saveCart(); refreshCartViews();
  }));
  $$('[data-rm]', root).forEach(b => b.addEventListener('click', () => {
    delete cart[+b.dataset.rm]; saveCart(); refreshCartViews(); toast('কার্ট থেকে সরানো হয়েছে');
  }));
}
function refreshCartViews() {
  appliedCoupon = null; // cart changed — any applied coupon must be re-checked
  renderDrawer();
  if (location.hash === '#/cart') renderCartPage();
  if (location.hash === '#/checkout') renderCheckoutPage();
}
function renderCartPage() {
  const entries = cartEntries();
  const t = cartTotals();
  if (!entries.length) {
    showPage('আপনার কার্ট', '<div class="empty-state"><b>কার্ট খালি</b><p>এখনো কিছু যোগ করেননি। প্রোডাক্ট দেখে কার্টে যোগ করুন।</p><p style="margin-top:14px"><a class="btn btn-cta" href="#/">প্রোডাক্ট দেখুন</a></p></div>');
    return;
  }
  showPage('আপনার কার্ট',
    entries.map(e => cartItemRow(e, true)).join('') +
    '<div class="co-summary"><h3>বিলের সারাংশ</h3>' +
    '<div class="co-line"><span>মোট প্রোডাক্ট</span><b>' + bn(t.qty) + 'টি</b></div>' +
    '<div class="co-line"><span>ছাড়ে সাশ্রয়</span><b>' + taka(t.save) + '</b></div>' +
    '<div class="co-line grand"><span>সর্বমোট</span><b>' + taka(t.total) + '</b></div>' +
    '<div class="form-actions"><a class="btn btn-cta" href="#/checkout" style="flex:1;justify-content:center">অর্ডার করুন</a></div></div>'
  );
  bindQtyControls($('#pageBody'));
}
function renderDrawer() {
  const items = $('#cartItems');
  const entries = cartEntries();
  const t = cartTotals();
  if (!entries.length) {
    items.innerHTML = '<div class="empty-state"><b>কার্ট খালি</b><p>এখনো কিছু যোগ করেননি।</p></div>';
  } else {
    items.innerHTML = entries.map(({ p, qty }) =>
      '<div class="cart-item"><img class="mini" src="' + esc(p.cover || '') + '" alt="' + esc(p.title) + '">' +
      '<div style="flex:1;min-width:0"><b>' + esc(p.title) + '</b><small>' + taka(p.price) + ' × ' + bn(qty) + ' = ' + taka(p.price * qty) + '</small></div>' +
      '<button type="button" class="rm" data-rm="' + p.id + '">সরান</button></div>'
    ).join('');
    bindQtyControls($('#cartDrawer'));
  }
  $('#cartQty').textContent = bn(t.qty) + 'টি';
  $('#cartSave').textContent = taka(t.save);
  $('#cartTotal').textContent = taka(t.total);
  $('#checkoutBtn').disabled = !entries.length;
}
function openDrawer() { renderDrawer(); $('#cartDrawer').classList.add('show'); $('#overlay').classList.add('show'); $('#successBox').style.display = 'none'; $('#cartMain').style.display = ''; }
function closeDrawer() { $('#cartDrawer').classList.remove('show'); $('#overlay').classList.remove('show'); }
$('#cartBtn').addEventListener('click', openDrawer);
$('#closeCart').addEventListener('click', closeDrawer);
$('#overlay').addEventListener('click', closeDrawer);
$('#againBtn').addEventListener('click', () => { closeDrawer(); location.hash = '#/'; });
$$('#paySelect button').forEach(b => b.addEventListener('click', () => {
  drawerMethod = b.dataset.method;
  $$('#paySelect button').forEach(x => x.className = '');
  b.className = 'sel-' + drawerMethod;
  checkoutMethod = drawerMethod;
}));
$('#checkoutBtn').addEventListener('click', () => { closeDrawer(); location.hash = '#/checkout'; });

/* ---------- wishlist ---------- */
function renderWishlistPage() {
  const list = products.filter(p => wish[p.id]);
  if (!list.length) {
    showPage('পছন্দের তালিকা', '<div class="empty-state"><b>পছন্দের তালিকা খালি</b><p>প্রোডাক্টের হার্ট বোতামে চাপ দিলে এখানে জমা হবে।</p><p style="margin-top:14px"><a class="btn btn-cta" href="#/">প্রোডাক্ট দেখুন</a></p></div>');
    return;
  }
  showPage('পছন্দের তালিকা', '<div class="books" id="wishGrid">' + list.map(cardHtml).join('') + '</div>');
  bindGrid($('#wishGrid'));
}
$('#wishBtn').addEventListener('click', () => { location.hash = '#/wishlist'; });

/* ---------- checkout ---------- */
const PAY_LABEL = { bkash: 'bKash', nagad: 'নগদ', rocket: 'রকেট' };
function payNumberBox(method) {
  const num = (settings.pay || {})[method];
  if (num) return '<div class="pay-info">এই নম্বরে <b>' + taka(effectiveTotal()) + '</b> পাঠান: <span class="pay-num">' + esc(num) + '</span></div>';
  return '<div class="pay-missing">এই নম্বরটি এখনো সেট করা হয়নি — অ্যাডমিন পেমেন্ট সেটিংসে নম্বর যোগ করলে এখানে দেখা যাবে। অন্য মাধ্যম বেছে নিন অথবা পরে আবার চেষ্টা করুন।</div>';
}
function renderCheckoutPage() {
  const entries = cartEntries();
  const t = cartTotals();
  if (!entries.length) {
    showPage('পেমেন্ট', '<div class="empty-state"><b>কার্ট খালি</b><p>অর্ডার করতে প্রথমে কার্টে প্রোডাক্ট যোগ করুন।</p><p style="margin-top:14px"><a class="btn btn-cta" href="#/">প্রোডাক্ট দেখুন</a></p></div>');
    return;
  }
  const name = user && user.name ? user.name : '';
  const phone = user && user.phone ? user.phone : '';
  const email = user && user.email ? user.email : '';
  showPage('পেমেন্ট',
    '<div class="checkout-grid"><div class="info-card"><h3>অর্ডারের তথ্য</h3>' +
    '<div class="pay-select" id="coPaySelect" role="group" aria-label="পেমেন্ট মাধ্যম" style="grid-template-columns:repeat(3,1fr)">' +
    ['bkash', 'nagad', 'rocket'].map(m => '<button type="button" data-method="' + m + '" class="' + (checkoutMethod === m ? 'sel-' + m : '') + '">' + PAY_LABEL[m] + '</button>').join('') +
    '</div><div id="coPayBox">' + payNumberBox(checkoutMethod) + '</div>' +
    ((settings.pay || {}).note ? '<p class="hint" style="margin-top:10px">' + esc(settings.pay.note) + '</p>' : '') +
    '<form id="coForm" novalidate style="margin-top:16px"><div class="form-grid">' +
    '<div class="fld"><label for="coName">আপনার নাম *</label><input id="coName" type="text" value="' + esc(name) + '" placeholder="আপনার নাম"></div>' +
    '<div class="fld"><label for="coPhone">মোবাইল নম্বর *</label><input id="coPhone" type="tel" value="' + esc(phone) + '" placeholder="01XXXXXXXXX"></div>' +
    '<div class="fld"><label for="coEmail">ইমেইল</label><input id="coEmail" type="email" value="' + esc(email) + '" placeholder="you@example.com"></div>' +
    '<div class="fld"><label for="coSender">যে নম্বর থেকে পাঠিয়েছেন *</label><input id="coSender" type="tel" placeholder="01XXXXXXXXX"></div>' +
    '<div class="fld full"><label for="coTrx">TrxID / Transaction ID *</label><input id="coTrx" type="text" placeholder="পেমেন্টের TrxID লিখুন"></div>' +
    '</div><p class="co-err" id="coErr"></p>' +
    '<div class="form-actions"><button class="btn btn-cta" id="coSubmitBtn" type="submit" style="flex:1;justify-content:center">অর্ডার কনফার্ম করুন — ' + taka(t.total) + '</button></div></form></div>' +
    '<div class="co-summary"><h3>অর্ডার সারাংশ</h3>' +
    entries.map(({ p, qty }) => '<div class="co-line"><span>' + esc(p.title) + ' × ' + bn(qty) + '</span><b>' + taka(p.price * qty) + '</b></div>').join('') +
    '<div class="co-line"><span>ছাড়ে সাশ্রয়</span><b>' + taka(t.save) + '</b></div>' +
    '<div class="co-line" id="coCouponRow" style="display:none"><span>কুপন ছাড় (<span id="coCouponCode"></span>)</span><b id="coCouponAmt"></b></div>' +
    '<div class="co-line grand"><span>সর্বমোট</span><b id="coGrandTotal">' + taka(t.total) + '</b></div>' +
    '<div class="coupon-box" style="margin-top:14px"><label for="coCode" style="font-weight:600;font-size:13px">কুপন কোড আছে?</label>' +
    '<div style="display:flex;gap:8px;margin-top:6px"><input id="coCode" type="text" placeholder="যেমন: WELCOME10" style="flex:1;text-transform:uppercase"><button type="button" class="btn btn-line" id="coApplyBtn">প্রয়োগ করুন</button></div>' +
    '<p class="hint" id="coMsg" style="margin-top:6px"></p></div></div></div>'
  );
  $$('#coPaySelect button').forEach(b => b.addEventListener('click', () => {
    checkoutMethod = b.dataset.method;
    $$('#coPaySelect button').forEach(x => x.className = '');
    b.className = 'sel-' + checkoutMethod;
    $('#coPayBox').innerHTML = payNumberBox(checkoutMethod);
  }));
  $('#coApplyBtn').addEventListener('click', async () => {
    const msg = $('#coMsg');
    const code = $('#coCode').value.trim().toUpperCase();
    if (!code) { msg.textContent = 'কুপন কোড লিখুন'; return; }
    msg.textContent = 'যাচাই হচ্ছে...';
    const res = await api('/api/orders', { method: 'POST', body: {
      action: 'validateCoupon', code,
      items: entries.map(({ p, qty }) => ({ id: p.id, qty })),
    } });
    if (!res.ok) { appliedCoupon = null; msg.textContent = res.error || 'কুপনটি প্রয়োগ করা যায়নি'; return; }
    appliedCoupon = { code: res.coupon.code, discount: res.discount, total: res.total };
    $('#coCouponRow').style.display = '';
    $('#coCouponCode').textContent = res.coupon.code;
    $('#coCouponAmt').textContent = '−' + taka(res.discount);
    $('#coGrandTotal').textContent = taka(res.total);
    $('#coSubmitBtn').textContent = 'অর্ডার কনফার্ম করুন — ' + taka(res.total);
    $('#coPayBox').innerHTML = payNumberBox(checkoutMethod);
    msg.textContent = 'কুপন প্রয়োগ হয়েছে — ৳' + bn(res.discount) + ' ছাড় পেয়েছেন।';
    toast('কুপন প্রয়োগ হয়েছে');
  });
  $('#coForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#coErr');
    const nameV = $('#coName').value.trim();
    const phoneV = normPhone($('#coPhone').value);
    const emailV = $('#coEmail').value.trim();
    const senderV = normPhone($('#coSender').value);
    const trxV = $('#coTrx').value.trim();
    if (!nameV) { err.textContent = 'আপনার নাম লিখুন'; return; }
    if (!PHONE_RE.test(phoneV)) { err.textContent = 'সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)'; return; }
    if (emailV && !EMAIL_RE.test(emailV)) { err.textContent = 'সঠিক ইমেইল দিন'; return; }
    if (!PHONE_RE.test(senderV)) { err.textContent = 'যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি সঠিকভাবে দিন'; return; }
    if (!trxV) { err.textContent = 'TrxID লিখুন'; return; }
    if (!(settings.pay || {})[checkoutMethod]) { err.textContent = 'এই মাধ্যমের পেমেন্ট নম্বর এখনো সেট করা হয়নি — অন্য মাধ্যম বেছে নিন'; return; }
    err.textContent = '';
    const res = await api('/api/orders', { method: 'POST', body: {
      action: 'place',
      items: entries.map(({ p, qty }) => ({ id: p.id, qty })),
      method: checkoutMethod, senderNumber: senderV, trxId: trxV,
      name: nameV, phone: phoneV, email: emailV || undefined,
      couponCode: appliedCoupon ? appliedCoupon.code : undefined,
      token: token() || undefined,
    } });
    if (!res.ok) { err.textContent = res.error || 'অর্ডার করা যায়নি'; return; }
    const placedDiscount = res.order.discount || 0;
    appliedCoupon = null;
    cart = {}; saveCart();
    showPage('অর্ডার সম্পন্ন',
      '<div class="success-box" style="display:block"><span class="tick"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span>' +
      '<h3>অর্ডার সম্পন্ন!</h3><p>অর্ডার নম্বর: <b>' + esc(res.order.orderNo) + '</b></p>' +
      '<p>মোট: <b>' + taka(res.order.total) + '</b>' + (placedDiscount ? ' · কুপন ছাড়: <b>' + taka(placedDiscount) + '</b>' : '') + ' · অবস্থা: ' + esc(res.order.status) + '</p>' +
      '<p>পেমেন্ট যাচাই হলেই আপনার অ্যাকাউন্টের "আমার অর্ডার" পেজে ডাউনলোড লিংক পেয়ে যাবেন।</p>' +
      '<p><a class="btn btn-cta" href="#/">আরও প্রোডাক্ট দেখুন</a> <a class="btn btn-line" href="#/track">অর্ডার ট্র্যাক করুন</a></p></div>');
    toast('অর্ডার সম্পন্ন হয়েছে');
  });
}

/* ---------- delivery links + order receipt ---------- */
let lastProfileOrders = [];
let lastTrackedOrder = null;
/* Delivery link shows ONLY on the buyer's own order, after the admin marks
   it delivered (the server only sends deliveryUrl in that case). */
function deliveryHtml(o) {
  if (!o || o.status !== 'ডেলিভারি সম্পন্ন') return '';
  const items = (o.items || []).filter(i => i.deliveryUrl);
  if (!items.length) return '';
  return items.map(i =>
    '<div class="delivery-box"><b>ডেলিভারি — ' + esc(i.title) + '</b>' +
    (i.deliveryNote ? '<span>' + esc(i.deliveryNote) + '</span>' : '') +
    '<a class="btn btn-cta" href="' + esc(i.deliveryUrl) + '" target="_blank" rel="noopener">ডাউনলোড করুন</a></div>'
  ).join('');
}
function showReceipt(orderNo) {
  const o = (lastProfileOrders || []).find(x => x.orderNo === orderNo)
    || (lastTrackedOrder && lastTrackedOrder.orderNo === orderNo ? lastTrackedOrder : null);
  if (!o) return;
  const subtotal = (o.total || 0) + (o.discount || 0);
  $('#receiptCard').innerHTML =
    '<button class="x-btn no-print" type="button" id="rcClose" aria-label="বন্ধ করুন"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>' +
    '<h3>' + esc(settings.siteName || 'BONGOZE STORE') + '</h3>' +
    '<p class="rc-sub">অর্ডার রসিদ · ' + esc(o.orderNo) + ' · ' + esc((o.createdAt || '').slice(0, 10)) + '</p>' +
    '<div class="receipt-lines">' +
    (o.items || []).map(i => '<div class="co-line"><span>' + esc(i.title) + ' × ' + bn(i.qty) + '</span><b>' + taka(i.price * i.qty) + '</b></div>').join('') +
    '<div class="co-line"><span>সাবটোটাল</span><b>' + taka(subtotal) + '</b></div>' +
    (o.discount ? '<div class="co-line"><span>কুপন ছাড়' + (o.couponCode ? ' (' + esc(o.couponCode) + ')' : '') + '</span><b>−' + taka(o.discount) + '</b></div>' : '') +
    '<div class="co-line grand"><span>সর্বমোট</span><b>' + taka(o.total) + '</b></div>' +
    '</div>' +
    '<p style="margin:14px 0 0;font-size:14px;color:var(--ink2)">পেমেন্ট: ' + esc(PAY_LABEL[o.method] || o.method || '—') + (o.trxId ? ' · TrxID: ' + esc(o.trxId) : '') + '<br>অবস্থা: ' + esc(o.status) + '</p>' +
    '<div class="form-actions no-print"><button class="btn btn-cta" id="rcPrint" type="button">প্রিন্ট করুন</button><button class="btn btn-line" id="rcClose2" type="button">বন্ধ করুন</button></div>';
  $('#receiptModal').classList.add('show');
  const close = () => $('#receiptModal').classList.remove('show');
  $('#rcClose').addEventListener('click', close);
  $('#rcClose2').addEventListener('click', close);
  $('#rcPrint').addEventListener('click', () => window.print());
}
$('#pageBody').addEventListener('click', e => {
  const btn = e.target.closest('[data-receipt]');
  if (btn) showReceipt(btn.dataset.receipt);
});
$('#receiptModal').addEventListener('click', e => { if (e.target === $('#receiptModal')) $('#receiptModal').classList.remove('show'); });

/* ---------- profile ---------- */
function statusClass(s) { return s === 'ডেলিভারি সম্পন্ন' ? 'done' : s === 'বাতিল' ? 'cancel' : ''; }
async function renderProfilePage() {
  if (!user || role() !== 'customer') { openAuth('login'); showPage('প্রোফাইল', '<div class="empty-state"><b>লগইন করুন</b><p>নিজের অর্ডার দেখতে প্রথমে লগইন করুন।</p></div>'); return; }
  showPage('আমার প্রোফাইল',
    '<div class="info-card"><h3>' + esc(user.name || 'কাস্টমার') + '</h3>' +
    '<div class="info-row"><b>মোবাইল</b><span>' + esc(user.phone || '') + '</span></div>' +
    '<div class="info-row"><b>ইমেইল</b><span>' + esc(user.email || '') + '</span></div>' +
    '<div class="form-actions"><button class="btn btn-line" id="pfLogout" type="button">লগআউট</button></div></div>' +
    '<div class="info-card"><h3>আমার অর্ডার</h3><div id="myOrders"><p style="color:var(--ink2)">লোড হচ্ছে...</p></div></div>');
  $('#pfLogout').addEventListener('click', logout);
  const res = await api('/api/orders', { method: 'POST', body: { action: 'mine', token: token() } });
  const box = $('#myOrders');
  if (!box) return;
  if (!res.ok) { box.innerHTML = '<p style="color:var(--red)">' + esc(res.error || 'অর্ডার লোড করা যায়নি') + '</p>'; return; }
  const orders = res.orders || [];
  if (!orders.length) { box.innerHTML = '<p style="color:var(--ink2)">এখনো কোনো অর্ডার নেই।</p>'; return; }
  lastProfileOrders = orders;
  box.innerHTML = orders.map(o =>
    '<div class="order-row"><div class="o-txt"><b>' + esc(o.orderNo) + ' · ' + taka(o.total) + '</b>' +
    '<span>' + esc((o.items || []).map(i => i.title + ' × ' + bn(i.qty)).join(', ')) + '</span><br>' +
    '<span>' + esc(PAY_LABEL[o.method] || o.method) + ' · TrxID: ' + esc(o.trxId || '') + ' · ' + esc((o.createdAt || '').slice(0, 10)) + '</span>' +
    deliveryHtml(o) + '</div>' +
    '<div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end"><span class="status-badge ' + statusClass(o.status) + '">' + esc(o.status) + '</span>' +
    '<button type="button" class="btn-sm btn-edit" data-receipt="' + esc(o.orderNo) + '">রসিদ দেখুন</button></div></div>'
  ).join('');
}

/* ---------- track order ---------- */
function renderTrackPage() {
  showPage('অর্ডার ট্র্যাক করুন',
    '<div class="info-card" style="max-width:560px"><h3>অর্ডারের অবস্থা জানুন</h3>' +
    '<p style="color:var(--ink2)">অর্ডার নম্বর (যেমন BZ1001) আর অর্ডারের সময় দেওয়া মোবাইল নম্বর দিন।</p>' +
    '<form id="trackForm" novalidate><div class="form-grid">' +
    '<div class="fld"><label for="trNo">অর্ডার নম্বর *</label><input id="trNo" type="text" placeholder="BZ1001"></div>' +
    '<div class="fld"><label for="trPhone">মোবাইল নম্বর *</label><input id="trPhone" type="tel" placeholder="01XXXXXXXXX"></div>' +
    '</div><p class="co-err" id="trErr"></p>' +
    '<div class="form-actions"><button class="btn btn-cta" type="submit">খুঁজুন</button></div></form>' +
    '<div id="trackResult" style="margin-top:16px"></div></div>');
  $('#trackForm').addEventListener('submit', async e => {
    e.preventDefault();
    const no = $('#trNo').value.trim().toUpperCase();
    const ph = normPhone($('#trPhone').value);
    const err = $('#trErr');
    if (!no) { err.textContent = 'অর্ডার নম্বর দিন'; return; }
    if (!PHONE_RE.test(ph)) { err.textContent = 'সঠিক মোবাইল নম্বর দিন'; return; }
    err.textContent = '';
    const res = await api('/api/orders', { method: 'POST', body: { action: 'track', orderNo: no, phone: ph } });
    const box = $('#trackResult');
    if (!res.ok) { box.innerHTML = '<p style="color:var(--red)">' + esc(res.error || 'অর্ডার পাওয়া যায়নি') + '</p>'; return; }
    const o = res.order;
    lastTrackedOrder = o;
    box.innerHTML = '<div class="order-row"><div class="o-txt"><b>' + esc(o.orderNo) + ' · ' + taka(o.total) + '</b>' +
      '<span>' + esc((o.items || []).map(i => i.title + ' × ' + bn(i.qty)).join(', ')) + '</span><br>' +
      '<span>' + esc(PAY_LABEL[o.method] || o.method) + ' · TrxID: ' + esc(o.trxId || '') + ' · ' + esc((o.createdAt || '').slice(0, 10)) + '</span>' +
      deliveryHtml(o) + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end"><span class="status-badge ' + statusClass(o.status) + '">' + esc(o.status) + '</span>' +
      '<button type="button" class="btn-sm btn-edit" data-receipt="' + esc(o.orderNo) + '">রসিদ দেখুন</button></div></div>';
  });
}
$('#trackBtn').addEventListener('click', () => { location.hash = '#/track'; });

/* ---------- auth ---------- */
function openAuth(tab) {
  $('#authModal').classList.add('show');
  switchAuthTab(tab || 'login');
}
function closeAuth() { $('#authModal').classList.remove('show'); }
function switchAuthTab(tab) {
  $('#tabLogin').classList.toggle('active', tab === 'login');
  $('#tabSignup').classList.toggle('active', tab === 'signup');
  $('#loginForm').hidden = tab !== 'login';
  $('#signupForm').hidden = tab !== 'signup';
  $('#loginErr').classList.remove('show');
  $('#signupErr').classList.remove('show');
}
$('#loginBtn').addEventListener('click', () => {
  if (user) location.hash = role() === 'admin' ? '#admin' : '#/profile';
  else openAuth('login');
});
$('#closeAuth').addEventListener('click', closeAuth);
$('#authModal').addEventListener('click', e => { if (e.target === $('#authModal')) closeAuth(); });
$('#tabLogin').addEventListener('click', () => switchAuthTab('login'));
$('#tabSignup').addEventListener('click', () => switchAuthTab('signup'));
function showAuthErr(id, msg) { const el = $(id); el.textContent = msg; el.classList.add('show'); }
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const idv = $('#lfId').value.trim();
  const pass = $('#lfPass').value;
  if (!idv || !pass) { showAuthErr('#loginErr', 'ইমেইল/মোবাইল নম্বর ও পাসওয়ার্ড দিন'); return; }
  const res = await api('/api/auth', { method: 'POST', body: { action: 'login', identifier: idv, password: pass } });
  if (!res.ok) { showAuthErr('#loginErr', res.error || 'লগইন করা যায়নি'); return; }
  store.set('bz_token', res.token);
  store.set('bz_role', res.role);
  user = Object.assign({}, res.user, { role: res.role });
  updateHeaderAuth();
  closeAuth();
  toast('লগইন সফল হয়েছে');
  if (res.role === 'admin') location.hash = '#admin';
  else if (location.hash === '#/profile') renderProfilePage();
});
$('#signupForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#sfName').value.trim();
  const phone = normPhone($('#sfPhone').value);
  const email = $('#sfEmail').value.trim();
  const pass = $('#sfPass').value;
  if (!name) { showAuthErr('#signupErr', 'আপনার নাম লিখুন'); return; }
  if (!PHONE_RE.test(phone)) { showAuthErr('#signupErr', 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)'); return; }
  if (!EMAIL_RE.test(email)) { showAuthErr('#signupErr', 'সঠিক ইমেইল দিন'); return; }
  if (pass.length < 6) { showAuthErr('#signupErr', 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে'); return; }
  const res = await api('/api/auth', { method: 'POST', body: { action: 'signup', name, phone, email, password: pass } });
  if (!res.ok) { showAuthErr('#signupErr', res.error || 'অ্যাকাউন্ট খোলা যায়নি'); return; }
  store.set('bz_token', res.token);
  store.set('bz_role', res.role);
  user = Object.assign({}, res.user, { role: res.role });
  updateHeaderAuth();
  closeAuth();
  toast('অ্যাকাউন্ট খোলা হয়েছে — স্বাগতম!');
});
async function logout() {
  const t = token();
  if (t) await api('/api/auth', { method: 'POST', body: { action: 'logout', token: t } });
  store.del('bz_token'); store.del('bz_role');
  user = null;
  updateHeaderAuth();
  toast('লগআউট হয়েছে');
  location.hash = '#/';
}

/* ---------- ADMIN (#admin) ---------- */
function adminApi(body) { return api('/api/admin', { method: 'POST', body }); }

async function enterAdmin() {
  $('#storeView').hidden = true;
  hidePage();
  closeDrawer();
  const view = $('#adminView');
  view.hidden = false;
  view.innerHTML = '<div class="gate-wrap"><div class="gate-card"><p style="color:var(--ink2)">লোড হচ্ছে...</p></div></div>';
  window.scrollTo(0, 0);
  const st = await adminApi({ action: 'status' });
  if (!st.ok) { view.innerHTML = '<div class="gate-wrap"><div class="gate-card"><h2>অ্যাডমিন</h2><p style="color:var(--red)">' + esc(st.error || 'সার্ভারে সংযোগ করা যায়নি') + '</p></div></div>'; return; }
  if (!st.hasAdmin) { renderAdminSetup(); return; }
  if (role() === 'admin' && token()) {
    const ok = await loadAdminData();
    if (ok) { renderAdminShell(); return; }
  }
  renderAdminLogin();
}
async function loadAdminData() {
  const res = await adminApi({ action: 'data' });
  if (!res.ok) {
    if (res.__status === 401) { renderAdminLogin(); return false; }
    toast(res.error || 'অ্যাডমিন তথ্য লোড করা যায়নি');
    return false;
  }
  adminData = res;
  return true;
}
async function refreshAdminAndStore() {
  await loadAdminData();
  await refreshStorefront();
  if (adminData) renderAdminShell();
}

function renderAdminSetup() {
  $('#adminView').innerHTML =
    '<div class="gate-wrap"><div class="gate-card">' +
    '<span class="logo-mark"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z"/><path d="M9 11.5l2 2 4-4.5"/></svg></span>' +
    '<h2>অ্যাডমিন সেটআপ</h2><p class="f-sub">প্রথমবারের মতো অ্যাডমিন অ্যাকাউন্ট তৈরি করুন। এই ইমেইল-পাসওয়ার্ড দিয়েই পরে অ্যাডমিনে ঢুকবেন — কাস্টমার অ্যাকাউন্টের ইমেইল এখানে ব্যবহার করবেন না।</p>' +
    '<form id="setupForm" novalidate><div class="form-grid"><div class="fld full"><label for="suEmail">অ্যাডমিন ইমেইল *</label><input id="suEmail" type="email" placeholder="admin@example.com"></div>' +
    '<div class="fld full"><label for="suPass">পাসওয়ার্ড *</label><input id="suPass" type="password" placeholder="কমপক্ষে ৬ অক্ষর"></div>' +
    '<div class="fld full"><label for="suPass2">পাসওয়ার্ড আবার লিখুন *</label><input id="suPass2" type="password" placeholder="পাসওয়ার্ড আবার লিখুন"></div></div>' +
    '<p class="co-err" id="suErr"></p>' +
    '<div class="form-actions"><button class="btn btn-cta" type="submit" style="flex:1;justify-content:center">অ্যাডমিন অ্যাকাউন্ট তৈরি করুন</button></div></form>' +
    '<p class="hint-note">সেটআপ শেষ হলে স্টোরের সবকিছু — প্রোডাক্ট, ব্যানার, পেমেন্ট নম্বর, সাইট সেটিংস — এখান থেকেই বদলানো যাবে।</p></div></div>';
  $('#setupForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#suEmail').value.trim();
    const pass = $('#suPass').value;
    const pass2 = $('#suPass2').value;
    const err = $('#suErr');
    if (!EMAIL_RE.test(email)) { err.textContent = 'সঠিক ইমেইল দিন'; return; }
    if (pass.length < 6) { err.textContent = 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে'; return; }
    if (pass !== pass2) { err.textContent = 'দুই পাসওয়ার্ড মিলছে না'; return; }
    err.textContent = '';
    const res = await adminApi({ action: 'setup', email, password: pass });
    if (!res.ok) { err.textContent = res.error || 'সেটআপ করা যায়নি'; return; }
    store.set('bz_token', res.token);
    store.set('bz_role', 'admin');
    user = { id: null, email, role: 'admin' };
    updateHeaderAuth();
    toast('অ্যাডমিন অ্যাকাউন্ট তৈরি হয়েছে');
    if (await loadAdminData()) renderAdminShell();
  });
}
function renderAdminLogin() {
  $('#adminView').innerHTML =
    '<div class="gate-wrap"><div class="gate-card">' +
    '<span class="logo-mark"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z"/><path d="M9 11.5l2 2 4-4.5"/></svg></span>' +
    '<h2>অ্যাডমিন লগইন</h2><p class="f-sub">স্টোর পরিচালনা করতে অ্যাডমিন অ্যাকাউন্টে লগইন করুন।</p>' +
    '<form id="adminLoginForm" novalidate><div class="form-grid"><div class="fld full"><label for="alEmail">অ্যাডমিন ইমেইল</label><input id="alEmail" type="email" placeholder="admin@example.com"></div>' +
    '<div class="fld full"><label for="alPass">পাসওয়ার্ড</label><input id="alPass" type="password" placeholder="পাসওয়ার্ড"></div></div>' +
    '<p class="co-err" id="alErr"></p>' +
    '<div class="form-actions"><button class="btn btn-cta" type="submit" style="flex:1;justify-content:center">লগইন করুন</button></div></form>' +
    '<p class="hint-note"><a href="#/">স্টোর দেখুন</a></p></div></div>';
  $('#adminLoginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#alEmail').value.trim();
    const pass = $('#alPass').value;
    const err = $('#alErr');
    if (!EMAIL_RE.test(email) || !pass) { err.textContent = 'ইমেইল ও পাসওয়ার্ড দিন'; return; }
    err.textContent = '';
    const res = await adminApi({ action: 'login', email, password: pass });
    if (!res.ok) { err.textContent = res.error || 'লগইন করা যায়নি'; return; }
    store.set('bz_token', res.token);
    store.set('bz_role', 'admin');
    user = { id: null, email, role: 'admin' };
    updateHeaderAuth();
    toast('অ্যাডমিন লগইন সফল হয়েছে');
    if (await loadAdminData()) renderAdminShell();
  });
}

const ADM_SECTIONS = [
  ['dashboard', 'ড্যাশবোর্ড'], ['products', 'প্রোডাক্ট'], ['banners', 'ব্যানার'],
  ['orders', 'অর্ডার'], ['coupons', 'কুপন'], ['reviews', 'রিভিউ'], ['customers', 'কাস্টমার'], ['payments', 'পেমেন্ট সেটিংস'], ['settings', 'সাইট সেটিংস'],
];
function renderAdminShell() {
  const d = adminData || {};
  const s = d.stats || {};
  const st = d.settings || settings;
  const view = $('#adminView');
  view.innerHTML =
    '<div class="adm-shell"><aside class="adm-side">' +
    '<div class="adm-brand"><span class="logo-mark"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l1.2 13.2a1 1 0 0 1-1 1.1H5.8a1 1 0 0 1-1-1.1L6 7z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/></svg></span><span><b>' + esc(st.siteName || 'BONGOZE STORE') + '</b><small>অ্যাডমিন প্যানেল</small></span></div>' +
    ADM_SECTIONS.map(([id, label]) => '<button type="button" class="adm-nav-btn' + (adminSec === id ? ' active' : '') + '" data-sec="' + id + '">' + esc(label) + '</button>').join('') +
    '<button type="button" class="adm-nav-btn" id="admViewStore">স্টোর দেখুন</button>' +
    '<button type="button" class="adm-nav-btn adm-logout" id="admLogout">লগআউট</button></aside>' +
    '<main class="adm-main">' +
    '<section class="adm-sec' + (adminSec === 'dashboard' ? ' show' : '') + '" id="admSec-dashboard"><h2 class="adm-h">ড্যাশবোর্ড</h2>' +
    '<div class="adm-stats">' +
    '<div class="admin-stat"><b>' + bn(s.products || 0) + '</b><span>মোট প্রোডাক্ট</span></div>' +
    '<div class="admin-stat"><b>' + bn(s.orders || 0) + '</b><span>মোট অর্ডার</span></div>' +
    '<div class="admin-stat"><b>' + taka(s.revenue || 0) + '</b><span>মোট আয় (বাতিল বাদে)</span></div>' +
    '<div class="admin-stat"><b>' + bn(s.customers || 0) + '</b><span>কাস্টমার</span></div>' +
    '<div class="admin-stat"><b>' + bn(s.banners || 0) + '</b><span>ব্যানার</span></div>' +
    '<div class="admin-stat"><b>' + bn(s.pending || 0) + '</b><span>পেন্ডিং অর্ডার</span></div>' +
    '<div class="admin-stat"><b>' + bn(s.categories || 0) + '</b><span>ক্যাটাগরি</span></div>' +
    '<div class="admin-stat"><b>' + bn(s.soldItems || 0) + '</b><span>মোট বিক্রি</span></div></div>' +
    '<div class="adm-card"><h3>সাম্প্রতিক অর্ডার</h3><div id="admRecentOrders">' + adminOrdersHtml((d.orders || []).slice(0, 8), false) + '</div></div></section>' +
    '<section class="adm-sec' + (adminSec === 'products' ? ' show' : '') + '" id="admSec-products"><div class="adm-sec-head"><h2 class="adm-h">প্রোডাক্ট</h2><button type="button" class="eb-btn" id="admAddProduct">+ নতুন প্রোডাক্ট</button></div><div class="adm-card"><div id="admProductList">' + adminProductsHtml(d.products || []) + '</div></div></section>' +
    '<section class="adm-sec' + (adminSec === 'banners' ? ' show' : '') + '" id="admSec-banners"><div class="adm-sec-head"><h2 class="adm-h">ব্যানার</h2><button type="button" class="eb-btn" id="admAddBanner">+ নতুন ব্যানার</button></div><div class="adm-card"><div id="admBannerList">' + adminBannersHtml(d.banners || []) + '</div></div></section>' +
    '<section class="adm-sec' + (adminSec === 'orders' ? ' show' : '') + '" id="admSec-orders"><h2 class="adm-h">অর্ডার</h2><div class="adm-card"><div id="admOrderList">' + adminOrdersHtml(d.orders || [], true) + '</div></div></section>' +
    '<section class="adm-sec' + (adminSec === 'coupons' ? ' show' : '') + '" id="admSec-coupons"><h2 class="adm-h">কুপন</h2>' +
    '<div class="adm-card"><h3>নতুন / এডিট কুপন</h3><form id="couponForm" novalidate><div class="form-grid">' +
    '<input id="cpId" type="hidden" value="">' +
    '<div class="fld"><label for="cpCode">কুপন কোড *</label><input id="cpCode" type="text" placeholder="যেমন: WELCOME10" style="text-transform:uppercase"><span class="hint">৩–২০ অক্ষর (A–Z, ০–৯, -)</span></div>' +
    '<div class="fld"><label for="cpType">ছাড়ের ধরন</label><select id="cpType"><option value="percent">শতাংশ (%)</option><option value="flat">ফ্ল্যাট (৳)</option></select></div>' +
    '<div class="fld"><label for="cpValue">ছাড়ের পরিমাণ *</label><input id="cpValue" type="number" min="1" step="1" placeholder="10"><span class="hint">শতাংশ হলে ১–৯০</span></div>' +
    '<div class="fld"><label for="cpMin">ন্যূনতম অর্ডার (৳)</label><input id="cpMin" type="number" min="0" step="1" placeholder="0"><span class="hint">০ মানে কোনো ন্যূনতম নেই</span></div>' +
    '<div class="fld"><label for="cpMax">ব্যবহারের সীমা</label><input id="cpMax" type="number" min="0" step="1" placeholder="0"><span class="hint">০ মানে আনলিমিটেড</span></div>' +
    '<div class="fld"><label for="cpExp">মেয়াদ (খালি রাখলে মেয়াদ নেই)</label><input id="cpExp" type="date"></div>' +
    '<div class="fld"><label for="cpActive">অবস্থা</label><select id="cpActive"><option value="1">সক্রিয়</option><option value="0">নিষ্ক্রিয়</option></select></div>' +
    '</div><p class="co-err" id="cpErr"></p><div class="form-actions"><button class="btn btn-cta" type="submit">কুপন সেভ করুন</button><button class="btn btn-line" id="cpReset" type="button">নতুন কুপন</button></div></form></div>' +
    '<div class="adm-card"><div id="admCouponList">' + adminCouponsHtml(d.coupons || []) + '</div></div></section>' +
    '<section class="adm-sec' + (adminSec === 'reviews' ? ' show' : '') + '" id="admSec-reviews"><h2 class="adm-h">কাস্টমার রিভিউ</h2><div class="adm-card"><div id="admReviewList"><p style="color:var(--ink2)">লোড হচ্ছে...</p></div></div></section>' +
    '<section class="adm-sec' + (adminSec === 'customers' ? ' show' : '') + '" id="admSec-customers"><h2 class="adm-h">কাস্টমার</h2><div class="adm-card"><div id="admCustomerList">' + adminCustomersHtml(d.customers || []) + '</div></div></section>' +
    '<section class="adm-sec' + (adminSec === 'payments' ? ' show' : '') + '" id="admSec-payments"><h2 class="adm-h">পেমেন্ট সেটিংস</h2>' +
    '<div class="adm-card"><p class="adm-note">ক্রেতারা এই নম্বরগুলোতেই টাকা পাঠাবে — নম্বর ঠিক আছে কি না যাচাই করে লিখুন।</p>' +
    '<form id="paySettingsForm" novalidate><div class="form-grid">' +
    '<div class="fld"><label for="psBkash">bKash নম্বর</label><input id="psBkash" type="tel" value="' + esc((st.pay || {}).bkash || '') + '" placeholder="01XXXXXXXXX"></div>' +
    '<div class="fld"><label for="psNagad">নগদ নম্বর</label><input id="psNagad" type="tel" value="' + esc((st.pay || {}).nagad || '') + '" placeholder="01XXXXXXXXX"></div>' +
    '<div class="fld"><label for="psRocket">রকেট নম্বর</label><input id="psRocket" type="tel" value="' + esc((st.pay || {}).rocket || '') + '" placeholder="01XXXXXXXXX"></div>' +
    '<div class="fld"><label for="psNote">পেমেন্ট নোট (ক্রেতাকে দেখাবে)</label><input id="psNote" type="text" value="' + esc((st.pay || {}).note || '') + '" placeholder="যেমন: সেন্ড মানি করুন"></div>' +
    '</div><p class="co-err" id="psErr"></p><div class="form-actions"><button class="btn btn-cta" type="submit">সেভ করুন</button></div></form></div></section>' +
    '<section class="adm-sec' + (adminSec === 'settings' ? ' show' : '') + '" id="admSec-settings"><h2 class="adm-h">সাইট সেটিংস</h2>' +
    '<div class="adm-card"><h3>সাধারণ</h3><form id="siteSettingsForm" novalidate><div class="form-grid">' +
    '<div class="fld"><label for="ssName">সাইটের নাম *</label><input id="ssName" type="text" value="' + esc(st.siteName || '') + '"></div>' +
    '<div class="fld"><label for="ssHotline">হটলাইন</label><input id="ssHotline" type="text" value="' + esc(st.hotline || '') + '"></div>' +
    '<div class="fld"><label for="ssEmail">সাপোর্ট ইমেইল</label><input id="ssEmail" type="email" value="' + esc(st.supportEmail || '') + '"></div>' +
    '<div class="fld"><label for="ssWhatsapp">WhatsApp লিংক</label><input id="ssWhatsapp" type="url" value="' + esc(st.whatsapp || '') + '" placeholder="https://wa.me/8801XXXXXXXXX"></div>' +
    '<div class="fld"><label for="ssLogo">লোগো ছবির লিংক</label><input id="ssLogo" type="url" value="' + esc(st.logoUrl || '') + '" placeholder="https://.../logo.png"><span class="hint">ছবির লিংক দিন — আপলোড নয়। খালি রাখলে আগের আইকন দেখাবে।</span></div>' +
    '<div class="fld"><label for="ssFavicon">ফেভিকন ছবির লিংক</label><input id="ssFavicon" type="url" value="' + esc(st.faviconUrl || '') + '" placeholder="https://.../favicon.png"><span class="hint">খালি রাখলে লোগোর ছবিটাই ফেভিকন হবে।</span></div>' +
    '<div class="fld full"><label for="ssTagline">ট্যাগলাইন</label><input id="ssTagline" type="text" value="' + esc(st.tagline || '') + '"></div>' +
    '<div class="fld full"><label for="ssMarquee">উপরের স্ক্রলিং ব্যানার (প্রতি লাইনে একটি)</label><textarea id="ssMarquee" rows="4">' + esc((st.marquee || []).join('\n')) + '</textarea></div>' +
    '<div class="fld full"><label for="ssFaq">সাধারণ জিজ্ঞাসা (প্রতি লাইনে: প্রশ্ন || উত্তর)</label><textarea id="ssFaq" rows="6">' + esc((st.faq || []).map(f => f.q + ' || ' + f.a).join('\n')) + '</textarea><span class="hint">প্রশ্ন আর উত্তর "||" দিয়ে আলাদা করুন। খালি রাখলে আগের প্রশ্নগুলোই দেখাবে।</span></div>' +
    '<div class="fld"><label for="ssGa">Google Analytics ID</label><input id="ssGa" type="text" value="' + esc((st.tracking || {}).gaId || '') + '" placeholder="G-XXXXXXXXXX"></div>' +
    '<div class="fld"><label for="ssFb">Facebook Pixel ID</label><input id="ssFb" type="text" value="' + esc((st.tracking || {}).fbPixelId || '') + '" placeholder="1234567890"></div>' +
    '</div><p class="co-err" id="ssErr"></p><div class="form-actions"><button class="btn btn-cta" type="submit">সেভ করুন</button></div></form></div>' +
    '<div class="adm-card"><h3>অ্যাডমিন ইমেইল বদলান</h3><form id="adminEmailForm" novalidate><div class="form-grid">' +
    '<div class="fld"><label for="ssAdminEmail">নতুন অ্যাডমিন ইমেইল *</label><input id="ssAdminEmail" type="email" placeholder="new-admin@example.com"></div>' +
    '<div class="fld"><label for="ssAdminPass">বর্তমান পাসওয়ার্ড *</label><input id="ssAdminPass" type="password" placeholder="বর্তমান পাসওয়ার্ড"></div>' +
    '</div><p class="co-err" id="aeErr"></p><div class="form-actions"><button class="btn btn-cta" type="submit">ইমেইল বদলান</button></div></form></div>' +
    '<div class="adm-card"><h3>পাসওয়ার্ড বদলান</h3><form id="adminPassForm" novalidate><div class="form-grid">' +
    '<div class="fld"><label for="apCurrent">বর্তমান পাসওয়ার্ড *</label><input id="apCurrent" type="password"></div>' +
    '<div class="fld"><label for="apNew">নতুন পাসওয়ার্ড *</label><input id="apNew" type="password" placeholder="কমপক্ষে ৬ অক্ষর"></div>' +
    '</div><p class="co-err" id="apErr"></p><div class="form-actions"><button class="btn btn-cta" type="submit">পাসওয়ার্ড বদলান</button></div></form></div></section>' +
    '</main></div>' +
    productModalHtml() + bannerModalHtml();

  $$('#adminView .adm-nav-btn[data-sec]').forEach(b => b.addEventListener('click', () => {
    adminSec = b.dataset.sec;
    $$('#adminView .adm-nav-btn[data-sec]').forEach(x => x.classList.toggle('active', x === b));
    $$('#adminView .adm-sec').forEach(s2 => s2.classList.toggle('show', s2.id === 'admSec-' + adminSec));
  }));
  $('#admViewStore').addEventListener('click', () => { location.hash = '#/'; });
  $('#admLogout').addEventListener('click', async () => {
    await logout();
    location.hash = '#/';
  });
  $('#admAddProduct').addEventListener('click', () => openProductModal(null));
  $('#admAddBanner').addEventListener('click', () => openBannerModal(null));
  bindAdminLists();
  bindAdminForms();
  bindEditorModals();
  loadAdminReviews();
}
function adminReviewsHtml(list) {
  if (!list.length) return '<p style="color:var(--ink2)">এখনো কোনো রিভিউ নেই — কাস্টমার রিভিউ দিলে এখানে দেখা যাবে।</p>';
  return list.map(r =>
    '<div class="adm-row"><div class="ar-txt"><b>' + esc(r.productTitle || '') + ' — ' + esc(r.name) + '</b><span>' + starsRow(r.rating) + ' · ' + esc((r.createdAt || '').slice(0, 10)) + '</span>' +
    (r.comment ? '<span style="display:block;margin-top:4px">' + esc(r.comment) + '</span>' : '') + '</div>' +
    '<button type="button" class="btn-sm btn-del" data-del-review="' + r.id + '">মুছুন</button></div>'
  ).join('');
}
async function loadAdminReviews() {
  const box = $('#admReviewList');
  if (!box) return;
  const res = await adminApi({ action: 'reviews' });
  if (!res.ok) { box.innerHTML = '<p style="color:var(--red)">রিভিউ লোড করা যায়নি</p>'; return; }
  box.innerHTML = adminReviewsHtml(res.reviews || []);
  $$('#admReviewList [data-del-review]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirmDlg('এই রিভিউটি মুছে ফেলবেন?')) return;
    const r2 = await adminApi({ action: 'deleteReview', id: +b.dataset.delReview });
    if (!r2.ok) { toast(r2.error || 'মোছা যায়নি'); return; }
    toast('রিভিউ মোছা হয়েছে');
    await refreshAdminAndStore();
  }));
}
function adminCouponsHtml(list) {
  if (!list.length) return '<p style="color:var(--ink2)">এখনো কোনো কুপন নেই — উপরের ফর্ম থেকে প্রথম কুপনটি বানান।</p>';
  return list.map(c =>
    '<div class="adm-row"><div class="ar-txt"><b>' + esc(c.code) + '</b><span>' +
    (c.type === 'flat' ? taka(c.value) + ' ফ্ল্যাট ছাড়' : bn(c.value) + '% ছাড়') +
    (c.minTotal ? ' · ন্যূনতম ' + taka(c.minTotal) : '') +
    ' · ব্যবহৃত: ' + bn(c.usedCount || 0) + (c.maxUses ? '/' + bn(c.maxUses) : '') +
    (c.expiresAt ? ' · মেয়াদ: ' + esc(c.expiresAt) : ' · মেয়াদ নেই') +
    (c.active ? '' : ' · নিষ্ক্রিয়') + '</span></div>' +
    '<button type="button" class="btn-sm btn-edit" data-edit-coupon="' + c.id + '">এডিট</button>' +
    '<button type="button" class="btn-sm btn-del" data-del-coupon="' + c.id + '">মুছুন</button></div>'
  ).join('');
}
function adminProductsHtml(list) {
  if (!list.length) return '<p style="color:var(--ink2)">এখনো কোনো প্রোডাক্ট নেই — "নতুন প্রোডাক্ট" চাপ দিয়ে প্রথমটি যোগ করুন।</p>';
  return list.map(p =>
    '<div class="adm-row">' + (p.cover ? '<img src="' + esc(p.cover) + '" alt="">' : '') +
    '<div class="ar-txt"><b>' + esc(p.title) + '</b><span>' + esc(CAT_BN[p.category] || p.category) + (p.creator ? ' · ' + esc(p.creator) : '') + ' · স্টক: ' + (p.stock === -1 ? 'আনলিমিটেড' : bn(p.stock)) + ' · বিক্রি: ' + bn(p.sold || 0) + (p.active ? '' : ' · নিষ্ক্রিয়') + '</span></div>' +
    '<span class="ar-price">' + taka(p.price) + '</span>' +
    '<button type="button" class="btn-sm btn-edit" data-edit-product="' + p.id + '">এডিট</button>' +
    '<button type="button" class="btn-sm btn-del" data-del-product="' + p.id + '">মুছুন</button></div>'
  ).join('');
}
function adminBannersHtml(list) {
  if (!list.length) return '<p style="color:var(--ink2)">এখনো কোনো ব্যানার নেই — "নতুন ব্যানার" চাপ দিয়ে প্রথমটি যোগ করুন। ব্যানার না থাকলে স্টোরে সাধারণ হিরো দেখাবে।</p>';
  return list.map(b =>
    '<div class="adm-row">' + (b.bgImage ? '<img src="' + esc(b.bgImage) + '" alt="">' : '') +
    '<div class="ar-txt"><b>' + esc(b.title) + '</b><span>' + esc(b.tag || '') + ' · কার্ড: ' + bn((b.cards || []).length) + 'টি' + (b.active ? '' : ' · নিষ্ক্রিয়') + '</span></div>' +
    (b.price != null ? '<span class="ar-price">' + taka(b.price) + '</span>' : '') +
    '<button type="button" class="btn-sm btn-edit" data-edit-banner="' + b.id + '">এডিট</button>' +
    '<button type="button" class="btn-sm btn-del" data-del-banner="' + b.id + '">মুছুন</button></div>'
  ).join('');
}
function adminOrdersHtml(list, withSelect) {
  if (!list.length) return '<p style="color:var(--ink2)">এখনো কোনো অর্ডার নেই।</p>';
  return list.map(o =>
    '<div class="order-row"><div class="o-txt"><b>' + esc(o.orderNo) + ' · ' + taka(o.total) + '</b>' +
    '<span>' + esc(o.customerName || '') + ' · ' + esc(o.phone || '') + ' · ' + esc(PAY_LABEL[o.method] || o.method) + ' · TrxID: ' + esc(o.trxId || '') + (o.discount ? ' · কুপন ' + esc(o.couponCode || '') + ' (−' + taka(o.discount) + ')' : '') + '</span><br>' +
    '<span>' + esc((o.items || []).map(i => i.title + ' × ' + bn(i.qty)).join(', ')) + ' · ' + esc((o.createdAt || '').slice(0, 10)) + '</span></div>' +
    (withSelect
      ? '<select class="status-sel" data-order-status="' + o.id + '" data-prev="' + esc(o.status) + '">' +
        ['পেন্ডিং', 'ডেলিভারি সম্পন্ন', 'বাতিল'].map(s2 => '<option' + (o.status === s2 ? ' selected' : '') + '>' + s2 + '</option>').join('') + '</select>'
      : '<span class="status-badge ' + statusClass(o.status) + '">' + esc(o.status) + '</span>') +
    '</div>'
  ).join('');
}
function adminCustomersHtml(list) {
  if (!list.length) return '<p style="color:var(--ink2)">এখনো কোনো কাস্টমার নেই।</p>';
  return list.map(c =>
    '<div class="adm-row"><div class="ar-txt"><b>' + esc(c.name) + '</b><span>' + esc(c.phone) + ' · ' + esc(c.email) + ' · ' + esc((c.createdAt || '').slice(0, 10)) + '</span></div></div>'
  ).join('');
}
function bindAdminLists() {
  $$('#adminView [data-edit-product]').forEach(b => b.addEventListener('click', () => {
    const p = (adminData.products || []).find(x => x.id === +b.dataset.editProduct);
    openProductModal(p || null);
  }));
  $$('#adminView [data-del-product]').forEach(b => b.addEventListener('click', async () => {
    const p = (adminData.products || []).find(x => x.id === +b.dataset.delProduct);
    if (!await confirmDlg('"' + (p ? p.title : '') + '" প্রোডাক্টটি মুছে ফেলবেন?')) return;
    const res = await adminApi({ action: 'deleteProduct', id: +b.dataset.delProduct });
    if (!res.ok) { toast(res.error || 'মোছা যায়নি'); return; }
    toast('প্রোডাক্ট মোছা হয়েছে');
    await refreshAdminAndStore();
  }));
  $$('#adminView [data-edit-banner]').forEach(b => b.addEventListener('click', () => {
    const bn2 = (adminData.banners || []).find(x => x.id === +b.dataset.editBanner);
    openBannerModal(bn2 || null);
  }));
  $$('#adminView [data-edit-coupon]').forEach(b => b.addEventListener('click', () => {
    const c = (adminData.coupons || []).find(x => x.id === +b.dataset.editCoupon);
    if (!c) return;
    $('#cpId').value = c.id;
    $('#cpCode').value = c.code;
    $('#cpType').value = c.type || 'percent';
    $('#cpValue').value = c.value;
    $('#cpMin').value = c.minTotal || 0;
    $('#cpMax').value = c.maxUses || 0;
    $('#cpExp').value = c.expiresAt || '';
    $('#cpActive').value = c.active ? '1' : '0';
    $('#admSec-coupons').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  $$('#adminView [data-del-coupon]').forEach(b => b.addEventListener('click', async () => {
    const c = (adminData.coupons || []).find(x => x.id === +b.dataset.delCoupon);
    if (!await confirmDlg('"' + (c ? c.code : '') + '" কুপনটি মুছে ফেলবেন?')) return;
    const res = await adminApi({ action: 'deleteCoupon', id: +b.dataset.delCoupon });
    if (!res.ok) { toast(res.error || 'মোছা যায়নি'); return; }
    toast('কুপন মোছা হয়েছে');
    await refreshAdminAndStore();
  }));
  $$('#adminView [data-del-banner]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirmDlg('এই ব্যানারটি মুছে ফেলবেন?')) return;
    const res = await adminApi({ action: 'deleteBanner', id: +b.dataset.delBanner });
    if (!res.ok) { toast(res.error || 'মোছা যায়নি'); return; }
    toast('ব্যানার মোছা হয়েছে');
    await refreshAdminAndStore();
  }));
  $$('#adminView [data-order-status]').forEach(sel => sel.addEventListener('change', async () => {
    const id = +sel.dataset.orderStatus;
    const prev = sel.dataset.prev;
    const next = sel.value;
    if (next === 'বাতিল' && prev !== 'বাতিল') {
      if (!await confirmDlg('এই অর্ডারটি বাতিল করবেন? স্টক ফেরত দেওয়া হবে।')) { sel.value = prev; return; }
    }
    const res = await adminApi({ action: 'setOrderStatus', id, status: next });
    if (!res.ok) { toast(res.error || 'অবস্থা বদলানো যায়নি'); sel.value = prev; return; }
    toast('অর্ডারের অবস্থা বদলানো হয়েছে');
    await refreshAdminAndStore();
  }));
}
function bindAdminForms() {
  $('#paySettingsForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#psErr');
    const vals = { bkash: normPhone($('#psBkash').value), nagad: normPhone($('#psNagad').value), rocket: normPhone($('#psRocket').value), note: $('#psNote').value.trim() };
    for (const k of ['bkash', 'nagad', 'rocket']) {
      if (vals[k] && !PHONE_RE.test(vals[k])) { err.textContent = PAY_LABEL[k] + ' নম্বরটি সঠিক নয়'; return; }
    }
    err.textContent = '';
    const res = await adminApi({ action: 'savePayment', bkash: vals.bkash, nagad: vals.nagad, rocket: vals.rocket, note: vals.note });
    if (!res.ok) { err.textContent = res.error || 'সেভ করা যায়নি'; return; }
    toast('পেমেন্ট সেটিংস সেভ হয়েছে');
    await refreshAdminAndStore();
  });
  $('#siteSettingsForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#ssErr');
    const siteName = $('#ssName').value.trim();
    if (!siteName) { err.textContent = 'সাইটের নাম দিন'; return; }
    const email = $('#ssEmail').value.trim();
    if (email && !EMAIL_RE.test(email)) { err.textContent = 'সঠিক সাপোর্ট ইমেইল দিন'; return; }
    err.textContent = '';
    const faq = $('#ssFaq').value.split('\n').map(x => x.trim()).filter(Boolean).map(line => {
      const i = line.indexOf('||');
      if (i === -1) return null;
      return { q: line.slice(0, i).trim(), a: line.slice(i + 2).trim() };
    }).filter(f => f && f.q && f.a);
    const res = await adminApi({ action: 'saveSettings', siteName, tagline: $('#ssTagline').value.trim(), hotline: $('#ssHotline').value.trim(), supportEmail: email, whatsapp: $('#ssWhatsapp').value.trim(), logoUrl: $('#ssLogo').value.trim(), faviconUrl: $('#ssFavicon').value.trim(), marquee: $('#ssMarquee').value.split('\n').map(x => x.trim()).filter(Boolean), faq, tracking: { gaId: $('#ssGa').value.trim(), fbPixelId: $('#ssFb').value.trim() } });
    if (!res.ok) { err.textContent = res.error || 'সেভ করা যায়নি'; return; }
    toast('সাইট সেটিংস সেভ হয়েছে');
    await refreshAdminAndStore();
  });
  $('#couponForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#cpErr');
    const id = $('#cpId').value ? +$('#cpId').value : undefined;
    const value = +$('#cpValue').value;
    if (!$('#cpCode').value.trim()) { err.textContent = 'কুপন কোড দিন'; return; }
    if (!Number.isInteger(value) || value < 1) { err.textContent = 'সঠিক ছাড়ের পরিমাণ দিন'; return; }
    err.textContent = '';
    const res = await adminApi({ action: 'saveCoupon', id, code: $('#cpCode').value.trim(), type: $('#cpType').value, value, minTotal: +$('#cpMin').value || 0, maxUses: +$('#cpMax').value || 0, expiresAt: $('#cpExp').value || '', active: $('#cpActive').value === '1' });
    if (!res.ok) { err.textContent = res.error || 'সেভ করা যায়নি'; return; }
    toast('কুপন সেভ হয়েছে');
    await refreshAdminAndStore();
  });
  $('#cpReset').addEventListener('click', () => {
    $('#cpId').value = '';
    $('#couponForm').reset();
    $('#cpErr').textContent = '';
  });
  $('#adminEmailForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#aeErr');
    const email = $('#ssAdminEmail').value.trim();
    const pass = $('#ssAdminPass').value;
    if (!EMAIL_RE.test(email)) { err.textContent = 'সঠিক নতুন ইমেইল দিন'; return; }
    if (!pass) { err.textContent = 'বর্তমান পাসওয়ার্ড দিন'; return; }
    err.textContent = '';
    const res = await adminApi({ action: 'changeEmail', email, password: pass });
    if (!res.ok) { err.textContent = res.error || 'ইমেইল বদলানো যায়নি'; return; }
    toast('অ্যাডমিন ইমেইল বদলানো হয়েছে');
    $('#ssAdminEmail').value = ''; $('#ssAdminPass').value = '';
  });
  $('#adminPassForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#apErr');
    const cur = $('#apCurrent').value;
    const nw = $('#apNew').value;
    if (!cur) { err.textContent = 'বর্তমান পাসওয়ার্ড দিন'; return; }
    if (nw.length < 6) { err.textContent = 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে'; return; }
    err.textContent = '';
    const res = await adminApi({ action: 'changePassword', currentPassword: cur, newPassword: nw });
    if (!res.ok) { err.textContent = res.error || 'পাসওয়ার্ড বদলানো যায়নি'; return; }
    toast('পাসওয়ার্ড বদলানো হয়েছে');
    $('#apCurrent').value = ''; $('#apNew').value = '';
  });
}

/* ---------- admin editor modals ---------- */
function productModalHtml() {
  return '<div class="modal" id="productModal" role="dialog" aria-modal="true"><div class="modal-card">' +
    '<button class="x-btn" type="button" data-close-modal="productModal" aria-label="বন্ধ করুন"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>' +
    '<h3 id="pfTitle2">নতুন প্রোডাক্ট</h3><p class="f-sub">ছবি শুধু লিংক দিয়ে যোগ করা যাবে — কোনো আপলোড নেই।</p>' +
    '<form id="productForm" novalidate><input type="hidden" id="pfEditId"><div class="form-grid">' +
    '<div class="fld full"><label for="pfTitle">প্রোডাক্টের নাম *</label><input id="pfTitle" type="text"></div>' +
    '<div class="fld"><label for="pfBy">ক্রিয়েটর / মেকার</label><input id="pfBy" type="text"></div>' +
    '<div class="fld"><label for="pfCat">ক্যাটাগরি *</label><select id="pfCat">' + CATS.map(c => '<option value="' + c.id + '">' + esc(c.bn) + '</option>').join('') + '</select></div>' +
    '<div class="fld"><label for="pfPrice">বর্তমান দাম (৳) *</label><input id="pfPrice" type="number" min="1" step="1" placeholder="990"></div>' +
    '<div class="fld"><label for="pfOld">আগের দাম (৳)</label><input id="pfOld" type="number" min="0" step="1" placeholder="1800"><span class="hint">আগের দাম বেশি হলে ছাড়ের ব্যাজ অটো দেখাবে</span></div>' +
    '<div class="fld"><label for="pfStock">স্টক</label><input id="pfStock" type="number" step="1" placeholder="-1 = আনলিমিটেড"><span class="hint">খালি বা -1 মানে আনলিমিটেড</span></div>' +
    '<div class="fld"><label for="pfFormat">ফরম্যাট</label><input id="pfFormat" type="text" placeholder="যেমন: PDF · 120 পৃষ্ঠা"></div>' +
    '<div class="fld full"><label for="pfChips">চিপস (কমা দিয়ে আলাদা করুন)</label><input id="pfChips" type="text" placeholder="যেমন: বাংলা, PDF, লাইফটাইম"></div>' +
    '<div class="fld full"><label for="pfDesc">বিবরণ</label><textarea id="pfDesc" rows="3"></textarea></div>' +
    '<div class="fld full"><label for="pfImgUrl">কভার ছবির লিংক</label><input id="pfImgUrl" type="url" placeholder="https://..."><span class="hint">লিংক দিয়েই ছবি আসবে — আপলোড করা যাবে না</span></div>' +
    '<div class="fld"><label for="pfPdfUrl">নমুনা PDF লিংক</label><input id="pfPdfUrl" type="url" placeholder="https://..."></div>' +
    '<div class="fld"><label for="pfPdfName">নমুনার নাম</label><input id="pfPdfName" type="text" placeholder="যেমন: প্রথম ২ অধ্যায়"></div>' +
    '<div class="fld full"><label for="pfDeliveryUrl">ডেলিভারি লিংক (ডাউনলোড)</label><input id="pfDeliveryUrl" type="url" placeholder="https://..."><span class="hint">অর্ডার "ডেলিভারি সম্পন্ন" হলে ক্রেতা তার অ্যাকাউন্টে এই লিংকটি দেখতে পাবে — লিংক দিয়েই দিতে হবে, আপলোড নয়</span></div>' +
    '<div class="fld full"><label for="pfDeliveryNote">ডেলিভারি নোট</label><input id="pfDeliveryNote" type="text" placeholder="যেমন: ডাউনলোড করে ZIP খুলে পড়ুন"><span class="hint">ডাউনলোড লিংকের সঙ্গে ক্রেতাকে দেখাবে</span></div>' +
    '<div class="fld"><label for="pfActive">অবস্থা</label><select id="pfActive"><option value="1">সক্রিয় (স্টোরে দেখাবে)</option><option value="0">নিষ্ক্রিয় (লুকানো)</option></select></div>' +
    '</div><p class="co-err" id="pfErr"></p>' +
    '<div class="form-actions"><button class="btn btn-cta" type="submit">সেভ করুন</button><button class="btn btn-line" type="button" data-close-modal="productModal">বাতিল</button></div></form></div></div>';
}
function bannerModalHtml() {
  const prodOpts = (adminData.products || []).map(p => '<option value="' + p.id + '">' + esc(p.title) + '</option>').join('');
  return '<div class="modal" id="bannerModal" role="dialog" aria-modal="true"><div class="modal-card">' +
    '<button class="x-btn" type="button" data-close-modal="bannerModal" aria-label="বন্ধ করুন"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>' +
    '<h3 id="bfTitle2">নতুন ব্যানার</h3><p class="f-sub">হিরো স্লাইডারে দেখাবে। ভাসমান কার্ডে শুধু ছবি থাকবে — কোনো লেখা নয়।</p>' +
    '<form id="bannerForm" novalidate><input type="hidden" id="bfEditId"><div class="form-grid">' +
    '<div class="fld"><label for="bfTag">ট্যাগ</label><input id="bfTag" type="text" placeholder="যেমন: সীমিত অফার"></div>' +
    '<div class="fld"><label for="bfTitle">শিরোনাম *</label><input id="bfTitle" type="text"></div>' +
    '<div class="fld full"><label for="bfSub">সাবটাইটেল</label><input id="bfSub" type="text"></div>' +
    '<div class="fld"><label for="bfPrice">দাম (৳)</label><input id="bfPrice" type="number" min="0" step="1"></div>' +
    '<div class="fld"><label for="bfOld">আগের দাম (৳)</label><input id="bfOld" type="number" min="0" step="1"></div>' +
    '<div class="fld"><label for="bfBtn">বোতামের লেখা</label><input id="bfBtn" type="text" placeholder="এখনই কিনুন"></div>' +
    '<div class="fld"><label for="bfLink">বোতামের লিংক</label><input id="bfLink" type="text" placeholder="https://... বা #/product/1"></div>' +
    '<div class="fld"><label for="bfBtn2">দ্বিতীয় বোতামের লেখা</label><input id="bfBtn2" type="text"></div>' +
    '<div class="fld"><label for="bfLink2">দ্বিতীয় বোতামের লিংক</label><input id="bfLink2" type="text"></div>' +
    '<div class="fld full"><label for="bfImgUrl">ব্যাকগ্রাউন্ড ছবির লিংক</label><input id="bfImgUrl" type="url" placeholder="https://..."><span class="hint">লিংক দিয়েই ছবি আসবে — আপলোড করা যাবে না</span></div>' +
    '<div class="fld"><label for="bfCard1">ভাসমান কার্ড ১ (ছবির লিংক)</label><input id="bfCard1" type="url" placeholder="https://..."><span class="hint">ঠিক 500 × 500 px ছবি ব্যবহার করুন</span></div>' +
    '<div class="fld"><label for="bfCard2">ভাসমান কার্ড ২ (ছবির লিংক)</label><input id="bfCard2" type="url" placeholder="https://..."><span class="hint">ঠিক 500 × 500 px ছবি ব্যবহার করুন</span></div>' +
    '<div class="fld"><label for="bfCard3">ভাসমান কার্ড ৩ (ছবির লিংক)</label><input id="bfCard3" type="url" placeholder="https://..."><span class="hint">ঠিক 500 × 500 px ছবি ব্যবহার করুন</span></div>' +
    '<div class="fld"><label for="bfProduct">লিংক করা প্রোডাক্ট</label><select id="bfProduct"><option value="">— কোনোটিই নয় —</option>' + prodOpts + '</select></div>' +
    '<div class="fld"><label for="bfActive">অবস্থা</label><select id="bfActive"><option value="1">সক্রিয়</option><option value="0">নিষ্ক্রিয়</option></select></div>' +
    '</div><p class="co-err" id="bfErr"></p>' +
    '<div class="form-actions"><button class="btn btn-cta" type="submit">সেভ করুন</button><button class="btn btn-line" type="button" data-close-modal="bannerModal">বাতিল</button></div></form></div></div>';
}
function openProductModal(p) {
  $('#pfTitle2').textContent = p ? 'প্রোডাক্ট এডিট করুন' : 'নতুন প্রোডাক্ট';
  $('#pfEditId').value = p ? p.id : '';
  $('#pfTitle').value = p ? p.title : '';
  $('#pfBy').value = p ? p.creator || '' : '';
  $('#pfCat').value = p ? p.category : 'ebook';
  $('#pfPrice').value = p ? p.price : '';
  $('#pfOld').value = p && p.oldPrice ? p.oldPrice : '';
  $('#pfStock').value = p ? p.stock : '';
  $('#pfFormat').value = p ? p.format || '' : '';
  $('#pfChips').value = p ? (p.chips || []).join(', ') : '';
  $('#pfDesc').value = p ? p.description || '' : '';
  $('#pfImgUrl').value = p ? p.cover || '' : '';
  $('#pfPdfUrl').value = p ? p.sampleUrl || '' : '';
  $('#pfPdfName').value = p ? p.sampleName || '' : '';
  $('#pfDeliveryUrl').value = p ? p.deliveryUrl || '' : '';
  $('#pfDeliveryNote').value = p ? p.deliveryNote || '' : '';
  $('#pfActive').value = p ? String(p.active ? 1 : 0) : '1';
  $('#pfErr').textContent = '';
  $('#productModal').classList.add('show');
}
function openBannerModal(b) {
  $('#bfTitle2').textContent = b ? 'ব্যানার এডিট করুন' : 'নতুন ব্যানার';
  $('#bfEditId').value = b ? b.id : '';
  $('#bfTag').value = b ? b.tag || '' : '';
  $('#bfTitle').value = b ? b.title : '';
  $('#bfSub').value = b ? b.sub || '' : '';
  $('#bfPrice').value = b && b.price != null ? b.price : '';
  $('#bfOld').value = b && b.oldPrice != null ? b.oldPrice : '';
  $('#bfBtn').value = b ? b.btnText || '' : '';
  $('#bfLink').value = b ? b.btnLink || '' : '';
  $('#bfBtn2').value = b ? b.btn2Text || '' : '';
  $('#bfLink2').value = b ? b.btn2Link || '' : '';
  $('#bfImgUrl').value = b ? b.bgImage || '' : '';
  const cards = b ? b.cards || [] : [];
  $('#bfCard1').value = cards[0] || '';
  $('#bfCard2').value = cards[1] || '';
  $('#bfCard3').value = cards[2] || '';
  $('#bfProduct').value = b && b.productId ? String(b.productId) : '';
  $('#bfActive').value = b ? String(b.active ? 1 : 0) : '1';
  $('#bfErr').textContent = '';
  $('#bannerModal').classList.add('show');
}
function bindEditorModals() {
  $$('#adminView [data-close-modal]').forEach(b => b.addEventListener('click', () => $('#' + b.dataset.closeModal).classList.remove('show')));
  $('#productForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#pfErr');
    const title = $('#pfTitle').value.trim();
    const price = parseInt($('#pfPrice').value, 10);
    const oldPrice = $('#pfOld').value === '' ? 0 : parseInt($('#pfOld').value, 10);
    const stockRaw = $('#pfStock').value.trim();
    const stock = stockRaw === '' ? -1 : parseInt(stockRaw, 10);
    if (!title) { err.textContent = 'প্রোডাক্টের নাম দিন'; return; }
    if (!(price >= 1)) { err.textContent = 'দাম ১ টাকা বা তার বেশি হতে হবে'; return; }
    if (isNaN(oldPrice) || oldPrice < 0) { err.textContent = 'আগের দাম সঠিক নয়'; return; }
    if (isNaN(stock)) { err.textContent = 'স্টক সঠিক নয়'; return; }
    err.textContent = '';
    const body = {
      action: 'saveProduct',
      title, creator: $('#pfBy').value.trim(), category: $('#pfCat').value,
      price, oldPrice, stock,
      chips: $('#pfChips').value.split(',').map(x => x.trim()).filter(Boolean),
      format: $('#pfFormat').value.trim(), description: $('#pfDesc').value.trim(),
      cover: $('#pfImgUrl').value.trim(), sampleUrl: $('#pfPdfUrl').value.trim(),
      sampleName: $('#pfPdfName').value.trim(), deliveryUrl: $('#pfDeliveryUrl').value.trim(),
      deliveryNote: $('#pfDeliveryNote').value.trim(), active: +$('#pfActive').value,
    };
    if ($('#pfEditId').value) body.id = +$('#pfEditId').value;
    const res = await adminApi(body);
    if (!res.ok) { err.textContent = res.error || 'সেভ করা যায়নি'; return; }
    $('#productModal').classList.remove('show');
    toast('প্রোডাক্ট সেভ হয়েছে');
    await refreshAdminAndStore();
  });
  $('#bannerForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#bfErr');
    const title = $('#bfTitle').value.trim();
    if (!title) { err.textContent = 'ব্যানারের শিরোনাম দিন'; return; }
    const cards = [$('#bfCard1').value.trim(), $('#bfCard2').value.trim(), $('#bfCard3').value.trim()].filter(Boolean);
    if (cards.length > 3) { err.textContent = 'সর্বোচ্চ ৩টি কার্ডের ছবি দেওয়া যাবে'; return; }
    err.textContent = '';
    const body = {
      action: 'saveBanner',
      tag: $('#bfTag').value.trim(), title, sub: $('#bfSub').value.trim(),
      price: $('#bfPrice').value === '' ? null : parseInt($('#bfPrice').value, 10),
      oldPrice: $('#bfOld').value === '' ? null : parseInt($('#bfOld').value, 10),
      bgImage: $('#bfImgUrl').value.trim(),
      btnText: $('#bfBtn').value.trim(), btnLink: $('#bfLink').value.trim(),
      btn2Text: $('#bfBtn2').value.trim(), btn2Link: $('#bfLink2').value.trim(),
      cards, productId: $('#bfProduct').value ? +$('#bfProduct').value : null,
      active: +$('#bfActive').value, sort: 0,
    };
    if ($('#bfEditId').value) body.id = +$('#bfEditId').value;
    const res = await adminApi(body);
    if (!res.ok) { err.textContent = res.error || 'সেভ করা যায়নি'; return; }
    $('#bannerModal').classList.remove('show');
    toast('ব্যানার সেভ হয়েছে');
    await refreshAdminAndStore();
  });
}

/* ---------- boot ---------- */
(async function boot() {
  updateCounts();
  updateHeaderAuth();
  renderDrawer();
  renderFaq(); // default questions immediately; refreshStorefront re-renders from settings
  await refreshStorefront();
  // restore session if a token exists
  const t = token();
  if (t) {
    const res = await api('/api/auth', { method: 'POST', body: { action: 'session', token: t } });
    if (res.ok && res.session) {
      user = Object.assign({}, res.session.user, { role: res.session.role });
      store.set('bz_role', res.session.role);
    } else {
      store.del('bz_token'); store.del('bz_role');
      user = null;
    }
    updateHeaderAuth();
  }
  route();
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeAuth(); closeDrawer(); closeChat(); $('#confirmModal').classList.remove('show'); $('#receiptModal').classList.remove('show'); }
  });
})();
