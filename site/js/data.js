// Forecast: Open-Meteo (several weather services) + own seeing, transparency and observing score.
import { skyBrightness, moonPhase, HOUR, DAY } from './astro.js';
import { roofForecast } from './roof.js';

export const LEVELS = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150, 100];
export const MODELS = [['ecmwf_ifs025', 'ECMWF', 'Europe'], ['gfs_seamless', 'GFS', 'USA'], ['icon_seamless', 'ICON', 'Germany'], ['gem_seamless', 'GEM', 'Canada']];
const SURF = ['temperature_2m', 'relative_humidity_2m', 'dew_point_2m', 'apparent_temperature', 'precipitation_probability', 'precipitation', 'weather_code', 'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'visibility', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'uv_index'];
const API = 'https://api.open-meteo.com/v1/forecast', AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';

async function get(url, ms = 20000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return await r.json(); } finally { clearTimeout(t); }
}
// the free service allows only a few requests at a time: wait and try again when it says "too many"
async function calm(url, tries = 3) { for (let i = 0; ; i++) { try { return await get(url); } catch (e) { if (i >= tries || (e.status && e.status !== 429 && e.status < 500)) throw e; await new Promise(r => setTimeout(r, 700 * 2 ** i + Math.random() * 500)); } } }

// ---- seeing: turbulence in every air layer from wind shear and temperature (Dewan et al. 1993), summed up to arcseconds ----
export function seeingArcsec(p, sfc) {
  // p: [{P, T (K), u, v (m/s), z (m)}] from the ground up
  let J = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], dz = b.z - a.z; if (!(dz > 20)) continue;
    const P = (a.P + b.P) / 2, T = (a.T + b.T) / 2, th = (x) => x.T * (1000 / x.P) ** 0.286;
    const S = Math.min(K.cap, Math.hypot(b.u - a.u, b.v - a.v) / dz), lapse = (b.T - a.T) / dz, strat = lapse > -.002 && P < 350;
    const L = .1 ** (4 / 3) * 10 ** (strat ? .506 + 50 * S : 1.64 + 42 * S), dth = Math.max(Math.log(th(b) / th(a)) / dz, 2e-6), M = 79e-6 * P / T * dth;
    J += 2.8 * M * M * L * dz * (a.z - sfc.z < 1500 ? K.low : 1);
  }
  // air near the ground: wind mixing and a warm or cold surface
  J = J * K.free + K.ground * (1 + (sfc.wind / 5) ** 2 * .35 + Math.max(0, sfc.grad) * .25);
  const k = 2 * Math.PI / 5e-7, r0 = (.423 * k * k * J) ** (-3 / 5);
  return .98 * 5e-7 / r0 * 206265;
}
export const K = { free: 2, ground: 2e-13, cap: .015, low: .25 };
export const seeingClass = s => s == null ? null : s < .9 ? 5 : s < 1.35 ? 4 : s < 2 ? 3 : s < 2.8 ? 2 : 1;

// ---- transparency: how much starlight is lost to water vapour, dust and thin high cloud (magnitudes) ----
export function extinction(h, elev) {
  const w = h.vapour ?? 15, aod = h.aod ?? .12, hi = Math.min(h.high ?? 0, 60);
  return .1 * Math.exp(-elev / 8000) + 1.086 * aod * .8 + .0085 * w + .004 * hi;
}
export const transClass = x => x == null ? null : x < .2 ? 5 : x < .27 ? 4 : x < .4 ? 3 : x < .6 ? 2 : 1;

