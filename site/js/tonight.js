// Tonight's schedule: the night as one picture, in the style of the Starfront status page.
import { T } from './i18n.js';
import { $, S, esc, canvas, time, hourLabel, offset, utc, date, drawMoon, local, temp, speed } from './util.js';
import { night, sunAlt, moonPos, moonPhase, moonCross, HOUR, DAY } from './astro.js';
import { nightSummary, lerp, at, windows, isClear } from './data.js';
import { roofNow } from './roof.js';
const SKY = [[-90, 7, 9, 20], [-14, 7, 9, 20], [-11, 11, 16, 40], [-8, 19, 28, 66], [-5, 32, 46, 98], [-2, 48, 66, 124], [1, 66, 90, 146], [8, 84, 116, 172], [90, 104, 146, 200]];
export const skyRGB = a => { const i = Math.max(1, SKY.findIndex(p => p[0] >= a)), p = SKY[i - 1], q = SKY[i], f = (a - p[0]) / (q[0] - p[0]); return [1, 2, 3].map(k => p[k] + (q[k] - p[k]) * f); };
// smooth noise for the clouds
const N = 256, RND = (() => { let s = 7; return Float32Array.from({ length: N * N }, () => (s = s * 16807 % 2147483647) / 2147483647); })();
const vn = (x, y) => { const a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), R = (i, j) => RND[(j & 255) * N + (i & 255)]; return (R(a, b) * (1 - u) + R(a + 1, b) * u) * (1 - v) + (R(a, b + 1) * (1 - u) + R(a + 1, b + 1) * u) * v; };
export const fbm = (x, y) => vn(x, y) * .5 + vn(x * 2.1 + 9, y * 2.1) * .27 + vn(x * 4.3, y * 4.3 + 5) * .15 + vn(x * 8.7, y * 8.7) * .08;
const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

