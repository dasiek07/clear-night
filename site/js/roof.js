// Starfront's roof. Their status page works out "Roof open" and "Roof close" in the visitor's browser from three forecasts.
// The same forecasts and the same rule are used here, so the times match the page. Every other place uses the app's own clouds.
const HOUR = 36e5, T = 12000;
const CLEARSKY = 'https://starfront-announcements.slack-announcer.workers.dev/clearsky.json';
const NWS = 'https://api.weather.gov/gridpoints/SJT/115,58/forecast/hourly';
const LAYERS = 'https://api.open-meteo.com/v1/forecast?latitude=31.5469&longitude=-99.3819&hourly=cloud_cover_low,cloud_cover_mid,cloud_cover_high&timeformat=unixtime&forecast_days=5';
const LIVE = 'https://raw.githubusercontent.com/dasiek07/clear-night/live/roof.json';
async function json(u, o) { const c = new AbortController(), t = setTimeout(() => c.abort(), T); try { const r = await fetch(u, { ...o, signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); } }

// how much of the sky the words of the US weather service mean
export const cover = s => { s = s.toLowerCase(); return /thunder|rain|showers|drizzle|snow|sleet/.test(s) ? 90 : /mostly cloudy/.test(s) ? 75 : /partly (cloudy|sunny)/.test(s) ? 45 : /mostly (clear|sunny)/.test(s) ? 20 : /cloudy|overcast|fog/.test(s) ? 95 : /clear|sunny/.test(s) ? 0 : null; };
// one list of hours: rain and storms from the weather service, clouds from the Clear Sky Chart when there is one, thin high cloud taken out
export function merge(sky, nws, layers) {
  const m = new Map(); for (const x of nws || []) m.set(x.t, { ...x });
  for (const x of sky || []) { const h = m.get(x.t); if (h) h.cloud = x.cloud ?? h.cloud; else m.set(x.t, { t: x.t, cloud: x.cloud, rain: 0, storm: false }); }
  for (const x of layers || []) { const h = m.get(x.t), lo = Math.max(x.low, x.mid); if (!h || lo + x.high <= 0) continue; h.cloud = Math.round((h.cloud ?? Math.max(lo, x.high)) * (1 - x.high / (x.high + lo))); }
  return [...m.values()].sort((a, b) => a.t - b.t);
}
export const roofOk = h => !h.storm && h.rain < 30 && (h.cloud ?? 100) <= 50;
export async function roofForecast() {
  const [sky, nws, layers] = await Promise.all([
    json(CLEARSKY).then(j => j.hours.map(x => ({ t: +new Date(x.time), cloud: x.cloudCover }))).catch(() => null),
    json(NWS, { headers: { Accept: 'application/geo+json' } }).then(j => j.properties.periods.map(x => ({ t: +new Date(x.startTime), cloud: cover(x.shortForecast), rain: x.probabilityOfPrecipitation?.value ?? 0, storm: /thunder/i.test(x.shortForecast) }))).catch(() => null),
    json(LAYERS).then(j => j.hourly.time.map((t, i) => ({ t: t * 1000, low: j.hourly.cloud_cover_low[i] ?? 0, mid: j.hourly.cloud_cover_mid[i] ?? 0, high: j.hourly.cloud_cover_high[i] ?? 0 }))).catch(() => null)
  ]);
  const l = merge(sky, nws, layers); return l.length ? l.map(h => [h.t, roofOk(h) ? 1 : 0]) : null;
}

// ---- is the roof open now? Their page may be read by a browser only on their own site, so a job on GitHub reads it every few minutes ----
let live = null, asked = 0;
export async function loadRoof() { if (Date.now() - asked < 12e4) return live; asked = Date.now(); try { const j = await json(LIVE, { cache: 'no-cache' }); if (j.total > 0) live = { t: +new Date(j.checked), open: j.open, total: j.total }; } catch (e) {} return live; }
export const roofNow = now => live && now - live.t < 1.5 * HOUR ? live : null; // an older answer says nothing about now
