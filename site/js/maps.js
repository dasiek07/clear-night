// Satellite and radar for any place. Satellite: the weather satellite that sees the place best. Radar: RainViewer.
import { T } from './i18n.js';
import { $, S, esc, time, offset } from './util.js';
import { lerp } from './data.js';
const ME = 20037508.342789, R = Math.PI / 180;
const world = (lat, lon, z) => { const n = 256 * 2 ** z, s = Math.sin(Math.max(-85, Math.min(85, lat)) * R); return [(lon + 180) / 360 * n, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
const unworld = (x, y, z) => { const n = 256 * 2 ** z; return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) / R, x / n * 360 - 180]; };
const EUM = 'https://view.eumetsat.int/geoserver/', GIBS = 'https://gibs.earthdata.nasa.gov/';
const SATS = {
  west: { n: 'GOES-West', who: 'NOAA / NASA GIBS', g: 'GOES-West_ABI_GeoColor', m: 7, sub: -137 }, east: { n: 'GOES-East', who: 'NOAA / NASA GIBS', g: 'GOES-East_ABI_GeoColor', m: 7, sub: -75 },
  mtg: { n: 'Meteosat-12', who: 'EUMETSAT', w: 'mtg_fd:rgb_geocolour', p: 'mtg_fd/rgb_geocolour', sub: 0 }, iodc: { n: 'Meteosat, Indian Ocean', who: 'EUMETSAT', w: 'msg_iodc:ir108', p: 'msg_iodc/ir108', sub: 45.5 },
  noaa: { n: 'GOES', who: 'NOAA nowCOAST', ir: 1 },
  him: { n: 'Himawari', who: 'JMA / NASA GIBS', g: 'Himawari_AHI_Band13_Clean_Infrared', m: 6, sub: 140.7 }
};
const satFor = lon => lon < -106 ? 'west' : lon < -38 ? 'east' : lon < 38 ? 'mtg' : lon < 93 ? 'iodc' : 'him';
async function text(u) { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw 0; return await r.text(); } finally { clearTimeout(t); } }
async function satTimes(k, n = 9) {
  const s = SATS[k]; let end, step;
  if (s.w) { const x = await text(`${EUM}${s.p}/ows?service=WMS&version=1.3.0&request=GetCapabilities`), m = x.match(/<Dimension name="time"[^>]*default="([^"]+)"/), p = x.match(/PT(\d+)M/); end = +new Date(m[1]); step = +p[1] * 6e4; }
  else { const iso = t => new Date(t).toISOString().slice(0, 16) + ':00Z', x = await text(`${GIBS}wmts/epsg3857/best/1.0.0/${s.g}/default/GoogleMapsCompatible_Level${s.m}/all/${iso(Date.now() - 6 * 36e5)}--${iso(Date.now())}.xml`), l = [...x.matchAll(/(\d{4}-\d\d-\d\dT[\d:]+Z)\/(\d{4}-\d\d-\d\dT[\d:]+Z)\/PT(\d+)M/g)]; const all = []; for (const m of l) for (let t = +new Date(m[1]); t <= +new Date(m[2]); t += m[3] * 6e4) all.push(t); if (!all.length) throw 0; end = all.pop(); step = 6e5; const pick = [end]; for (let i = all.length - 1; i >= 0 && pick.length < n; i--) if (pick[0] - all[i] >= 2 * step - 1) pick.unshift(all[i]); return pick; }
  const g = Math.max(step, 12e5) === 12e5 && step === 6e5 ? 12e5 : 18e5; return Array.from({ length: n }, (_, i) => end - (n - 1 - i) * g);
}
// NASA's colour pictures come about an hour late. Where NOAA covers the place, its infrared pictures, minutes old, continue them
const NOAA = 'https://nowcoast.noaa.gov/geoserver/satellite/', inNoaa = p => p.lat > 13 && p.lat < 48.5 && p.lon > -178 && p.lon < -53;
async function noaaTimes() { const x = await text(`${NOAA}goes_longwave_imagery/ows?service=WMS&version=1.3.0&request=GetCapabilities`), l = x.match(/<Dimension name="time"[^>]*>([^<]*)</)[1].split(',').map(s => +new Date(s.trim())).filter(t => t > 0).sort((a, b) => a - b), end = l[l.length - 1]; if (!end || Date.now() - end > 54e5) throw 0; return [60, 40, 20, 0].map(m => l.reduce((p, t) => Math.abs(t - end + m * 6e4) < Math.abs(p - end + m * 6e4) ? t : p, end)).filter((t, i, a) => a.indexOf(t) === i); }
const satURL = (k, t, b, w, h) => { const s = SATS[k], q = `service=WMS&version=1.3.0&request=GetMap&styles=&crs=EPSG:3857&width=${w}&height=${h}&bbox=${b.map(x => x.toFixed(0)).join(',')}&format=image/jpeg&time=${new Date(t).toISOString().slice(0, 19)}Z`; if (s.ir) return `${NOAA}wms?${q}&bgcolor=0x46464a&layers=goes_longwave_imagery`; return s.w ? `${EUM}wms?${q}&layers=${s.w}` : `${GIBS}wms/epsg3857/best/wms.cgi?${q}&layers=${s.g}`; };

