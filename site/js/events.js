// What is coming up in the sky of a place: Moon phases, meteor showers, eclipses, seasons, aurora.
import { sun, moon, moonPos, moonPhase, altaz, sunAlt, night, HOUR, DAY } from './astro.js';
const R = Math.PI / 180, wrap = a => ((a + 540) % 360 + 360) % 360 - 180;
const root = (f, a, b) => { let s = f(a); for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if ((f(m) < 0) === (s < 0)) a = m; else b = m; } return (a + b) / 2; };
const SHOWERS = [['Quadrantids', 283.15, 80], ['Lyrids', 32.32, 18], ['Eta Aquariids', 45.5, 50], ['Perseids', 140, 100], ['Orionids', 208, 20], ['Leonids', 235.27, 10], ['Geminids', 262.2, 150], ['Ursids', 270.7, 10]]; // Sun's longitude at the peak, meteors an hour
const sep = (a, b) => Math.acos(Math.min(1, Math.sin(a.alt * R) * Math.sin(b.alt * R) + Math.cos(a.alt * R) * Math.cos(b.alt * R) * Math.cos((a.az - b.az) * R))) / R;
function solar(t0, lat, lon) { // the largest eclipse seen from this place around a New Moon
  let best = null; for (let t = t0 - 4 * HOUR; t <= t0 + 4 * HOUR; t += 12e4) { const s = altaz(sun(t), t, lat, lon); if (s.alt < 0) continue; const m = moonPos(t, lat, lon), d = sep(s, m), rs = .2666 / sun(t).dist, rm = Math.asin(1737.4 / (m.dist - 6371 * Math.sin(m.alt * R))) / R, mag = (rs + rm - d) / (2 * rs); if (mag > 0 && (!best || mag > best.mag)) best = { t, mag, total: d < rm - rs, ring: d < rs - rm }; } return best;
}
function lunar(t0) { let best = null; for (let t = t0 - 3 * HOUR; t <= t0 + 3 * HOUR; t += 12e4) { const m = moon(t), s = sun(t), d = Math.hypot(wrap(m.lon - s.lon - 180) * Math.cos(m.lat * R), m.lat), pm = Math.asin(6378.14 / m.dist) / R, u = 1.018 * (.99834 * pm + .00244 - .2666 / s.dist), rm = Math.asin(1737.4 / m.dist) / R, mag = (u + rm - d) / (2 * rm); if (!best || mag > best.mag) best = { t, mag }; } return best.mag > .01 ? best : null; }
export function events(now, lat, lon, days = 400) {
  const out = [], end = now + days * DAY;
  for (const [ang, name] of [[0, 'New Moon'], [90, 'First quarter'], [180, 'Full Moon'], [270, 'Last quarter']]) { const f = t => wrap(moonPhase(t).age - ang); for (let t = now, v = f(t); t < end; t += DAY) { const w = f(t + DAY); if (v < 0 && w >= 0 && w - v < 90) { const x = root(f, t, t + DAY); if (x < now + 45 * DAY) out.push({ t: x, k: 'moon', n: name, age: ang }); if (ang === 0) { const e = solar(x, lat, lon); if (e) out.push({ t: e.t, k: 'solar', n: e.total ? 'Total solar eclipse' : e.ring ? 'Annular solar eclipse' : 'Partial solar eclipse', mag: Math.min(1, e.mag) }); } if (ang === 180) { const e = lunar(x); if (e && moonPos(e.t, lat, lon).alt > 0) out.push({ t: e.t, k: 'lunar', n: e.mag >= 1 ? 'Total lunar eclipse' : 'Partial lunar eclipse', mag: Math.min(1, e.mag) }); } } v = w; } }
  const lonAt = (L, a) => { const f = t => wrap(sun(t).lon - L); for (let t = a; t < a + 366 * DAY; t += 2 * DAY) if (f(t) < 0 && f(t + 2 * DAY) >= 0 && f(t + 2 * DAY) < 20) return root(f, t, t + 2 * DAY); return null; };
  for (const [n, L, z] of SHOWERS) { const t = lonAt(L, now - DAY / 2); if (t) out.push({ t, k: 'meteor', n, z, lit: Math.round(moonPhase(t).lit * 100) }); }
  for (const [L, a, b] of [[0, 'Spring equinox', 'Autumn equinox'], [90, 'Summer solstice', 'Winter solstice'], [180, 'Autumn equinox', 'Spring equinox'], [270, 'Winter solstice', 'Summer solstice']]) { const t = lonAt(L, now); if (t) out.push({ t, k: 'season', n: lat >= 0 ? a : b }); }
  return out.filter(e => e.t < end).sort((a, b) => a.t - b.t);
}
// ---- aurora: Kp forecast from NOAA and the magnetic latitude of the place ----
export const magLat = (lat, lon) => Math.asin(Math.sin(lat * R) * Math.sin(80.8 * R) + Math.cos(lat * R) * Math.cos(80.8 * R) * Math.cos((lon + 72.6) * R)) / R;
let kp = null, when = 0; export async function loadKp() { if (kp && Date.now() - when < 36e5) return kp; const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const j = await fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json', { signal: c.signal }).then(r => r.json()); kp = j.map(x => ({ t: +new Date(x.time_tag + 'Z'), kp: +x.kp })).filter(x => x.kp >= 0); when = Date.now(); return kp; } finally { clearTimeout(t); } }
export function aurora(list, now, lat, lon) {
  const n = night(now, lat, lon, 0, -10), m = Math.abs(magLat(lat, lon)), a = Math.max(now - 3 * HOUR, n.darkStart ?? 9e15), b = n.darkEnd ?? 0, l = list.filter(x => x.t + 3 * HOUR > a && x.t < b); if (n.polarDay || !l.length) return { level: -1, max: list.filter(x => x.t > now - 3 * HOUR && x.t < now + DAY).reduce((x, y) => Math.max(x, y.kp), 0) };
  const top = l.reduce((x, y) => y.kp > x.kp ? y : x), edge = 66.5 - 2 * top.kp; return { level: m > edge ? 2 : m > edge - 4 ? 1 : 0, max: top.kp, t: top.t, need: Math.max(0, Math.min(9, (62.5 - m) / 2)) };
}