let st = null;
export function span(n) { return [n.sunset ? n.sunset - 25 * 6e4 : Math.min(n.mid - 8 * HOUR, n.darkStart ? n.darkStart - 45 * 6e4 : 9e15), n.sunrise ? n.sunrise + 25 * 6e4 : Math.max(n.mid + 8 * HOUR, n.darkEnd ? n.darkEnd + 45 * 6e4 : 0)]; }
export function drawTonight(root, data, pl, home, o) {
  const now = o.now, n = night(now, pl.lat, pl.lon, o.k, S.dark), [a, b] = span(n), box = $('.tl', root), W = box.clientWidth, H = box.clientHeight, X = t => (t - a) / (b - a) * W, sf = pl.id === 'starfront';
  const g = canvas($('canvas', box), W, H), low = 3, cw = Math.ceil(W / low), ch = Math.ceil(H / low), img = new ImageData(cw, ch), hs = data.hours, dt = (b - a) / cw, seed = Math.floor(n.mid / DAY) * 13.7 + pl.lat;
  for (let x = 0; x < cw; x++) {
    const t = a + x * dt, al = sunAlt(Math.floor(t / 9e5) * 9e5 + 45e4, pl.lat, pl.lon), [r, gg, bb] = skyRGB(al), hi = lerp(hs, t, 'high') / 100, mi = lerp(hs, t, 'mid') / 100, lo = lerp(hs, t, 'low') / 100, to = lerp(hs, t, 'cloud') / 100, mx = Math.max(.01, hi, mi, lo), k = to / mx, lit = Math.max(0, Math.min(1, (al + 12) / 14)), glow = al > -10 && al < 6 ? 1 - Math.abs(al + 1.5) / 9 : 0;
    for (let y = 0; y < ch; y++) {
      const v = y / ch, wx = x * low / 95 + seed, fade = 1 - smooth(.72, .92, v); let R = r + glow * 120 * smooth(.55, 1, v), G = gg + glow * 58 * smooth(.6, 1, v), B = bb + glow * 8 * smooth(.6, 1, v), d = 0;
      const L = (c, y0, y1, sx, sy, f) => { c = Math.min(1, c * k); if (c < .02) return; const e = v + (fbm(wx * .8 * sx + f, f * 3 + v * 1.4) - .5) * .62, w = smooth(y0 - .3, y0 + .08, e) * (1 - smooth(y1 - .12, y1 + .24, e)); if (w <= 0) return; const q = fbm(wx * sx + v * .8, v * sy + f), z = 1.06 - c * .86; d = 1 - (1 - d) * (1 - w * smooth(z - .1, z + .34, q + .2) * (.62 + .38 * c)); };
      L(hi, -.1, .42, .75, 5, 3); L(mi, .12, .62, 1, 6, 11); L(lo, .34, .8, 1.25, 7, 23); d *= fade * .92;
      const s = .5 + .95 * fbm(wx * 1.5 + v, v * 8 + 40), cr = (96 + 72 * lit) * s, cg = (106 + 66 * lit) * s, cb = (136 + 58 * lit) * s, i = (y * cw + x) * 4;
      img.data[i] = R + (cr - R) * d; img.data[i + 1] = G + (cg - G) * d; img.data[i + 2] = B + (cb - B) * d; img.data[i + 3] = 255;
    }
  }
  const off = document.createElement('canvas'); off.width = cw; off.height = ch; off.getContext('2d').putImageData(img, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(off, 0, 0, cw * low, ch * low);
  for (let i = 0; i < W / 26; i++) { const x = RND[i * 3 + 90] * W, y = RND[i * 3 + 91] * H * .82, t = a + x / W * (b - a), al = sunAlt(t, pl.lat, pl.lon); g.globalAlpha = Math.max(0, Math.min(1, (-al - 6) / 8)) * (1 - lerp(hs, t, 'cloud') / 118); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, RND[i + 7] < .15 ? 1.6 : .9, 0, 7); g.fill(); } g.globalAlpha = 1;
  const sun = (x) => { const q = g.createRadialGradient(x, H, 8, x, H, 90); q.addColorStop(0, 'rgba(255,170,80,.55)'); q.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = q; g.fillRect(x - 90, H - 90, 180, 90); const s = g.createRadialGradient(x, H, 4, x, H, 34); s.addColorStop(0, '#ffe08a'); s.addColorStop(1, '#f7a64b'); g.fillStyle = s; g.beginPath(); g.arc(x, H, 34, Math.PI, 0); g.fill(); };
  if (n.sunset) sun(Math.max(34, X(n.sunset))); if (n.sunrise) sun(Math.min(W - 34, X(n.sunrise)));
  // the Moon's path
  const my = al => H - Math.max(0, al) / 90 * H * .92; g.setLineDash([4, 5]); g.strokeStyle = 'rgba(214,222,240,.5)'; g.lineWidth = 1.2; g.beginPath(); let pen = false; for (let x = 0; x <= W; x += 6) { const m = moonPos(a + x / W * (b - a), pl.lat, pl.lon).alt; if (m > 0) { pen ? g.lineTo(x, my(m)) : g.moveTo(x, my(m)); pen = true; } else pen = false; } g.stroke(); g.setLineDash([]);
  const mc = moonCross(a, b, pl.lat, pl.lon), rise = mc.find(c => c.up), set = mc.find(c => !c.up), ph = moonPhase(n.mid), pills = []; let mt = null;
  if (rise) mt = rise.t; else if (set) mt = Math.max(a, set.t - 40 * 6e4); else if (moonPos(n.mid, pl.lat, pl.lon).alt > 0) mt = n.mid;
  if (mt != null) { const x = Math.max(22, Math.min(W - 22, X(mt))), y = Math.min(H - 27, my(moonPos(mt, pl.lat, pl.lon).alt)); drawMoon(g, x, y, 17, ph.age, pl.lat < 0); pills.push({ x: x + 30, y: Math.max(48, y - 20), t: rise || set ? T(rise ? 'Moonrise' : 'Moonset') + ' ' + time((rise || set).t, pl.tz) : T('Moon'), s: T('{n}% lit', { n: Math.round(ph.lit * 100) }), left: x > W - 190 ? x - 30 : 0 }); }
  const vline = (t, c, w = 1) => { if (t == null || t < a || t > b) return; g.fillStyle = c; g.fillRect(X(t) - w / 2, 0, w, H); }; vline(n.darkStart, 'rgba(255,255,255,.5)'); vline(n.darkEnd, 'rgba(255,255,255,.5)'); vline(now, '#ffc933', 1.5);
  const ov = $('.tl-over', box); let h = ''; if (n.darkStart) h += `<span class="pill" style="left:${X(n.darkStart) + 8}px;top:10px">${esc(T('Night starts'))} ${time(n.darkStart, pl.tz)}</span>`; if (n.darkEnd) h += `<span class="pill" style="right:${W - X(n.darkEnd) + 8}px;top:10px">${esc(T('Night ends'))} ${time(n.darkEnd, pl.tz)}</span>`;
  for (const p of pills) h += `<span class="pill two" style="${p.left ? `right:${W - p.left}px` : `left:${p.x}px`};top:${p.y}px">${esc(p.t)}<small>${esc(p.s)}</small></span>`; ov.innerHTML = h;
  // hours in the place's time, and in home time when it differs
  const two = offset(now, pl.tz) !== offset(now, home.tz) && pl.id !== home.id, ax = $('.tl-axis', root), nh = (b - a) / HOUR, ev = W / nh < 34 ? 2 : 1, q0 = Math.ceil(a / 9e5) * 9e5; let s = '';
  for (let t = q0; t < b; t += 9e5) { const p = local(t, pl.tz); if (p.minute || p.hour % ev) continue; const x = X(t); if (x < 6 || x > W - 6) continue; s += `<span style="left:${x}px"><i></i>${hourLabel(t, pl.tz)}${two ? `<small>${time(t, home.tz).replace(/:00/, '').replace(' ', '')}</small>` : ''}</span>`; }
  ax.innerHTML = s; ax.classList.toggle('two', two); $('.tl-home', root).textContent = two ? `${home.name}: ${utc(offset(now, home.tz))}` : '';
  // now, sky opens, sky closes
  // Starfront: the same plan as on its status page, from now on and always between -12 degrees, and the real state of the roofs
  const plan = sf && data.has.roof, n12 = plan ? night(now, pl.lat, pl.lon, o.k, -12) : n, live = sf && !o.k ? roofNow(now) : null, inside = n12.darkStart && now >= n12.darkStart && now < n12.darkEnd;
  const A = Math.max(n12.darkStart ?? n.sunset ?? a, plan ? now : 0), B = n12.darkEnd ?? n.sunrise ?? b, sm = nightSummary(hs, n), win = n.polarDay ? [] : A < B ? windows(hs, A, B) : [], top = win.slice().sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, plan ? 9 : 2), mk = [];
  if (now > a && now < b) mk.push([now, 'now', T('now') + ' ' + time(now, pl.tz) + (live && inside ? ' · ' + T(live.open ? 'roof open' : 'roof closed') : '')]);
  if (plan && !win.length && A < B && !(live && live.open)) mk.push([(A + B) / 2, 'close', T('Roof stays closed')]);
  for (const w of top) { if (!plan || w[0] > now) mk.push([w[0], 'open', T(sf ? 'Roof open' : 'Sky opens') + ' ' + time(w[0], pl.tz)]); mk.push([w[1], 'close', T(sf ? 'Roof close' : 'Sky closes') + ' ' + time(w[1], pl.tz)]); }
  mk.sort((x, y) => x[0] - y[0]); const mr = $('.tl-marks', root); mr.innerHTML = mk.map(m => `<span class="${m[1]}"><svg viewBox="0 0 12 8"><path d="M1 7l5-5 5 5"/></svg>${esc(m[2])}</span>`).join('');
  const ends = [-1, -1, -1]; [...mr.children].forEach((el, i) => { const x = X(mk[i][0]), w = el.offsetWidth, flip = x + w > W, l = flip ? x - w + 7 : x - 6; el.classList.toggle('flip', flip); let r = ends.findIndex(e => l > e + 10); if (r < 0) r = 2; ends[r] = l + w; el.style.left = l + 'px'; el.style.top = r * 20 + 'px'; }); mr.style.height = Math.max(1, ends.filter(e => e >= 0).length) * 20 + 'px';
  // the sentence
  const inNight = n.darkStart && now >= n.darkStart && now < n.darkEnd; let x1 = n.polarDay ? T('The Sun does not set.') : !n.darkStart && n.alwaysDark ? T('The Sun does not rise.') : !n.darkStart ? T('It never gets fully dark this night.') + ' ' + T('Darkest around {t}.', { t: '\u0001' + time(n.mid, pl.tz) + '\u0002' }) : inNight ? T("It's night until {t}.", { t: '\u0001' + time(n.darkEnd, pl.tz) + '\u0002' }) : T('Night starts at {t}.', { t: '\u0001' + time(n.darkStart, pl.tz) + '\u0002' });
  if (n.polarNight && n.darkStart) x1 = T('The Sun does not rise.') + ' ' + x1; const cur = win.find(w => now >= w[0] && now < w[1]), nx = top.find(w => w[1] > now), tt = t => '\u0001' + time(t, pl.tz) + '\u0002'; if (!n.polarDay) x1 += ' ' + (cur && inNight ? T('The sky is good now, until about {b}.', { b: tt(cur[1]) }) : nx ? T('Good sky expected from {a} to {b}.', { a: tt(nx[0]), b: tt(nx[1]) }) : T('No good stargazing hours are expected.'));
  $('.st-line', root).innerHTML = esc(x1).replaceAll('\u0001', '<b>').replaceAll('\u0002', '</b>');
  $('.st-title', root).textContent = o.k ? T('Night of {d}', { d: date(n.mid - 8 * HOUR, pl.tz, { weekday: 'long', day: 'numeric', month: 'long' }) }) : T("Tonight's schedule");
  const state = live ? `<b class="rf ${live.open ? 'on' : ''}">${esc(live.open === live.total ? T('Roofs open') : live.open ? T('{n} of {m} roofs open', { n: live.open, m: live.total }) : T('Roofs closed'))}</b> ${esc(T('at {t}', { t: time(live.t, pl.tz) }))}. ` : '';
  $('.st-note', root).innerHTML = n.polarDay ? '' : state + esc(T(plan ? 'Roof times are worked out as on the Starfront page, which estimates them from the forecast.' : sf ? 'Roof times are estimates from the forecast. The live state is on the Starfront page.' : 'Times are estimates from the forecast: at most half the sky in cloud and little chance of rain.')) + (sf ? ` <a href="https://status.starfront.space/" target="_blank" rel="noopener">${esc(T('Starfront page'))}</a>` : '');
  $('.st-word', root).textContent = sm ? T(sm.word) + '.' + (sm.moon >= 3 && !n.polarDay ? ' ' + T('Moonlight: −{p} points.', { p: sm.moon }) : '') : ''; $('.st-set', root).innerHTML = `${esc(T('Sunset'))} <b>${time(n.sunset, pl.tz)}</b>`; $('.st-rise', root).innerHTML = `${esc(T('Sunrise'))} <b>${time(n.sunrise, pl.tz)}</b>`; $('.st-utc', root).textContent = utc(offset(n.mid, pl.tz));
  st = { root, box, a, b, W, H, data, pl, home, two }; return n;
}
export function tonightEvents(root) {
  const box = $('.tl', root), tip = $('.tl-tip', root), cur = $('.tl-cur', root), hide = () => { tip.hidden = cur.hidden = true; };
  const show = e => {
    if (!st) return; const r = box.getBoundingClientRect(), x = Math.max(0, Math.min(r.width, e.clientX - r.left)), t = st.a + x / st.W * (st.b - st.a), h = at(st.data.hours, t); if (!h) return hide(); const m = moonPos(t, st.pl.lat, st.pl.lon);
    tip.innerHTML = `<b>${time(t, st.pl.tz)}</b>${st.two ? `<small>${esc(st.home.name)}: ${time(t, st.home.tz)}</small>` : ''}<p>${esc(T('Cloud'))} ${Math.round(h.cloud)}%, ${esc(T('Rain chance').toLowerCase())} ${h.pp ?? 0}%</p><p>${temp(h.temp)}, ${esc(T('Wind').toLowerCase())} ${speed(h.wind)}, ${esc(T('Humidity').toLowerCase())} ${h.rh}%</p>${m.alt > 0 ? `<p>${esc(T('Moon'))} ${Math.round(m.alt)}°</p>` : ''}`;
    tip.hidden = cur.hidden = false; cur.style.left = x + 'px'; const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(st.W - w, x + (x + w + 16 > st.W ? -w - 12 : 12))) + 'px';
  };
  box.addEventListener('pointermove', show); box.addEventListener('pointerdown', show); box.addEventListener('pointerleave', hide); box.addEventListener('pointercancel', hide);
}