// own world map (Natural Earth): needs no map service and no key
let W = null; const loadWorld = async () => { if (W) return W; const j = await fetch('data/world.json').then(r => r.json()), un = l => l.map(a => { const p = []; let x = 0, y = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; const w = world(y / 100, x / 100, 0); p.push(w[0], w[1]); x0 = Math.min(x0, w[0]); x1 = Math.max(x1, w[0]); y0 = Math.min(y0, w[1]); y1 = Math.max(y1, w[1]); } return { p, b: [x0, y0, x1, y1] }; }); return W = { land: un(j.land), lakes: un(j.lakes), borders: un(j.borders), states: un(j.states), cities: j.cities }; };
function sheet(w, h, z) { const c = document.createElement('canvas'), d = Math.min(2, devicePixelRatio || 1); c.width = w * d; c.height = h * d; c.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;z-index:${z}`; c.getContext('2d').scale(d, d); return c; }
function trace(g, l, s, x0, y0, w, h) { g.beginPath(); for (const off of [-256, 0, 256]) for (const { p, b } of l) { if ((b[2] + off) * s < x0 || (b[0] + off) * s > x0 + w || b[3] * s < y0 || b[1] * s > y0 + h) continue; g.moveTo((p[0] + off) * s - x0, p[1] * s - y0); for (let i = 2; i < p.length; i += 2) g.lineTo((p[i] + off) * s - x0, p[i + 1] * s - y0); } }
class Map {
  constructor(el, kind) {
    this.el = el; this.kind = kind; this.frames = []; this.i = 0; this.gen = 0;
    el.innerHTML = `<div class="map" tabindex="0" role="application" aria-label="${esc(T(kind === 'sat' ? 'Satellite' : 'Radar'))}"><div class="lay"></div><div class="pin"><b></b></div><div class="mm"></div><div class="mz"><button data-z="1"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button><button data-z="-1"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button><button data-z="0"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/></svg></button></div></div><div class="mctl"><button class="ib play"></button><input type="range" min="0" max="0" value="0" aria-label="${esc(T('Local time'))}"><output></output></div><p class="attr"></p>`;
    this.box = $('.map', el); this.lay = $('.lay', el); this.rng = $('input', el); this.out = $('output', el); this.pin = $('.pin', el);
    [['Zoom in', 0], ['Zoom out', 1], ['Back to the place', 2]].forEach(([t, i]) => { const b = el.querySelectorAll('.mz button')[i]; b.title = T(t); b.setAttribute('aria-label', T(t)); });
    $('.mz', el).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const z = +b.dataset.z; if (z) this.zoom(z); else { this.lat = this.pl.lat; this.lon = this.pl.lon; this.z = this.z0; this.draw(); } });
    $('.mz', el).addEventListener('pointerdown', e => e.stopPropagation());
    $('.play', el).addEventListener('click', () => this.play(!this.on)); this.rng.addEventListener('input', () => { this.play(false); this.moved = true; this.show(+this.rng.value); });
    const P = new globalThis.Map(); let sx = 0, sy = 0, dx = 0, dy = 0, pinch = 0, sc = 1;
    this.box.addEventListener('pointerdown', e => { if (e.button) return; this.box.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) { sx = e.clientX; sy = e.clientY; dx = dy = 0; sc = 1; } else { const [a, b] = [...P.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    this.box.addEventListener('pointermove', e => { if (!P.has(e.pointerId)) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1 && !pinch) { dx = e.clientX - sx; dy = e.clientY - sy; } else if (P.size === 2) { const [a, b] = [...P.values()]; sc = Math.hypot(a[0] - b[0], a[1] - b[1]) / (pinch || 1); } this.move(dx, dy, sc); });
    const up = e => { if (!P.delete(e.pointerId) || P.size) return; if (pinch) { pinch = 0; const z = Math.round(Math.log2(sc)) || (sc > 1.25 ? 1 : sc < .8 ? -1 : 0); this.zoom(z, 1); } else if (Math.hypot(dx, dy) > 3) { const [x, y] = world(this.lat, this.lon, this.z); [this.lat, this.lon] = unworld(x - dx, y - dy, this.z); this.fixLon(); this.draw(); } else this.move(0, 0, 1); dx = dy = 0; sc = 1; };
    this.box.addEventListener('pointerup', up); this.box.addEventListener('pointercancel', up);
    let wt = 0; this.box.addEventListener('wheel', e => { e.preventDefault(); if (Date.now() - wt < 260) return; wt = Date.now(); this.zoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
    this.box.addEventListener('keydown', e => { const k = { ArrowLeft: [-80, 0], ArrowRight: [80, 0], ArrowUp: [0, -80], ArrowDown: [0, 80] }[e.key]; if (k) { e.preventDefault(); const [x, y] = world(this.lat, this.lon, this.z); [this.lat, this.lon] = unworld(x + k[0], y + k[1], this.z); this.fixLon(); this.draw(); } else if (e.key === '+' || e.key === '=') this.zoom(1); else if (e.key === '-') this.zoom(-1); });
  }
  fixLon() { this.lon = (this.lon + 540) % 360 - 180; this.lat = Math.max(-80, Math.min(80, this.lat)); }
  zoom(d, force) { const z = Math.max(this.kind === 'sat' ? 3 : 3, Math.min(this.kind === 'sat' ? 8 : 7, this.z + d)); if (z === this.z && !force) return; this.z = z; this.draw(); }
  move(x, y, s) { const w = this.box.clientWidth / 2, h = this.box.clientHeight / 2; this.lay.style.transform = `translate(${x + w * (1 - s)}px,${y + h * (1 - s)}px) scale(${s})`; this.place(x, y, s); }
  place(dx = 0, dy = 0, s = 1) { const w = this.box.clientWidth, h = this.box.clientHeight, a = world(this.lat, this.lon, this.z), b = world(this.pl.lat, this.pl.lon, this.z), n = 256 * 2 ** this.z; let x = b[0] - a[0]; if (x > n / 2) x -= n; if (x < -n / 2) x += n; this.pin.style.left = w / 2 + x * s + dx + 'px'; this.pin.style.top = h / 2 + (b[1] - a[1]) * s + dy + 'px'; }
  async open(pl, home, data) {
    this.pl = pl; this.home = home; this.data = data; this.lat = pl.lat; this.lon = pl.lon; this.z0 = this.kind === 'sat' ? (innerWidth < 700 ? 5 : 6) : innerWidth < 700 ? 6 : 7; this.z = this.z0; this.gen++; const gen = this.gen;
    $('.pin b', this.el).textContent = pl.name; this.play(false); this.moved = false; this.times = null; this.note(T('Loading…')); this.lay.innerHTML = ''; this.place();
    try {
      await loadWorld(); if (gen !== this.gen) return;
      if (this.kind === 'sat') { this.sat = satFor(pl.lon); const t = await satTimes(this.sat).catch(async () => { if (this.sat === 'iodc' || this.sat === 'mtg') return satTimes(this.sat); throw 0; }), ir = inNoaa(pl) ? await noaaTimes().catch(() => []) : []; if (gen !== this.gen) return; this.col = ir.length ? t.filter(x => x < ir[0] - 6e5) : t; this.times = [...this.col, ...ir]; this.msg = Math.abs(pl.lat) > 66 ? T('Satellites see this far north or south only at a low angle.') : ''; const s = SATS[this.sat]; $('.attr', this.el).textContent = `${s.n} · ${s.who}`; }
      else {
        const j = JSON.parse(await text('https://api.rainviewer.com/public/weather-maps.json')); if (gen !== this.gen) return; this.rv = j.host; this.paths = j.radar.past.filter((_, i, l) => (l.length - 1 - i) % 2 === 0 || l.length < 8); this.times = this.paths.map(p => p.time * 1000);
        $('.attr', this.el).innerHTML = `Radar: <a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a> · Natural Earth`;
        this.msg = ''; const cov = await this.covered(); if (gen !== this.gen) return; this.cov = cov; if (!cov) await this.forecast(gen); if (gen !== this.gen) return;
      }
      this.rng.max = this.times.length - 1; this.i = this.times.length - 1; if (this.fc) this.i = this.fc.now; this.draw();
    } catch (e) { if (gen === this.gen) { this.note(T(this.kind === 'sat' ? 'Satellite pictures are not available right now.' : 'The radar is not available right now.')); this.out.textContent = ''; } }
  }
  // is there a radar at the place? The coverage picture is dark where radars do not reach
  async covered() { this.fc = null; try { const z = 6, [x, y] = world(this.pl.lat, this.pl.lon, z), im = await pic(`${this.rv}/v2/coverage/0/256/${z}/${Math.floor(x / 256)}/${Math.floor(y / 256)}/0/0_0.png`), c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(im, -Math.floor(x % 256), -Math.floor(y % 256)); return g.getImageData(0, 0, 1, 1).data[3] < 40; } catch (e) { return true; } }
  // no radar: rain from the forecast on a grid around the place
  async forecast(gen) {
    const n = 9, la = [], lo = [], step = 1.1; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { la.push(Math.max(-89, Math.min(89, this.pl.lat + ((n - 1) / 2 - i) * step)).toFixed(2)); lo.push(((this.pl.lon + (j - (n - 1) / 2) * step / Math.max(.3, Math.cos(this.pl.lat * R)) + 540) % 360 - 180).toFixed(2)); }
    const j = JSON.parse(await text(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=precipitation&past_hours=3&forecast_hours=12&timeformat=unixtime&timezone=GMT`)); if (gen !== this.gen) return;
    this.times = j[0].hourly.time.map(t => t * 1000); this.fc = { n, step, v: j.map(x => x.hourly.precipitation), now: 3 }; this.msg = T('No radar covers this area. Forecast rain is shown instead.'); $('.attr', this.el).innerHTML += ' · Open-Meteo';
  }
  note(t) { $('.mm', this.el).innerHTML = t ? `<span>${esc(t)}</span>` : ''; }
  draw() {
    if (!this.times) return; clearTimeout(this.dt); this.move(0, 0, 1); this.gd = (this.gd || 0) + 1; const gd = this.gd, w = this.box.clientWidth, h = this.box.clientHeight; if (!w) return;
    const old = [...this.lay.children], [cx, cy] = world(this.lat, this.lon, this.z), n = 256 * 2 ** this.z, x0 = cx - w / 2, y0 = cy - h / 2, add = []; this.fr = this.times.map(() => []); this.ok = this.times.map(() => 0);
    const img = (src, x, y, a, b, cls, fi, z) => { const i = new Image(); i.decoding = 'async'; i.alt = ''; if (cls) i.className = cls; i.style.cssText = `left:${x}px;top:${y}px;width:${a}px;height:${b}px;z-index:${z || 0}`; i.onerror = () => { i.remove(); if (fi != null && this.kind === 'sat') { this.ok[fi] = -1; if (gd === this.gd) this.better(); } }; if (this.kind === 'sat') i.crossOrigin = 'anonymous'; i.onload = () => { if (fi == null || this.ok[fi] < 0) return; if (this.kind === 'sat' && blank(i)) { this.ok[fi] = -1; i.remove(); if (gd === this.gd) this.better(); return; } this.ok[fi]++; if (this.kind === 'sat' && gd === this.gd) this.better(); }; i.dataset.s = src; add.push(i); if (fi != null) this.fr[fi].push(i); return i; };
    const tiles = (f, cls, fi, z) => { const m = 2 ** this.z; for (let ty = Math.max(0, Math.floor(y0 / 256)); ty <= Math.min(m - 1, Math.floor((y0 + h) / 256)); ty++) for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + w) / 256); tx++) img(f((tx % m + m) % m, ty), tx * 256 - x0, ty * 256 - y0, 256, 256, cls, fi, z); };
    const order = this.times.map((_, i) => i).sort((a, b) => (b === this.i) - (a === this.i) || b - a);
    if (this.kind === 'sat') {
      // a view across the date line is put together from two pictures
      const X = x => x / n * 2 * ME - ME, Y = y => ME - y / n * 2 * ME, q = Math.min(1, 1100 / Math.max(w, h)), parts = [];
      for (const k of [-1, 0, 1]) { const a = Math.max(x0, k * n), b = Math.min(x0 + w, (k + 1) * n); if (b - a > 1) parts.push([a - x0, b - a, [X(a - k * n), Y(y0 + h), X(b - k * n), Y(y0)]]); } parts.sort((a, b) => b[1] - a[1]);
      const sa = SATS[this.sat];
      const split = sa.g && (parts.length > 1 || Math.min(x0, n - x0 - w) < n / 90), whole = i => { const ir = i >= this.col.length; parts.forEach(([l, pw, bb], k) => { const e = img(satURL(ir ? 'noaa' : this.sat, this.times[i], bb, Math.max(1, Math.round(pw * q)), Math.round(h * q)), l, 0, pw, h, ir ? 'fr ir' : 'fr', k ? null : i, 1); if (k) this.fr[i].push(e); }); };
      if (split) { // whole pictures break near the date line, single tiles do not
        const tz = Math.min(this.z, sa.m), k = 2 ** (this.z - tz), T0 = 256 * k, m = 2 ** tz, mx = Math.floor(cx / T0), my = Math.floor(cy / T0);
        for (const i of order) if (i >= this.col.length) whole(i); else for (let ty = Math.max(0, Math.floor(y0 / T0)); ty <= Math.min(m - 1, Math.floor((y0 + h) / T0)); ty++) for (let tx = Math.floor(x0 / T0); tx <= Math.floor((x0 + w) / T0); tx++) { const c = tx === mx && ty === my, e = img(`${GIBS}wmts/epsg3857/best/${sa.g}/default/${new Date(this.times[i]).toISOString().slice(0, 19)}Z/GoogleMapsCompatible_Level${sa.m}/${tz}/${ty}/${(tx % m + m) % m}.png`, tx * T0 - x0, ty * T0 - y0, T0, T0, 'fr', c ? i : null, 1); if (!c) this.fr[i].push(e); }
      } else order.forEach(whole);
      add.push(this.lines(w, h, x0, y0, true));
    } else {
      const hd = devicePixelRatio > 1.3, b = sheet(w, h, 0), g = b.getContext('2d'), s = 2 ** this.z; g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h); trace(g, W.land, s, x0, y0, w, h); g.fillStyle = '#1b2130'; g.fill('evenodd'); trace(g, W.lakes, s, x0, y0, w, h); g.fillStyle = '#0b1220'; g.fill('evenodd'); add.push(b);
      if (this.fc) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.className = 'fc'; c.style.cssText = 'position:absolute;inset:0;z-index:1'; this.fcc = c; add.push(c); }
      else for (const i of order) tiles((x, y) => `${this.rv}${this.paths[i].path}/${hd ? 512 : 256}/${this.z}/${x}/${y}/2/1_1.png`, 'fr', i, 1);
      add.push(this.lines(w, h, x0, y0, false));
    }
    this.lay.append(...add); add.forEach((i, k) => { if (i.dataset.s) setTimeout(() => { if (gd === this.gd) i.src = i.dataset.s; }, k > 26 ? (k - 26) * 12 : 0); });
    setTimeout(() => old.forEach(o => o.remove()), old.length ? 700 : 0); this.note(this.msg); this.show(this.i); this.place();
  }
  lines(w, h, x0, y0, sat) {
    const c = sheet(w, h, 2), g = c.getContext('2d'), s = 2 ** this.z, n = 256 * s; g.lineJoin = 'round';
    for (const [k, col, lw] of [['states', sat ? 'rgba(255,255,255,.5)' : 'rgba(170,185,215,.3)', .8], ['land', sat ? 'rgba(255,255,255,.8)' : 'rgba(170,185,215,.55)', 1], ['borders', sat ? 'rgba(255,255,255,.85)' : 'rgba(200,212,235,.7)', 1.2]]) { trace(g, W[k], s, x0, y0, w, h); g.strokeStyle = col; g.lineWidth = lw; g.stroke(); }
    const used = [], p = world(this.pl.lat, this.pl.lon, this.z), px = p[0] - x0, py = p[1] - y0; used.push([px - 14, py - 16, px + 60 + this.pl.name.length * 7.5, py + 16], [w - 62, 0, w, 160]); /* the pin and the buttons */ g.textBaseline = 'middle'; let k = 0; const max = Math.max(6, w * h / 15000);
    for (const [la, lo, name, r] of W.cities) { if (r > this.z + 2 || k >= max) break; const q = world(la, lo, this.z); let x = q[0] - x0; if (x < 0) x += n; else if (x > n) x -= n; const y = q[1] - y0; if (x < 4 || x > w - 20 || y < 8 || y > h - 8) continue; const big = r <= 2; g.font = `${big ? 600 : 500} ${big ? 12.5 : 11.5}px Inter,system-ui,sans-serif`; const tw = g.measureText(name).width, R = x + 8 + tw > w ? -1 : 1, bx = [R > 0 ? x - 4 : x - 10 - tw, y - 9, R > 0 ? x + 10 + tw : x + 4, y + 9]; if (used.some(u => bx[0] < u[2] && bx[2] > u[0] && bx[1] < u[3] && bx[3] > u[1])) continue; used.push(bx); k++; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(5,8,15,.85)'; g.textAlign = R > 0 ? 'left' : 'right'; g.strokeText(name, x + 6 * R, y); g.fillStyle = big ? '#f3f6fc' : '#cbd3e3'; g.fillText(name, x + 6 * R, y); }
    return c;
  }
  // the newest picture is sometimes missing: show the newest one that has arrived
  better() { if (this.on || this.moved) return; let i = this.times.length - 1; while (i > 0 && this.ok[i] < 0) i--; if (this.ok[i] >= 0 && i !== this.i) this.show(i); if (this.ok.every(x => x < 0)) this.note(T('Satellite pictures are not available right now.')); }
  show(i) {
    this.i = i; this.rng.value = i; if (!this.fr) return; this.fr.forEach((l, k) => l.forEach(e => e.classList.toggle('on', k === i)));
    const t = this.times[i], two = offset(t, this.pl.tz) !== offset(t, this.home.tz); this.out.innerHTML = time(t, this.pl.tz) + (two ? ` <small class="mut">${esc(time(t, this.home.tz))}</small>` : ''); if (this.fc) this.paint();
    if (this.kind === 'sat' && this.col) { const ir = i >= this.col.length, s = SATS[ir ? 'noaa' : this.sat]; $('.attr', this.el).textContent = `${s.n} · ${s.who}${ir || /iodc|him/.test(this.sat) ? ' · ' + T('infrared, clouds are white') : ''}`; }
  }
  paint() {
    const c = this.fcc, g = c.getContext('2d'), { n, step, v } = this.fc, k = this.i; g.clearRect(0, 0, c.width, c.height); const s = document.createElement('canvas'); s.width = s.height = n; const q = s.getContext('2d');
    v.forEach((l, i) => { const p = l[k] || 0; if (p < .1) return; q.fillStyle = p < .5 ? 'rgba(110,190,230,.55)' : p < 2 ? 'rgba(0,140,200,.75)' : p < 5 ? 'rgba(255,220,0,.8)' : 'rgba(255,80,30,.85)'; q.fillRect(i % n, Math.floor(i / n), 1, 1); });
    const half = n / 2 * step, lw = half / Math.max(.3, Math.cos(this.pl.lat * R)), a = world(this.lat, this.lon, this.z), p = world(Math.min(84, this.pl.lat + half), this.pl.lon - lw, this.z), r = world(Math.max(-84, this.pl.lat - half), this.pl.lon + lw, this.z); g.imageSmoothingQuality = 'high'; g.drawImage(s, p[0] - a[0] + c.width / 2, p[1] - a[1] + c.height / 2, r[0] - p[0], r[1] - p[1]);
  }
  play(on) { this.on = on; clearInterval(this.tm); const b = $('.play', this.el); b.innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>'; b.setAttribute('aria-label', T(on ? 'Pause' : 'Play')); if (on) { let hold = 0; this.tm = setInterval(() => { if (document.hidden || !this.times) return; if (this.i === this.times.length - 1 && hold++ < 2) return; hold = 0; let k = this.i; for (let c = 0; c < this.times.length; c++) { k = (k + 1) % this.times.length; if (this.fc || this.ok[k] > 0) break; } this.show(k); }, 420); } }
}
// an empty (all black or all white) picture
function blank(i) { try { const c = document.createElement('canvas'); c.width = 16; c.height = 12; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, 16, 12); const d = g.getImageData(0, 0, 16, 12).data; let lo = 255, hi = 0; for (let k = 0; k < d.length; k += 4) { const v = (d[k] + d[k + 1] + d[k + 2]) / 3; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi < 9 || lo > 250; } catch (e) { return false; } }
const pic = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
let A = null, B = null;
export function drawMaps(root, data, pl, home) {
  if (!root.dataset.l || root.dataset.l !== T('Maps')) { root.dataset.l = T('Maps'); root.innerHTML = `<div class="two-col"><div><div class="vh"><h2>${esc(T('Satellite'))}</h2><span class="mut gps"></span></div><div class="m1"></div></div><div><div class="vh"><h2>${esc(T('Radar'))}</h2><span class="scale">${esc(T('Low'))}<i></i>${esc(T('High'))}</span></div><div class="m2"></div></div></div>`; A = new Map($('.m1', root), 'sat'); B = new Map($('.m2', root), 'radar'); }
  $('.gps', root).textContent = `${pl.lat.toFixed(4)}, ${pl.lon.toFixed(4)}`; const key = pl.id + '|' + home.id + '|' + S.clock, age = Date.now() - (A.when || 0); if (A.key === key && age < 6e5) { A.draw(); B.draw(); return; } A.key = key; A.when = Date.now(); A.open(pl, home, data); B.open(pl, home, data);
}
// left open: new pictures every 10 minutes, unless the maps are being used
export function mapsTick(data, pl, home) { if (!A || Date.now() - (A.when || 0) < 6e5 || [A, B].some(m => m.on || m.moved || !m.pl || m.lat !== m.pl.lat || m.lon !== m.pl.lon || m.z !== m.z0)) return; drawMaps($('#v-maps'), data, pl, home); }
export function stopMaps() { A && A.play(false); B && B.play(false); }
export { satFor };
