import { T, lang } from './i18n.js';
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const S = { clock: 24, units: 'c', dark: -12, motion: 1, tip: 1, cmp: 1, name: 'dasiek', lang: 'en' }; // settings, filled in by app.js
const cache = new Map();
export function dtf(o) { const k = JSON.stringify([lang(), o]); let f = cache.get(k); if (!f) cache.set(k, f = new Intl.DateTimeFormat(lang() === 'pl' ? 'pl-PL' : 'en-GB', o)); return f; }
const parts = (t, tz) => { const o = {}; let f = cache.get('p' + tz); if (!f) cache.set('p' + tz, f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })); for (const p of f.formatToParts(t)) o[p.type] = +p.value; return o; };
export const local = parts;
export const offset = (t, tz) => { const p = parts(t, tz); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000) / 6e4); }; // minutes
export const time = (t, tz, sec) => { if (t == null) return '–'; const p = parts(sec ? t : t + 3e4, tz), m = String(p.minute).padStart(2, '0') + (sec ? ':' + String(p.second).padStart(2, '0') : ''); return S.clock === 12 ? `${p.hour % 12 || 12}:${m} ${p.hour < 12 ? 'am' : 'pm'}` : `${p.hour}:${m}`; };
export const hourLabel = (t, tz) => { const h = parts(t, tz).hour; return S.clock === 12 ? (h === 0 ? '12 am' : h === 12 ? '12 pm' : String(h % 12)) : String(h); };
export const date = (t, tz, o = { weekday: 'short', day: 'numeric', month: 'short' }) => dtf({ ...o, timeZone: tz }).format(t);
export const dayKey = (t, tz) => { const p = parts(t, tz); return p.year * 1e4 + p.month * 100 + p.day; };
export const utc = m => 'UTC' + (m < 0 ? '−' : '+') + Math.floor(Math.abs(m) / 60) + (m % 60 ? ':' + String(Math.abs(m) % 60).padStart(2, '0') : '');
export const temp = c => c == null ? '–' : S.units === 'c' ? Math.round(c) + '°C' : Math.round(c * 1.8 + 32) + '°F';
export const speed = k => k == null ? '–' : S.units === 'c' ? Math.round(k) + ' km/h' : Math.round(k / 1.609) + ' mph';
export const dist = k => S.units === 'c' ? Math.round(k) + ' km' : Math.round(k / 1.609) + ' mi';
export const dur = ms => { const m = Math.round(ms / 6e4); return `${Math.floor(m / 60)} h ${m % 60} min`; };
export const km = (a, b) => { const R = Math.PI / 180, x = Math.sin(a.lat * R) * Math.sin(b.lat * R) + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.cos((a.lon - b.lon) * R); return 6371 * Math.acos(Math.min(1, x)); };
export function canvas(c, w, h) { const d = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } c.style.width = w + 'px'; c.style.height = h + 'px'; const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return g; }
export const phaseName = a => T(['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'][Math.round(a / 45) % 8]);
// Moon disc; south = seen from the southern hemisphere (turned over)
export function drawMoon(g, x, y, r, age, south) {
  g.save(); g.translate(x, y); if (south) g.rotate(Math.PI);
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = '#1d2433'; g.fill();
  const c = Math.cos(age * Math.PI / 180), wax = age < 180; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, !wax); g.ellipse(0, 0, Math.abs(c) * r, r, 0, Math.PI / 2, -Math.PI / 2, wax === c > 0); g.fillStyle = '#ece8df'; g.fill();
  g.globalAlpha = .13; g.fillStyle = '#6d6a66'; g.clip(); for (const [a, b, q] of [[-.3, -.35, .26], [.25, -.3, .2], [.05, .1, .17], [-.35, .15, .2], [.4, .1, .14], [-.05, .55, .12]]) { g.beginPath(); g.arc(a * r, b * r, q * r, 0, 7); g.fill(); }
  g.restore();
}