export async function loadForecast(pl) {
  const at = `latitude=${pl.lat.toFixed(4)}&longitude=${pl.lon.toFixed(4)}`, days = 'past_days=1&forecast_days=8&timeformat=unixtime&timezone=GMT';
  const lv = LEVELS.flatMap(l => ['temperature', 'wind_speed', 'wind_direction', 'geopotential_height'].map(v => `${v}_${l}hPa`));
  const cur = 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl';
  const [m, air, roof] = await Promise.all([
    calm(`${API}?${at}&hourly=${SURF}&current=${cur}&${days}`),
    calm(`${AIR}?${at}&hourly=pm2_5,pm10,aerosol_optical_depth,dust&past_days=1&forecast_days=7&timeformat=unixtime&timezone=GMT`).catch(() => null),
    pl.id === 'starfront' ? roofForecast().catch(() => null) : null
  ]);
  const md = await calm(`${API}?${at}&hourly=cloud_cover,temperature_2m,relative_humidity_2m,dew_point_2m,wind_speed_10m&models=${MODELS.map(x => x[0])}&${days}`).catch(() => null);
  const up = await calm(`${API}?${at}&hourly=${lv},total_column_integrated_water_vapour&${days}`).catch(() => null);
  return { m, up, md, air, roof, at: Date.now() };
}

// Which forecast the clouds follow. Automatic: the average of four world models. Checked on 2026-12-30 against 2,106 hourly reports
// from 81 airports: average cloud error 19 %, one model alone 22 to 29 %. Temperature is best in the local forecast, so it stays.
export const modelFor = (pl, want = 'auto') => want === 'best' ? null : want === 'auto' ? 'mean' : want;
const setCloud = (h, c) => { const top = Math.max(h.low, h.mid, h.high); if (top > 0) for (const x of ['low', 'mid', 'high']) h[x] = Math.min(100, Math.round(h[x] * c / top)); else h.high = c; h.cloud = c; if (h.code != null && h.code <= 3) h.code = c > 80 ? 3 : c > 45 ? 2 : c > 20 ? 1 : 0; };
export function build(raw, pl, want) {
  const mdl = modelFor(pl, want);
  const { m, up, md, air } = raw, H = m.hourly, elev = Math.max(0, m.elevation ?? pl.elev ?? 0);
  const idx = o => { const x = new Map(); if (o && o.hourly) o.hourly.time.forEach((t, i) => x.set(t, i)); return x; };
  const iu = idx(up), im = idx(md), ia = idx(air), roof = raw.roof && new Map(raw.roof), hours = [];
  H.time.forEach((t, i) => {
    const g = k => H[k] ? H[k][i] : null; if (g('cloud_cover') == null) return;
    const h = { t: t * 1000, cloud: g('cloud_cover'), low: g('cloud_cover_low'), mid: g('cloud_cover_mid'), high: g('cloud_cover_high'), temp: g('temperature_2m'), feels: g('apparent_temperature'), rh: g('relative_humidity_2m'), dew: g('dew_point_2m'), pp: g('precipitation_probability'), pr: g('precipitation'), code: g('weather_code'), vis: g('visibility'), wind: g('wind_speed_10m'), wdir: g('wind_direction_10m'), gust: g('wind_gusts_10m'), uv: g('uv_index') };
    let j = im.get(t); if (j != null) { h.models = MODELS.map(([k]) => (md.hourly['cloud_cover_' + k] || [])[j] ?? null); h.ecmwf = h.models[0]; const v = h.models.filter(x => x != null); if (mdl === 'mean') { if (v.length > 1) setCloud(h, Math.round(v.reduce((x, y) => x + y) / v.length)); } else if (mdl) { const q = k => (md.hourly[k + '_' + mdl] || [])[j]; if (q('cloud_cover') != null) { setCloud(h, q('cloud_cover')); h.temp = q('temperature_2m') ?? h.temp; h.rh = q('relative_humidity_2m') ?? h.rh; h.dew = q('dew_point_2m') ?? h.dew; h.wind = q('wind_speed_10m') ?? h.wind; } }
      if (v.length > 1) { const a = v.reduce((x, y) => x + y) / v.length; h.spread = Math.sqrt(v.reduce((x, y) => x + (y - a) ** 2, 0) / v.length); h.mean = a; } }
    j = ia.get(t); if (j != null) { h.pm = air.hourly.pm2_5[j]; h.pm10 = air.hourly.pm10[j]; h.aod = air.hourly.aerosol_optical_depth[j]; h.dust = air.hourly.dust[j]; }
    j = iu.get(t); if (j != null) {
      const q = k => (up.hourly[k] || [])[j], p = []; h.vapour = q('total_column_integrated_water_vapour');
      for (const l of LEVELS) {
        const T = q(`temperature_${l}hPa`), z = q(`geopotential_height_${l}hPa`), w = q(`wind_speed_${l}hPa`), d = q(`wind_direction_${l}hPa`);
        if (T == null || z == null || w == null || z < elev + 30) continue;
        const a = (d || 0) * Math.PI / 180, s = w / 3.6; p.push({ P: l, T: T + 273.15, u: -s * Math.sin(a), v: -s * Math.cos(a), z });
      }
      if (h.vapour == null && h.dew != null) h.vapour = 1.5 * 6.112 * Math.exp(17.67 * h.dew / (h.dew + 243.5)); // from the dew point
      h.jet = Math.max(0, ...[300, 250, 200].map(l => q(`wind_speed_${l}hPa`) || 0));
      if (p.length > 5) { const lo = p[0], gr = (lo.T - 273.15 - h.temp) / Math.max(50, lo.z - elev) * 100; h.seeing = seeingArcsec(p, { wind: (h.wind || 0) / 3.6, grad: gr, z: elev }); }
    }
    h.see = h.cloud > 85 ? 0 : seeingClass(h.seeing);
    h.ext = h.vapour == null ? null : extinction(h, elev); h.trans = h.cloud > 60 ? 0 : transClass(h.ext);
    h.sky = skyBrightness(h.t + HOUR / 2, pl.lat, pl.lon);
    if (roof && roof.has(h.t)) h.roof = !!roof.get(h.t); // Starfront only
    h.score = score(h); h.good = h.score * moonFactor(h); h.clear = isClear(h);
    hours.push(h);
  });
  return { hours, cur: m.current || null, elev, raw, pl, model: mdl, at: raw.at, offline: !!raw.offline, has: { up: !!up, md: !!md, air: !!air, roof: !!roof } };
}

