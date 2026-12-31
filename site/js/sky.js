// The Sky tab: one big view on the left (a calculated sky map or the nearest public all-sky camera), all targets on the right.
import { T, lang } from './i18n.js';
import { $, S, esc, canvas, time, date, local, offset, km, dist, drawMoon, hourLabel } from './util.js';
import { altaz, precess, sun, moonPos, moonPhase, planet, PLANETS, night, sunAlt, fix, turner, HOUR } from './astro.js';
import { lerp, windows } from './data.js';
import { skyRGB, fbm } from './tonight.js';
let SKY = null, CAMS = null, DSO = [], st = null; const R = Math.PI / 180, PC = { moon: '#eceadf', mercury: '#cfc3b2', venus: '#fff6d8', mars: '#ff9466', jupiter: '#ffe3b8', saturn: '#f2d79a', uranus: '#a8e6ea', neptune: '#8fb4ff' };
export const FAR = 60; // km: a camera this close shows practically the same sky
const SFCAM = { lat: 31.547, lon: -99.382, name: 'Starfront Observatories', url: 'https://files-api.tx.starfront.space/status-assets-public/building-0009/allsky/images/image.jpg', web: 'https://status.starfront.space/', round: 1 };
async function load() { if (!SKY) { const [a, b, c] = await Promise.all([fetch('data/sky.json').then(r => r.json()), fetch('data/cams.json').then(r => r.json()).catch(() => []), fetch('data/targets.json').then(r => r.json()).catch(() => [])]); DSO = c; SKY = a; CAMS = [SFCAM, ...b.map(c => ({ lat: c[0], lon: c[1], name: c[2], url: c[3], web: c[4] }))]; } }
const star = bv => bv < 0 ? '#b9ccff' : bv < .3 ? '#dfe7ff' : bv < .6 ? '#fffaf0' : bv < 1 ? '#ffeccd' : bv < 1.4 ? '#ffd9a6' : '#ffc08a';
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], dir = az => DIRS[Math.round(az / 45) % 8];

// ---- what the user has switched on, kept between visits ----
const GROUPS = [['p', 'Planets', '#f1f3f8'], ['m', 'M', '#ffd34d'], ['n', 'NGC', '#74cfff'], ['i', 'IC', '#ff9fd0'], ['o', 'Others', '#93e08c']], GC = Object.fromEntries(GROUPS.map(g => [g[0], g[2]]));
const O = { mode: 'map', clouds: true, lines: true, names: true, on: { p: 1, m: 1, n: 1, i: 1, o: 1 }, nm: { p: 1, m: 1, n: 0, i: 0, o: 0 } };
try { const s = JSON.parse(localStorage.getItem('cn.sky2') || '{}'); Object.assign(O, s, { on: { ...O.on, ...s.on }, nm: { ...O.nm, ...s.nm } }); } catch (e) {}
const keepO = () => { try { localStorage.setItem('cn.sky2', JSON.stringify(O)); } catch (e) {} };
const FAV = new Set(); try { for (const x of JSON.parse(localStorage.getItem('cn.fav') || '[]')) FAV.add(x); } catch (e) {}
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.600l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.800l5.900-.8z"/></svg>';
// filters: they start switched off on every visit, so nothing is ever missing by surprise
const F = { fav: 0, up: 0, g: 0, n: 0, c: 0 }, TYPE = { g: 'gx', n: 'npsd', c: 'oca' }, FL = [['fav', 'Favourites'], ['up', 'Up now'], ['g', 'Galaxies'], ['n', 'Nebulae'], ['c', 'Clusters']];
const seen = x => (O.on[x.g] || FAV.has(x.id)) && (!F.fav || FAV.has(x.id)) && (!(F.g || F.n || F.c) || ['g', 'n', 'c'].some(k => F[k] && TYPE[k].includes(x.k)));
const KIND = { g: 'Galaxy', n: 'Nebula', p: 'Planetary nebula', o: 'Star cluster', c: 'Globular cluster', s: 'Supernova remnant', d: 'Dark nebula', x: 'Galaxy group', a: 'Star group', P: 'Planet', M: 'Moon' };

