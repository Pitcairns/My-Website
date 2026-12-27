import { cases, accuracy } from './knn-data.js';
import { EN } from './en.js';

const root = document.documentElement, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion:reduce)'), phone = matchMedia('(max-width:799px)');
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

/* ---- language: German is in the HTML, English in en.js */
const DE = {};
for (const el of $$('[data-i]')) DE[el.dataset.i] ??= el.innerHTML;
for (const el of $$('[data-alt]')) DE[el.dataset.alt] = el.alt;
Object.assign(DE, { toHarbour: 'Hafen in 3D', copied: 'Kopiert', mapLabel: $('#map').getAttribute('aria-label'), votes: (a, b, w) => `${a} von ${b} stimmen für ${w}` });
let lang = 'de', view = 'hafen';
const say = k => (lang === 'en' ? EN[k] : DE[k]) ?? DE[k];
function setLang(l) {
  lang = l; root.lang = l; store.set('lang', l);
  for (const el of $$('[data-i]')) el.innerHTML = say(el.dataset.i);
  for (const el of $$('[data-alt]')) el.alt = say(el.dataset.alt);
  const b = $('#lang'); b.textContent = l === 'de' ? 'EN' : 'DE'; b.lang = l === 'de' ? 'en' : 'de';
  b.setAttribute('aria-label', l === 'de' ? 'EN, switch to English' : 'DE, auf Deutsch wechseln');
  $('#map').setAttribute('aria-label', say('mapLabel'));
  $('#view').dataset.i = view === 'list' ? 'toHarbour' : 'toList'; $('#view').innerHTML = say($('#view').dataset.i);
  vote();
}
$('#lang').onclick = () => setLang(lang === 'de' ? 'en' : 'de');

/* ---- the 3D harbour loads after the text, and only where it makes sense */
let opener = null, harbour = null, loading = null, onScreen = true;
const refocus = () => opener?.isConnected && opener.focus({ preventScroll: true });
$('#scene').addEventListener('harbour-idle', () => setTimeout(refocus, 240));
const live = () => harbour && root.classList.contains('live');
function awake() { if (!harbour) return; live() && onScreen && !document.hidden && !$('dialog[open]:not(.shut)') ? harbour.run() : harbour.pause(); }
async function start() {
  loading ??= import('./harbor.js').then(m => m.createHarbour($('#scene'), $('#tags'), pick));
  try { harbour = await loading; } catch (e) { root.classList.add('no3d'); $('#view').hidden = true; console.warn('3D is not available here:', e.message); return; }
  if (view === 'list') return;
  root.classList.add('live'); harbour.size(); awake();
}
function setView(v) {
  view = v; root.dataset.view = v; store.set('view', v);
  $('#view').dataset.i = v === 'list' ? 'toHarbour' : 'toList'; $('#view').innerHTML = say($('#view').dataset.i);
  if (v === 'list') { root.classList.remove('live'); awake(); } else start();
}
$('#view').onclick = () => setView(view === 'list' ? 'hafen' : 'list');
$('#start').onclick = start;
new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; awake(); }).observe($('.hero'));
document.addEventListener('visibilitychange', awake);
new ResizeObserver(() => live() && harbour.size()).observe($('#scene'));

/* ---- opening and closing a container */
function show(id, door) {
  const d = $('#' + id);
  if (d.open && !d.classList.contains('shut')) return;
  d.style.setProperty('--door', door || 'inset(12% 24%)');
  if (!d.open) { d.classList.add('shut'); d.showModal(); d.scrollTop = 0; }
  if (id === 'knn') drawMap();
  d.offsetWidth; d.classList.remove('shut');
  setTimeout(awake, still.matches ? 0 : 520);
  if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
}
function open(id, fromHarbour) {
  opener = fromHarbour ? $(`[data-tag=${id}]`) : document.activeElement;
  if (fromHarbour && live() && !still.matches) {
    if (harbour.opening) return harbour.skip();
    scrollTo({ top: 0 });
    harbour.open(id, door => show(id, door));
  } else show(id);
}
function close(d) {
  if (!d.open || d.classList.contains('shut')) return;
  d.classList.add('shut');
  harbour?.close(); awake();
  setTimeout(() => { d.close(); d.classList.remove('shut'); refocus(); awake(); }, still.matches ? 0 : 260);
  history.replaceState(null, '', location.pathname + location.search);
}
function pick(id) {
  const tag = $(`[data-tag=${id}]`);
  tag.dataset.open ? open(id, true) : sea(tag);
}
function sea(tag) {
  const on = tag.getAttribute('aria-expanded') !== 'true';
  $$('[data-sea]').forEach(b => b.setAttribute('aria-expanded', b === tag && on));
}
for (const b of $$('[data-open]')) {
  // keyboard users get the page at once, without the crane
  b.onclick = e => open(b.dataset.open, 'tag' in b.dataset && e.detail > 0);
  if (b.dataset.tag) { b.onpointerenter = b.onfocus = () => harbour?.hover(b.dataset.tag); b.onpointerleave = b.onblur = () => harbour?.hover(null); }
}
$$('[data-sea]').forEach(b => { b.onclick = () => sea(b); });
addEventListener('keydown', e => { if (e.key === 'Escape') { harbour?.opening && harbour.skip(); $$('[data-sea]').forEach(b => b.setAttribute('aria-expanded', false)); } });
for (const d of $$('dialog')) {
  d.addEventListener('cancel', e => { e.preventDefault(); close(d); });
  d.querySelector('[data-close]').onclick = () => close(d);
}
$('#copy').onclick = async () => {
  const s = $('#copy span');
  try { await navigator.clipboard.writeText('efemertk789@gmail.com'); s.textContent = say('copied'); setTimeout(() => { s.textContent = say('copy'); }, 1800); }
  catch { getSelection().selectAllChildren($('.mail')); }
};