// "Can you open the roof?" The rule the Starfront page uses: no storm, rain chance under 30 %, at most half the sky in cloud.
// For Starfront itself the hour is already decided from the forecasts of that page (roof.js).
export const isStorm = h => h.code >= 95;
export const isClear = h => h.roof ?? (!isStorm(h) && (h.pp ?? 0) < 30 && h.cloud <= 50);
// 0-100, how good the hour is for stargazing (darkness counted separately)
export function score(h) {
  if (isStorm(h) || (h.pp ?? 0) >= 60) return 0;
  const c = h.cloud / 100, base = 100 * (1 - c) ** 1.35, tr = h.trans == null ? .85 : [.5, .6, .74, .87, .95, 1][h.trans], se = h.see == null ? .92 : [.85, .82, .88, .94, .98, 1][h.see];
  const wi = h.wind > 45 ? .6 : h.wind > 28 ? .8 : h.wind > 18 ? .93 : 1, hu = h.rh > 96 ? .85 : h.rh > 90 ? .93 : 1;
  return Math.round(base * tr * se * wi * hu * (1 - .3 * Math.min(1, (h.pp ?? 0) / 60)));
}
// moonlight hides galaxies and nebulae: a full Moon high in the sky (about 3.5 magnitudes brighter) takes more than half of the score
export const moonFactor = h => 1 - .6 * Math.min(1, h.sky.wash / 3.5);
// clear stretches in [a, b]; gaps under two hours are joined, stretches under one hour dropped
export function windows(hours, a, b, ok = isClear, join = 2) {
  const out = []; for (const h of hours) { if (h.t + HOUR <= a || h.t >= b || !ok(h)) continue; const s = Math.max(a, h.t), e = Math.min(b, h.t + HOUR), l = out[out.length - 1]; if (l && s - l[1] < join * HOUR) l[1] = e; else out.push([s, e]); }
  const l = out.filter(w => w[1] - w[0] >= HOUR), long = l.filter(w => w[1] - w[0] >= 2 * HOUR); return long.length && !hours.some(h => h.roof != null) ? long : l; // a short gap only counts when there is nothing longer
}
export const at = (hours, t) => { const i = Math.floor((t - hours[0]?.t) / HOUR); return hours[i] || null; };
// value between the hours, for smooth drawing
export function lerp(hours, t, k) { const x = (t - hours[0].t) / HOUR - .5, i = Math.max(0, Math.min(hours.length - 1, Math.floor(x))), j = Math.min(hours.length - 1, i + 1), f = Math.max(0, Math.min(1, x - i)); return (hours[i][k] ?? 0) * (1 - f) + (hours[j][k] ?? 0) * f; }
export function nightSummary(hours, n) {
  const a = n.darkStart ?? n.sunset ?? n.mid - 4 * HOUR, b = n.darkEnd ?? n.sunrise ?? n.mid + 4 * HOUR, l = hours.filter(h => h.t + HOUR > a && h.t < b); if (l.length < Math.max(1, (b - a) / HOUR - 2)) return null;
  const avg = k => { const v = l.map(h => h[k]).filter(x => x != null); return v.length ? v.reduce((x, y) => x + y) / v.length : null; };
  const cl = avg('cloud'), hi = avg('high'), st = l.some(isStorm), rain = l.filter(h => h.pp >= 50).length;
  const word = st ? 'Storms' : rain >= 2 ? (avg('temp') < 0 ? 'Snow' : 'Rain') : cl <= 25 && hi > 30 ? 'Thin high clouds' : cl <= 12 ? 'Clear' : cl <= 30 ? 'Mostly clear' : cl <= 60 ? 'Partly cloudy' : cl <= 85 ? 'Mostly cloudy' : 'Cloudy';
  const win = windows(hours, a, b).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])), best = l.reduce((x, h) => h.good > x.good ? h : x, l[0]);
  const dim = n.polarDay ? 0 : n.lowest > -6 ? .3 : n.lowest > -12 ? .6 : n.lowest > -18 ? .85 : 1; // a night that never gets dark is worth less
  const mark = k => Math.round(dim * l.map(h => h[k]).sort((x, y) => y - x).slice(0, Math.max(2, Math.ceil(l.length / 2))).reduce((x, y, _, z) => x + y / z.length, 0)), sc = mark('good'); // the better half of the night
  return { a, b, word, cloud: cl, win, best, score: sc, moon: mark('score') - sc, lit: moonPhase(n.mid).lit, low: Math.min(...l.map(h => h.temp)), spread: avg('spread'), hours: l };
}