// ---- targets: where each one is through the night ----
const LOW = 25; // degrees: lower than this the air blurs and dims too much for a good picture
const place = (x, t) => x.k === 'M' ? moonPos(t, st.pl.lat, st.pl.lon) : altaz(x.k === 'P' ? planet(x.id, t) : x.p, t, st.pl.lat, st.pl.lon);
const sep = (p, q) => Math.acos(Math.max(-1, Math.min(1, Math.sin(p.alt * R) * Math.sin(q.alt * R) + Math.cos(p.alt * R) * Math.cos(q.alt * R) * Math.cos((p.az - q.az) * R)))) / R;
function prepare() {
  const { pl, n, data } = st, pol = lang() === 'pl', dark = [n.darkStart ?? (n.alwaysDark ? st.a : n.sunset ?? st.a), n.darkEnd ?? (n.alwaysDark ? st.b : n.sunrise ?? st.b)], win = data && !n.polarDay ? windows(data.hours, ...dark) : [];
  st.dark = dark; st.win = win; const ts = [], all = []; for (let t = Math.ceil(dark[0] / 9e5) * 9e5; t <= dark[1]; t += 9e5) { all.push(t); if (!win.length || win.some(w => t >= w[0] && t <= w[1])) ts.push(t); }
  const lit = moonPhase(n.mid).lit, moons = new Map(all.map(t => [t, moonPos(t, pl.lat, pl.lon)]));
  const L = ['moon', ...PLANETS].map(id => ({ g: 'p', id, k: id === 'moon' ? 'M' : 'P', name: T(id), full: T(id), col: PC[id], mag: id === 'moon' ? null : planet(id, n.mid).mag, w: 1, low: id === 'moon' ? 0 : 6 }))
    .concat(DSO.map(([g, id, en, pn, k, ra, dec, con, mag, size, w]) => { const name = (pol && pn) || en; return { g, id, k, name, full: name && name !== id ? id + ' ' + name : id, con, mag, size, w, col: GC[g], p: precess(ra, dec, n.mid), low: LOW }; }));
  const pre = (ra, dec) => fix(precess(ra, dec, n.mid)); st.sky = { stars: SKY.stars.map(s => [pre(s[0], s[1]), ...s.slice(2)]), lines: SKY.lines.map(l => l.map(p => pre(p[0], p[1]))), names: SKY.names.filter(x => !(x[4] > 2)).map(x => [pre(x[0], x[1]), x[2]]) }; for (const x of L) if (x.p) x.f = fix(x.p);
  for (const x of L) {
    let s = 0, top = null, max = null; for (const t of x.g === 'p' ? all : ts) {
      const h = place(x, t); if (!max || h.alt > max.h.alt) max = { t, h }; if (h.alt < x.low) continue; const mo = moons.get(t), m = x.g !== 'p' && mo.alt > 0 ? 1 - lit * (x.k === 'o' || x.k === 'c' ? .35 : .75) * Math.max(.3, 1 - sep(h, mo) / 150) : 1, v = (Math.sin(h.alt * R) - (x.g === 'p' ? 0 : .3)) * m;
      s += v; x.from ??= t; x.to = t; if (!top || v > top.v) top = { t, v, h };
    }
    x.top = top; x.max = max; x.s = s * x.w; x.moon = max && x.k !== 'M' && moons.get((top || max).t).alt > 0 && lit > .05 ? sep((top || max).h, moons.get((top || max).t)) : null;
  }
  st.list = [...L.filter(x => x.g === 'p').sort((a, b) => !!b.top - !!a.top), ...L.filter(x => x.g !== 'p').sort((a, b) => (b.top ? b.s + 100 : b.max ? b.max.h.alt / 100 : 0) - (a.top ? a.s + 100 : a.max ? a.max.h.alt / 100 : 0))]; st.by = new Map(L.map(x => [x.id, x]));
}
const flat = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[\s-]/g, '');
const heart = x => `<button class="fv" data-f="${esc(x.id)}" aria-pressed="${FAV.has(x.id)}" title="${esc(T(FAV.has(x.id) ? 'Remove from favourites' : 'Add to favourites'))}" aria-label="${esc(T(FAV.has(x.id) ? 'Remove from favourites' : 'Add to favourites'))}: ${esc(x.full)}">${STAR}</button>`;
// favourites go to the top of the list; the rows on the screen stay where they are
function favour(id) {
  FAV.has(id) ? FAV.delete(id) : FAV.add(id); try { localStorage.setItem('cn.fav', JSON.stringify([...FAV])); } catch (e) {}
  const ul = $('.tg', st.root), top = ul.getBoundingClientRect().top, y = e => e.getBoundingClientRect().top - top, row = ul.scrollTop > 4 && [...ul.querySelectorAll('.tr')].find(e => y(e) >= 0 && e.lastChild.dataset.id !== id), was = row && [row.lastChild.dataset.id, y(row)];
  list(); if (was) { const e = $(`[data-id="${CSS.escape(was[0])}"]`, ul); if (e) ul.scrollTop += y(e.parentNode) - was[1]; } if (st.pick === id) panel(); dome();
}
const upName = () => st.auto && st.on ? T('Up now') : T('Up at {t}', { t: time(st.t, st.pl.tz) });
function filters() { $('.fl', st.root).innerHTML = FL.map(([k, n]) => `<button data-l="${k}" aria-pressed="${!!F[k]}" ${k === 'fav' ? `title="${esc(T(n))}" aria-label="${esc(T(n))}"` : k === 'up' ? `title="${esc(T('Only targets high enough at the time on the slider'))}"` : ''}>${k === 'fav' ? STAR : esc(k === 'up' ? upName() : T(n))}</button>`).join(''); }
function list() {
  const { root, pl, n, win } = st, q = flat($('.tq', root).value), at = turner(st.t, pl.lat, pl.lon), up = x => (x.f ? at(x.f) : place(x, st.t)).alt >= x.low, some = Object.values(F).some(Boolean), fit = st.list.filter(x => (q ? flat(x.full + (x.con || '')).includes(q) : seen(x) && (!F.up || up(x)))), l = [...fit.filter(x => FAV.has(x.id)), ...fit.filter(x => !FAV.has(x.id))], ul = $('.tg', root); st.shown = l; st.lt = st.t;
  $('.tn', root).textContent = (some && !q ? T('Targets') + ': ' + l.length + '. ' : '') + (n.polarDay || (!n.darkStart && !n.alwaysDark) ? T('The sky does not get dark tonight.') : win.length ? T('Hours above {a}° while the sky is dark and clear.', { a: LOW }) : T('Clouds are expected all night. Hours above {a}° in the dark are shown anyway.', { a: LOW }));
  ul.innerHTML = l.map(x => `<div class="tr${x.top ? '' : ' off'}${x.g === 'p' ? ' one' : ''}" style="--c:${x.col}">${heart(x)}<button data-id="${esc(x.id)}" aria-pressed="${st.pick === x.id}"><b>${x.g === 'p' ? esc(x.name) : `${esc(x.id)} <span>${esc(x.name)}</span>`}</b><span class="hr">${x.top ? `${time(x.from, pl.tz)}–${time(x.to, pl.tz)}` : '–'}</span><small>${esc(x.g === 'p' ? (x.k === 'M' ? T('{n}% lit', { n: Math.round(moonPhase(Date.now()).lit * 100) }) : x.mag.toFixed(1) + ' mag') : T(KIND[x.k]))}</small><small class="al">${esc(x.top ? T('best {t}, {a}°', { t: time(x.top.t, pl.tz), a: Math.round(x.top.h.alt) }) : x.max && x.max.h.alt > 0 ? T('only {a}° high', { a: Math.round(x.max.h.alt) }) : T('not up tonight'))}</small></button></div>`).join('') || `<p class="mut">${esc(T(q ? 'Nothing found.' : F.fav && !FAV.size ? 'No favourites yet. Tap the star next to a target to add it.' : some ? 'Nothing matches. Switch off a filter or switch on a group.' : 'Switch on a group above.'))}</p>`;
}
function groups() { const c = {}; for (const x of st.list) c[x.g] = (c[x.g] || 0) + 1; $('.tgs', st.root).innerHTML = GROUPS.map(([g, n, col]) => `<div style="--c:${col}"><button data-g="${g}" aria-pressed="${!!O.on[g]}" title="${esc(T('Show or hide this group'))}"><b>${esc(T(n))}</b><small>${c[g] || 0}</small></button><button data-n="${g}" aria-pressed="${!!(O.on[g] && O.nm[g])}" ${O.on[g] ? '' : 'disabled'} title="${esc(T('Names of this group on the map'))}">${esc(T('Names'))}</button></div>`).join(''); }
function choose(id, from) {
  const same = st.pick === id && from !== 'map'; st.pick = same ? null : id; const x = st.by.get(id);
  if (!same && from !== 'map' && O.mode === 'map' && place(x, st.t).alt < 5 && x.max && x.max.h.alt > 5) { st.auto = false; st.t = (x.top || x.max).t; stamp(); } // below the horizon now: show it when it is highest
  $('.tg', st.root).querySelectorAll('[data-id]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === st.pick)); panel(); dome();
  const b = st.pick && $(`.tg [data-id="${CSS.escape(id)}"]`, st.root); if (b) b.scrollIntoView({ block: 'nearest' });
}

// ---- how high the chosen target is, from sunset to sunrise ----
function panel() {
  const { root, pl, home } = st, box = $('.tc', root), x = st.pick && st.by.get(st.pick); box.hidden = !x; $('.sk', root).classList.toggle('picked', !!x); if (!x) return;
  const size = x.size ? (x.size >= 90 ? (x.size / 60).toFixed(1) + '°' : x.size + '′') : '', about = [T(KIND[x.k]) + (x.con ? ', ' + x.con : ''), x.mag != null ? x.mag.toFixed(1) + ' mag' : '', size ? T('size {s}', { s: size }) : ''].filter(Boolean).join(' · ');
  box.innerHTML = `<header style="--c:${x.col}"><b><i></i>${esc(x.full)}</b>${heart(x)}<button class="ib" aria-label="${esc(T('Close'))}"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button></header><p class="mut">${esc(about)}</p><div class="tc-plot"><canvas role="img" aria-label="${esc(T('Height above the horizon'))}"></canvas></div><p class="tc-now"></p><p class="mut">${esc([x.top ? T('best {t}, {a}°', { t: time(x.top.t, pl.tz), a: Math.round(x.top.h.alt) }) : '', x.from ? T('above {a}°: {h}', { a: x.low, h: time(x.from, pl.tz) + '–' + time(x.to, pl.tz) }) : T('never above {a}° in the dark', { a: x.low }), x.moon != null ? T('{d}° from the Moon', { d: Math.round(x.moon) }) : ''].filter(Boolean).join(' · '))}</p>`;
  $('.ib', box).onclick = () => choose(x.id); $('.fv', box).onclick = () => favour(x.id); const p = $('.tc-plot', box); let down = false;
  const at = e => { const r = p.getBoundingClientRect(); return st.a + Math.max(0, Math.min(1, (e.clientX - r.left - 28) / (r.width - 34))) * (st.b - st.a); }, set = e => { st.auto = false; st.t = at(e); stamp(); later(); };
  p.onpointerdown = e => { down = true; p.setPointerCapture(e.pointerId); set(e); }; p.onpointermove = e => { if (down) set(e); else if (e.pointerType === 'mouse') { st.hover = at(e); plot(); } }; p.onpointerup = p.onpointercancel = () => { down = false; }; p.onpointerleave = () => { st.hover = null; plot(); }; plot();
}
function plot() {
  const { root, pl, home, a, b, data } = st, x = st.pick && st.by.get(st.pick), box = $('.tc-plot', root); if (!x || !box) return; const w = box.clientWidth, h = box.clientHeight; if (!w) return;
  const g = canvas($('canvas', box), w, h), L = 28, W = w - L - 6, top = 6, H = h - 34, X = t => L + (t - a) / (b - a) * W, Y = v => top + (90 - Math.max(0, v)) / 90 * (H - top), N = 120, tt = i => a + i / N * (b - a);
  const sky = g.createLinearGradient(L, 0, L + W, 0); for (let i = 0; i <= N; i++) sky.addColorStop(i / N, `rgb(${skyRGB(sunAlt(tt(i), pl.lat, pl.lon)).map(v => v | 0)})`); g.fillStyle = sky; g.fillRect(L, top, W, H - top);
  g.font = '500 11px Inter,system-ui,sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'right'; for (const v of [0, 30, 60, 90]) { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(L, Math.round(Y(v)), W, 1); g.fillStyle = '#9aa4b8'; g.fillText(v + '°', L - 5, Math.max(6, Y(v))); }
  const line = (f, col, lw, dash, fill) => { g.beginPath(); let pen = false, x0 = 0, x1 = 0; for (let i = 0; i <= N; i++) { const v = f(tt(i)); if (v < 0) { pen = false; continue; } const px = X(tt(i)); if (!pen) x0 ||= px; pen ? g.lineTo(px, Y(v)) : g.moveTo(px, Y(v)); pen = true; x1 = px; } g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
  g.fillStyle = x.col; g.globalAlpha = .2; g.beginPath(); g.moveTo(L, Y(0)); for (let i = 0; i <= N; i++) g.lineTo(X(tt(i)), Y(place(x, tt(i)).alt)); g.lineTo(L + W, Y(0)); g.fill(); g.globalAlpha = 1;
  for (const t of st.dark) if (t > a + 6e4 && t < b - 6e4) { g.fillStyle = 'rgba(255,255,255,.38)'; g.fillRect(X(t), top, 1, H - top); }
  if (x.k !== 'M') line(t => moonPos(t, pl.lat, pl.lon).alt, 'rgba(224,228,240,.55)', 1.2, [3, 4]); line(t => place(x, t).alt, x.col, 2.4);
  if (data) { const bw = W / 60; for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(236,241,250,${lerp(data.hours, a + (i + .5) / 60 * (b - a), 'cloud') / 108})`; g.fillRect(L + i * bw, H + 3, bw + .3, 6); } g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.strokeRect(L + .5, H + 3.5, W - 1, 5); g.fillStyle = '#9aa4b8'; g.beginPath(); g.arc(L - 16, H + 6.5, 2.6, 0, 7); g.arc(L - 12, H + 4.5, 3.6, 0, 7); g.arc(L - 8, H + 6.5, 2.6, 0, 7); g.rect(L - 16, H + 5.5, 8, 3.6); g.fill(); } // clouds
  g.textAlign = 'center'; g.fillStyle = '#c6ccda'; const ev = W / ((b - a) / HOUR) < 17 ? 3 : W / ((b - a) / HOUR) < 26 ? 2 : 1; for (let t = Math.ceil(a / 9e5) * 9e5; t < b; t += 9e5) { const p = local(t, pl.tz); if (p.minute || p.hour % ev) continue; const px = X(t); if (px > L + 6 && px < L + W - 6) g.fillText(hourLabel(t, pl.tz), px, h - 10); }
  if (x.top) { const px = X(x.top.t), py = Y(x.top.h.alt), s = Math.round(x.top.h.alt) + '°'; g.fillStyle = '#05070d'; g.beginPath(); g.arc(px, py, 5.5, 0, 7); g.fill(); g.fillStyle = x.col; g.beginPath(); g.arc(px, py, 3.6, 0, 7); g.fill(); g.font = '600 12px Inter,system-ui,sans-serif'; const ty = py < top + 22 ? py + 15 : py - 13, tx = Math.max(L + 14, Math.min(L + W - 14, px)); g.lineWidth = 3; g.strokeStyle = 'rgba(5,7,13,.8)'; g.strokeText(s, tx, ty); g.fillStyle = '#fff'; g.fillText(s, tx, ty); }
  const t = st.hover ?? st.t; if (t >= a && t <= b) { g.fillStyle = st.hover ? '#fff' : '#ffc933'; g.fillRect(X(t) - .75, top, 1.5, H - top); const v = place(x, t).alt; if (v > 0) { g.beginPath(); g.arc(X(t), Y(v), 4, 0, 7); g.fill(); } }
  const p = place(x, t), two = offset(t, pl.tz) !== offset(t, home.tz), c = data ? Math.round(lerp(data.hours, t, 'cloud')) : null; $('.tc-now', root).innerHTML = `<b>${time(t, pl.tz)}</b>${two ? ` <small class="mut">${esc(home.name)} ${time(t, home.tz)}</small>` : ''}<span>${esc(p.alt > 0 ? T('{a}° high, {d}', { a: Math.round(p.alt), d: dir(p.az) }) : T('below the horizon'))}${c == null ? '' : ' · ' + esc(T('Cloud').toLowerCase()) + ` ${c}%`}</span>`;
}

// ---- the sky map ----
const WD = new Map(); // widths of names, measured once
function dome() {
  if (!st || O.mode !== 'map') return; const { pl, data, t } = st, box = $('.sk-map', st.root), W = box.clientWidth, H = box.clientHeight; if (!W || !H) return; const g = canvas($('canvas', box), W, H), tall = H > W + 26, r = Math.min(W, H) / 2 - 21, cx = W / 2, cy = tall ? H - r - 21 : H / 2, { lat, lon } = pl;
  const P = (alt, az) => { const q = (90 - alt) / 90 * r, a = az * R; return [cx - Math.sin(a) * q, cy - Math.cos(a) * q]; }; // north up, east left, as seen looking up
  const full = (fill) => { g.fillStyle = fill; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); };
  const sa = sunAlt(t, lat, lon), col = skyRGB(sa), s = altaz(sun(t), t, lat, lon); g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
  const base = g.createRadialGradient(cx, cy, 0, cx, cy, r); base.addColorStop(0, `rgb(${col.map(x => x * .82 | 0)})`); base.addColorStop(1, `rgb(${col.map(x => Math.min(255, x * 1.18 + 7) | 0)})`); full(base);
  if (sa > -14 && sa < 8) { const [x, y] = P(0, s.az), q = g.createRadialGradient(x, y, 0, x, y, r * 1.1), k = 1 - Math.abs(sa + 2) / 13; q.addColorStop(0, `rgba(255,150,70,${.6 * k})`); q.addColorStop(1, 'rgba(255,120,60,0)'); full(q); }
  const lim = sa > -3 ? -3 : sa > -14 ? 5.3 * (-sa - 3) / 11 : 5.3, vis = Math.max(0, Math.min(1, (-sa - 5) / 7)), at = turner(t, lat, lon);
  if (vis > 0 && O.lines) { g.strokeStyle = `rgba(126,160,220,${.34 * vis})`; g.lineWidth = 1; g.beginPath(); for (const l of st.sky.lines) { let pen = false; for (const p of l) { const h = at(p); if (h.alt < -4) { pen = false; continue; } const [x, y] = P(h.alt, h.az); pen ? g.lineTo(x, y) : g.moveTo(x, y); pen = true; } } g.stroke(); }
  const u = Math.max(.75, r / 270), hit = [], lp = [], lt = [], ls = [], lc = []; for (const [p, m, bv, n] of st.sky.stars) { if (m > lim) break; const h = at(p); if (h.alt < 0) continue; const [x, y] = P(h.alt, h.az); g.globalAlpha = Math.min(1, .35 + (lim - m) * .22); g.fillStyle = star(bv); g.beginPath(); g.arc(x, y, Math.max(.55, 2.7 - m * .46) * u, 0, 7); g.fill(); if (n) { hit.push([x, y, 6, { star: n, h, m }]); if (O.names && m < 1.7) ls.push([[n], x, y, '#c3cde2']); } } g.globalAlpha = 1;
  const mo = moonPos(t, lat, lon), ph = moonPhase(t); if (mo.alt > 0) { const [x, y] = P(mo.alt, mo.az), q = g.createRadialGradient(x, y, 4, x, y, r * .86), sp = P(s.alt, s.az); q.addColorStop(0, `rgba(190,205,240,${.3 * ph.lit})`); q.addColorStop(1, 'rgba(190,205,240,0)'); full(q); drawTilt(g, x, y, 11 * u, ph, sp); }
  if (s.alt > 0) { const [x, y] = P(s.alt, s.az), q = g.createRadialGradient(x, y, 3, x, y, r); q.addColorStop(0, 'rgba(255,240,200,.95)'); q.addColorStop(.07, 'rgba(255,230,170,.6)'); q.addColorStop(1, 'rgba(255,230,170,0)'); full(q); lp.push([[T('sun')], x + 8, y, '#ffe9b0']); }
  if (O.lines && vis > .5) for (const [p, n] of st.sky.names) { const h = at(p); if (h.alt < 12) continue; const [x, y] = P(h.alt, h.az); lc.push([[n], x, y, 'rgba(136,162,212,.8)', 1]); }
  if (O.clouds && data) { const cl = lerp(data.hours, t, 'cloud') / 100; if (cl > .03) { const N = 96, k = document.createElement('canvas'); k.width = k.height = N; const q = k.getContext('2d'), im = q.createImageData(N, N), lit = Math.max(0, Math.min(1, (sa + 10) / 14)), dr = t / HOUR * .55; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const f = fbm(x / 15.4 + dr, y / 15.4 + pl.lat), d = Math.max(0, Math.min(1, (f + .17 - (1.02 - cl)) / .3)), i = (y * N + x) * 4, v = fbm(x / 8.3 + dr, y / 8.3 + 50); im.data[i] = (84 + 120 * lit) * (.75 + .5 * v); im.data[i + 1] = (92 + 118 * lit) * (.75 + .5 * v); im.data[i + 2] = (112 + 112 * lit) * (.75 + .5 * v); im.data[i + 3] = d * 225 * (.5 + .5 * cl); } q.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(k, cx - r, cy - r, 2 * r, 2 * r); } }
  // targets: colour = group, shape = kind
  let pk = null; for (const x of st.list) {
    const sel = x.id === st.pick, fv = FAV.has(x.id); if (!seen(x) && !sel) continue; const h = x.f ? at(x.f) : place(x, t); if (h.alt < 0 || (F.up && !sel && h.alt < x.low)) continue; const [px, py] = P(h.alt, h.az);
    if (x.k === 'P') { g.fillStyle = x.col; g.globalAlpha = x.mag > lim ? .45 : 1; g.beginPath(); g.arc(px, py, Math.max(2, 4.4 - x.mag * .35) * u, 0, 7); g.fill(); g.globalAlpha = 1; } else if (x.k !== 'M') mark(g, px, py, x, (x.g === 'm' ? 4.6 : 3.6) * Math.min(1.2, u), x.g === 'm' || sel || fv ? .95 : Math.min(.85, .3 + x.w * .45));
    if (fv && !sel) { g.strokeStyle = x.col; g.lineWidth = 1.4; g.beginPath(); g.arc(px, py, 9.5 * u, 0, 7); g.stroke(); } hit.push([px, py, x.g === 'p' ? 9 : x.g === 'm' || fv ? 4 : 1, { x }]); if (sel) pk = [px, py, x]; else if (fv) lp.unshift([['★ ' + x.full, '★ ' + (x.g === 'p' ? x.name : x.id)], px + 2, py, x.col]); else if (O.nm[x.g]) (x.g === 'p' ? lp : lt).push([x.g === 'p' ? [x.name] : x.g === 'o' ? [x.full, x.name || x.id] : [x.full, x.id], px, py, x.g === 'p' ? x.col : x.col, 0, x.w + (x.g === 'm' ? 2 : 0)]);
  }
  g.restore(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
  // names: the chosen one first, then planets, targets, stars, constellations; a name with no free room is left out
  const used = [], put = ([names, x, y, c, mid], f) => { for (const n of names) { const wk = g.font + n; let tw = WD.get(wk); if (tw == null) WD.set(wk, tw = g.measureText(n).width); const edge = cx + Math.sqrt(Math.max(0, r * r - (y - cy) ** 2)), sides = mid ? [x - tw / 2] : [x + 9 * u, x - 9 * u - tw].filter((X, i) => i ? X > 2 * cx - edge - 4 : X + tw < edge + 4); if (f && !sides.length) sides.push(x > cx ? x - 9 * u - tw : x + 9 * u); for (const X of sides) { const b = [X - 3, y - 7, X + tw + 3, y + 7]; if (used.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue; used.push(b); g.lineWidth = 3; g.strokeStyle = 'rgba(4,6,12,.65)'; g.strokeText(n, X, y); g.fillStyle = c; g.fillText(n, X, y); return; } } };
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const k = Math.max(1, Math.min(1.2, u)), fs = (w, z) => { g.font = `${w} ${Math.round(z * k)}px Inter,system-ui,sans-serif`; };
  const tm = $('.sk-time', st.root), tw = Math.max(1.15 * r, Math.min(310, 1.5 * r)), ty = Math.sqrt(Math.max(0, r * r - (tw / 2 + 10) ** 2)) - 27; tm.style.cssText = `left:${cx}px;top:${cy + ty}px;width:${tw}px`; used.push([cx - tw / 2, cy + ty - 24, cx + tw / 2, cy + ty + 24]);
  if (pk) { const [x, y, o] = pk; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 13 * u, 0, 7); g.stroke(); fs(700, 13); put([[o.full], x + 6 * u, y, '#fff'], 1); } fs(600, 12.5); lp.forEach(l => put(l, 1)); fs(600, 11.5); lt.sort((a, b) => b[5] - a[5]).forEach(l => put(l)); fs(500, 11.5); ls.forEach(l => put(l)); fs(500, 11); lc.forEach(l => put(l));
  g.font = `700 14px Inter,system-ui,sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText('N', cx, cy - r - 11); g.fillText('S', cx, cy + r + 12); g.fillText('E', cx - r - 11, cy); g.fillText('W', cx + r + 12, cy);
  st.hit = hit; st.geo = { cx, cy, r }; $('.sk', st.root).classList.toggle('tall', tall); box.querySelectorAll('.ob,.ob-r').forEach(e => e.remove());
}
function mark(g, x, y, o, s, al) {
  g.globalAlpha = al; g.strokeStyle = g.fillStyle = o.col; g.lineWidth = 1.3; g.beginPath();
  if (o.k === 'g' || o.k === 'x') { g.ellipse(x, y, s * 1.25, s * .62, -.5, 0, 7); g.globalAlpha = al * .35; g.fill(); g.globalAlpha = al; g.stroke(); }
  else if (o.k === 'n' || o.k === 's' || o.k === 'd') { g.roundRect(x - s * .85, y - s * .85, s * 1.7, s * 1.7, 2); if (o.k === 'd') { g.globalAlpha = al * .5; g.fill(); } g.stroke(); }
  else if (o.k === 'p') { g.arc(x, y, s * .8, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, 1.2, 0, 7); g.fill(); }
  else { g.setLineDash([2, 2]); g.arc(x, y, s, 0, 7); g.stroke(); g.setLineDash([]); if (o.k === 'c') { g.beginPath(); g.moveTo(x - s * .6, y); g.lineTo(x + s * .6, y); g.moveTo(x, y - s * .6); g.lineTo(x, y + s * .6); g.stroke(); } }
  g.globalAlpha = 1;
}
// the bright side of the Moon points to the Sun
function drawTilt(g, x, y, r, ph, sp) { g.save(); g.translate(x, y); g.rotate(Math.atan2(sp[1] - y, sp[0] - x)); drawMoon(g, 0, 0, r, ph.age < 180 ? ph.age : 360 - ph.age, false); g.restore(); }
const later = () => { if (!st.raf) st.raf = requestAnimationFrame(() => { st.raf = 0; dome(); plot(); }); };
function tap(e) {
  const box = $('.sk-map', st.root), r = box.getBoundingClientRect(), k = r.width / box.clientWidth || 1, x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k; box.querySelectorAll('.ob,.ob-r').forEach(q => q.remove());
  const o = (st.hit || []).map(q => [Math.hypot(q[0] - x, q[1] - y) - q[2], q]).sort((p, q) => p[0] - q[0])[0]; if (!o || o[0] > 20) return; const [X, Y, , v] = o[1]; if (v.x) return choose(v.x.id, 'map');
  box.insertAdjacentHTML('beforeend', `<i class="ob-r" style="left:${X}px;top:${Y}px"></i><div class="ob" style="left:${Math.max(80, Math.min(box.clientWidth - 80, X))}px;top:${Y}px"><b>${esc(v.star)}</b><small>${esc(T('{a}° above the horizon, {d}', { a: Math.round(v.h.alt), d: dir(v.h.az) }))}</small><small>${v.m.toFixed(1)} mag</small></div>`);
}

// ---- the camera ----
function camera(i, quiet) {
  const { root, pl } = st, near = CAMS.map(c => ({ ...c, d: km(c, pl) })).sort((a, b) => a.d - b.d).slice(0, 8), c = near[i], box = $('.cam', root), cap = $('.cam-cap', root), close = near[0].d <= FAR, go = near[0].d <= 700; st.ci = i; st.camAt = Date.now(); st.camFor = pl.id;
  $('.cam-next', root).hidden = !go; if (!go) { box.className = 'cam'; box.innerHTML = `<p>${esc(T('No public sky camera within {d} of this place.', { d: dist(700) }))}</p>`; cap.innerHTML = ''; return; }
  if (!quiet) { box.className = 'cam' + (c.round ? ' round' : ''); box.innerHTML = `<p>${esc(T('Loading…'))}</p>`; } const im = new Image(); im.alt = T('Sky camera') + ': ' + c.name; im.referrerPolicy = 'no-referrer'; const my = (st.cg = (st.cg || 0) + 1);
  im.onload = () => { if (my !== st.cg) return; box.innerHTML = c.round ? '<span class="cd n">N</span><span class="cd e">E</span><span class="cd s">S</span><span class="cd w">W</span>' : ''; if (c.round) { const q = document.createElement('div'); q.className = 'cr'; q.append(im); box.append(q); } else box.append(im); }; im.onerror = () => { if (my !== st.cg || quiet) return; st.fail = (st.fail || 0) + 1; if (st.fail < 4 && i + 1 < near.length && near[i + 1].d <= 700) camera(i + 1); else box.innerHTML = `<p>${esc(T('The camera is not sending a picture now.'))}</p>`; }; im.src = c.url + (c.url.includes('?') ? '&' : '?') + 't=' + Math.floor(Date.now() / 6e4);
  cap.innerHTML = (close ? '' : esc(T('No public sky camera within {d} of this place.', { d: dist(FAR) })) + ' ' + (i === 0 ? esc(T('The nearest one is shown instead.')) + ' ' : '')) + `<b>${esc(T('{n}, {d} away', { n: c.name, d: dist(c.d) }))}.</b> ${c.d > FAR ? esc(T('Its sky can differ from yours.')) : ''} ${c.web ? `<a href="${esc(c.web)}" target="_blank" rel="noopener noreferrer">${esc(T('Camera website'))}</a>` : ''}`;
}

// ---- the frame ----
function frame(root) {
  root.innerHTML = `<div class="sk"><div class="sk-stage"><div class="sk-map"><canvas></canvas></div><div class="cam"></div>
    <div class="sk-tl seg"><button class="btn" data-m="map">${esc(T('Sky map'))}</button><button class="btn" data-m="cam">${esc(T('Sky camera'))}</button></div>
    <div class="sk-tr only-map"><button class="btn" data-k="clouds">${esc(T('Clouds'))}</button><button class="btn" data-k="lines">${esc(T('Constellations'))}</button><button class="btn" data-k="names">${esc(T('Star names'))}</button></div><div class="sk-tr only-cam"><button class="btn cam-next">${esc(T('Another camera'))}</button></div>
    <p class="sk-cap only-map">${esc(T('Calculated from real positions, clouds from the forecast.'))}</p><p class="sk-cap cam-cap only-cam"></p>
    <div class="sk-time only-map"><button class="btn sky-now"></button><input type="range" min="0" max="1000" aria-label="${esc(T('Local time'))}"><output></output></div></div>
    <aside class="sk-side"><div class="sk-list"><div class="vh"><h2>${esc(T('Targets'))}</h2><input class="tq" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(T('Find a target'))}" aria-label="${esc(T('Find a target'))}"></div><div class="tgs"></div><div class="fl"></div><p class="tn mut"></p><div class="tg"></div></div><div class="tc" hidden></div></aside></div>`;
  $('.sk-map', root).onclick = tap; $('.tq', root).oninput = list; $('.cam-next', root).onclick = () => { st.fail = 0; camera((st.ci + 1) % 8); };
  root.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { O[b.dataset.k] = !O[b.dataset.k]; keepO(); marks(); dome(); }); root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { O.mode = b.dataset.m; keepO(); marks(); show(); });
  $('.tgs', root).onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.g) { O.on[b.dataset.g] = O.on[b.dataset.g] ? 0 : 1; list(); } else O.nm[b.dataset.n] = O.nm[b.dataset.n] ? 0 : 1; keepO(); groups(); dome(); };
  $('.tg', root).onclick = e => { const b = e.target.closest('button'); if (b) b.dataset.f ? favour(b.dataset.f) : choose(b.dataset.id); };
  $('.fl', root).onclick = e => { const b = e.target.closest('button'); if (!b) return; F[b.dataset.l] = F[b.dataset.l] ? 0 : 1; filters(); list(); $('.tg', root).scrollTop = 0; dome(); };
  $('.sk-time input', root).oninput = e => { st.auto = false; st.t = st.a + e.target.value / 1000 * (st.b - st.a); stamp(); later(); }; $('.sky-now', root).onclick = () => { st.auto = true; follow(Date.now()); stamp(); dome(); plot(); };
}
const marks = () => { st.root.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', !!O[b.dataset.k])); st.root.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === O.mode)); $('.sk', st.root).dataset.mode = O.mode; };
const show = () => { if (O.mode === 'map') dome(); else if (st.camFor !== st.pl.id || Date.now() - st.camAt > 18e4) { const same = st.camFor === st.pl.id; st.fail = same ? st.fail : 0; camera(same ? st.ci : 0, same); } };
// the time on the slider: now while the Sun is down, otherwise the start of the coming night
const follow = now => { st.on = now >= st.a && now <= st.b; if (st.auto) st.t = st.on ? now : st.n.darkStart ?? st.n.sunset ?? st.n.mid; };
function stamp() { const { root, pl, home, t, a, b } = st, two = offset(t, pl.tz) !== offset(t, home.tz); $('.sk-time input', root).value = Math.max(0, Math.min(1000, (t - a) / (b - a) * 1000)); $('.sk-time output', root).innerHTML = `<b>${time(t, pl.tz)}</b>${two ? ` <small>${esc(time(t, home.tz))}</small>` : ''}<small class="d">${esc(date(t, pl.tz))}</small>`; const q = $('.sky-now', root); q.textContent = T(st.on ? 'Now' : 'Tonight'); q.setAttribute('aria-pressed', st.auto); const ub = $('[data-l=up]', root); if (!ub) filters(); else if (ub.textContent !== upName()) ub.textContent = upName(); if (F.up && st.list) { clearTimeout(st.lw); st.lw = setTimeout(() => { if (Math.abs(st.lt - st.t) > 3e4) list(); }, 180); } }
function fit(root) { const k = $('.sk', root), m = parseFloat(getComputedStyle($('#main')).paddingBottom) || 0; k.style.height = innerWidth <= 700 || innerHeight < 480 ? '' : Math.max(420, innerHeight - (root.getBoundingClientRect().top + scrollY) - m) + 'px'; }
export async function drawSky(root, data, pl, home, o) {
  const n = night(o.now, pl.lat, pl.lon, 0, S.dark), a = n.sunset ?? n.mid - (n.alwaysDark || n.polarNight ? 12 : 8) * HOUR, b = n.sunrise ?? n.mid + (n.alwaysDark || n.polarNight ? 12 : 8) * HOUR, old = st && st.pl.id === pl.id ? st : null, same = old && Math.abs(old.n.mid - n.mid) < 6 * HOUR; // a new night starts from its beginning
  const fresh = !root.firstChild || root.dataset.l !== lang(); if (fresh) { root.dataset.l = lang(); frame(root); if (old) old.key = old.camFor = ''; }
  st = { ...(old ? { key: old.key, sky: old.sky, list: old.list, by: old.by, shown: old.shown, dark: old.dark, win: old.win, pick: old.pick, ci: old.ci, cg: old.cg, camAt: old.camAt, camFor: old.camFor } : {}), root, data, pl, home, n, a, b, auto: same ? old.auto : true, t: same ? Math.max(a, Math.min(b, old.t)) : a }; const me = st; follow(o.now); marks(); stamp(); await load(); if (me !== st) return;
  const key = [pl.id, Math.round(n.mid / HOUR), data && data.at, data && data.model, S.dark, S.clock, S.units, lang()].join(); if (st.key !== key) { prepare(); st.key = key; list(); groups(); } fit(root); panel(); show();
}
export const domeTick = now => { if (!st) return; const n = night(now, st.pl.lat, st.pl.lon, 0, S.dark); if (Math.abs(n.mid - st.n.mid) > 6 * HOUR) return drawSky(st.root, st.data, st.pl, st.home, { now }); const was = st.on; follow(now); if (st.auto || was !== st.on) { stamp(); dome(); plot(); } if (O.mode === 'cam') show(); };