/* ---- KNN: real cases, two PCA components, computed here */
const map = $('#map'), ctx = map.getContext('2d'), B = { x0: -6.5, x1: 17, y0: -8.5, y1: 13.5 }, BEN = '#1d6f80', MAL = '#c23420';
let me = [3.1, 5.4], k = 5, field = null, fieldKey = '';
function near(x, y, n) {
  const best = [];
  for (const c of cases) {
    const d = (c[0] - x) ** 2 + (c[1] - y) ** 2;
    if (best.length < n || d < best[n - 1][0]) { let i = best.length; while (i && best[i - 1][0] > d) i--; best.splice(i, 0, [d, c]); if (best.length > n) best.pop(); }
  }
  return best.map(b => b[1]);
}
function vote() {
  const n = near(...me, k), bad = n.filter(c => c[2]).length, yes = bad > k / 2;
  const el = $('#vote'); el.textContent = say('votes')(yes ? bad : k - bad, k, say(yes ? 'mal' : 'ben')); el.style.color = yes ? '#a82a18' : '#17606f';
  $('#kOut').textContent = k; $('#cv').textContent = accuracy[k].toLocaleString(lang, { minimumFractionDigits: 1 }) + ' %';
  return n;
}
function drawMap() {
  const w = map.clientWidth, h = map.clientHeight; if (!w) return;
  const r = Math.min(devicePixelRatio, 2); map.width = w * r; map.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0);
  const X = x => (x - B.x0) / (B.x1 - B.x0) * w, Y = y => h - (y - B.y0) / (B.y1 - B.y0) * h;
  const snap = n => Math.round(n * r) / r, key = [w, h, k].join();
  if (key !== fieldKey) {                        // tint: what the model would say at every spot
    const nx = Math.ceil(w / 9), ny = Math.ceil(h / 9); field = []; fieldKey = key;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) field.push(near(B.x0 + (i + .5) / nx * (B.x1 - B.x0), B.y1 - (j + .5) / ny * (B.y1 - B.y0), k).filter(c => c[2]).length / k);
    field.nx = nx; field.ny = ny;
  }
  ctx.fillStyle = '#dbe6e3'; ctx.fillRect(0, 0, w, h);
  field.forEach((f, i) => { ctx.fillStyle = f > .5 ? `rgba(194,52,32,${.1 + (f - .5) * .3})` : `rgba(29,111,128,${.1 + (.5 - f) * .3})`; const cx = i % field.nx, cy = Math.floor(i / field.nx), sx = snap(cx * w / field.nx), sy = snap(cy * h / field.ny); ctx.fillRect(sx, sy, snap((cx + 1) * w / field.nx) - sx, snap((cy + 1) * h / field.ny) - sy); });
  for (const [x, y, bad] of cases) { ctx.fillStyle = bad ? MAL : BEN; ctx.beginPath(); if (bad) { const a = X(x), b = Y(y); ctx.moveTo(a, b - 4.4); ctx.lineTo(a + 4.4, b); ctx.lineTo(a, b + 4.4); ctx.lineTo(a - 4.4, b); } else ctx.arc(X(x), Y(y), 3.1, 0, 7); ctx.fill(); }
  const n = vote(), mx = X(me[0]), my = Y(me[1]);
  ctx.strokeStyle = '#0b2026'; ctx.lineWidth = 2;
  for (const c of n) { ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(X(c[0]), Y(c[1])); ctx.stroke(); ctx.beginPath(); ctx.arc(X(c[0]), Y(c[1]), 6.5, 0, 7); ctx.stroke(); }
  ctx.fillStyle = '#ffc61a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(mx, my, 11, 0, 7); ctx.fill(); ctx.stroke();
}
function move(e) {
  const r = map.getBoundingClientRect();
  me = [B.x0 + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (B.x1 - B.x0), B.y1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * (B.y1 - B.y0)];
  drawMap();
}
map.onpointerdown = e => { map.setPointerCapture(e.pointerId); move(e); };
map.onpointermove = e => { if (map.hasPointerCapture(e.pointerId)) move(e); };
map.onkeydown = e => {
  const d = { ArrowLeft: [-.4, 0], ArrowRight: [.4, 0], ArrowUp: [0, .4], ArrowDown: [0, -.4] }[e.key]; if (!d) return;
  e.preventDefault(); me = [Math.min(B.x1, Math.max(B.x0, me[0] + d[0])), Math.min(B.y1, Math.max(B.y0, me[1] + d[1]))]; drawMap();
};
$('#k').oninput = e => { k = +e.target.value; drawMap(); };
new ResizeObserver(() => $('#knn').open && drawMap()).observe(map);

/* ---- boot */
setLang(store.get('lang') === 'en' ? 'en' : 'de');
if (store.get('view') === 'list') setView('list');
else if (!phone.matches && !still.matches && !new URLSearchParams(location.search).has('still')) (window.requestIdleCallback || setTimeout)(start);
const linked = () => { const id = location.hash.slice(1); if ($(`dialog[id="${CSS.escape(id)}"]`)) show(id); };
addEventListener('hashchange', linked); linked();
export { harbour, start };