// ---- cities ----
// the search only knows a name in the language asked for, so names in other alphabets need their own language
const ALPHABETS = [[/[\u3040-\u30ff]/, ['ja']], [/[\uac00-\ud7af]/, ['ko']], [/[\u4e00-\u9fff]/, ['zh', 'ja']], [/[\u0400-\u04ff]/, ['ru', 'uk', 'bg', 'sr']], [/[\u0370-\u03ff]/, ['el']], [/[\u0590-\u05ff]/, ['he']], [/[\u0600-\u06ff]/, ['ar', 'fa', 'ur']], [/[\u0900-\u097f]/, ['hi', 'mr', 'ne']], [/[\u0980-\u09ff]/, ['bn']], [/[\u0e00-\u0e7f]/, ['th']], [/[\u10a0-\u10ff]/, ['ka']], [/[\u0530-\u058f]/, ['hy']]];
export async function searchCity(q, lang) {
  const ask = l => get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=${l}`, 9000);
  let r = {}; for (const l of (ALPHABETS.find(a => a[0].test(q)) || [0, [lang]])[1]) { r = await ask(l); if ((r.results || []).length) break; }
  return (r.results || []).map(x => ({ id: 'g' + x.id, name: x.name, sub: [x.admin1, x.country].filter(Boolean).join(', '), cc: x.country_code, lat: x.latitude, lon: x.longitude, tz: x.timezone, elev: x.elevation, pop: x.population }));
}
