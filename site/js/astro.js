// Astronomy: Sun, Moon and planet positions, rise and set times, sky brightness.
// Moon: the main terms of Meeus, "Astronomical Algorithms", ch. 47. Planets: JPL approximate elements (1800-2050).
const R = Math.PI / 180, D = 180 / Math.PI;
export const HOUR = 36e5, DAY = 864e5;
const sin = d => Math.sin(d * R), cos = d => Math.cos(d * R), mod = (a, n) => ((a % n) + n) % n;
const jd = ms => ms / DAY + 2440587.5;
const cent = ms => (jd(ms) + 69.2 / 86400 - 2451545) / 36525; // with delta T
const obliq = T => 23.439291 - 0.0130042 * T;

export function gmst(ms) { const d = jd(ms) - 2451545, T = d / 36525; return mod(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T, 360); }

function ecl2eq(lon, lat, e) {
  const sl = sin(lon), cl = cos(lon), sb = sin(lat), cb = cos(lat), se = sin(e), ce = cos(e);
  return { ra: mod(Math.atan2(sl * cb * ce - sb * se, cl * cb) * D, 360), dec: Math.asin(sb * ce + cb * se * sl) * D };
}
// J2000 -> equator of date, good to a few arcseconds for centuries around 2000
export function precess(ra, dec, ms) {
  const T = (jd(ms) - 2451545) / 36525, z1 = 0.6406161 * T, z2 = 0.6406161 * T, th = 0.5567530 * T;
  const a = cos(dec) * sin(ra + z1), b = cos(th) * cos(dec) * cos(ra + z1) - sin(th) * sin(dec), c = sin(th) * cos(dec) * cos(ra + z1) + cos(th) * sin(dec);
  return { ra: mod(Math.atan2(a, b) * D + z2, 360), dec: Math.asin(Math.max(-1, Math.min(1, c))) * D };
}

export function sun(ms) {
  const T = cent(ms), L = 280.46646 + 36000.76983 * T, M = 357.52911 + 35999.05029 * T, e = 0.016708634 - 0.000042037 * T;
  const C = (1.914602 - 0.004817 * T) * sin(M) + 0.019993 * sin(2 * M) + 0.000289 * sin(3 * M);
  const lon = L + C - 0.00569 - 0.00478 * sin(125.04 - 1934.136 * T);
  return { ...ecl2eq(lon, 0, obliq(T)), lon: mod(lon, 360), dist: 1.000001018 * (1 - e * e) / (1 + e * cos(M + C)) };
}

// D, M, M', F, longitude (1e-6 deg), distance (m)
const ML = [[0,0,1,0,6288774,-20905355],[2,0,-1,0,1274027,-3699111],[2,0,0,0,658314,-2955968],[0,0,2,0,213618,-569925],[0,1,0,0,-185116,48888],[0,0,0,2,-114332,-3149],[2,0,-2,0,58793,246158],[2,-1,-1,0,57066,-152138],[2,0,1,0,53322,-170733],[2,-1,0,0,45758,-204586],[0,1,-1,0,-40923,-129620],[1,0,0,0,-34720,108743],[0,1,1,0,-30383,104755],[2,0,0,-2,15327,10321],[0,0,1,2,-12528,0],[0,0,1,-2,10980,79661],[4,0,-1,0,10675,-34782],[0,0,3,0,10034,-23210],[4,0,-2,0,8548,-21636],[2,1,-1,0,-7888,24208],[2,1,0,0,-6766,30824],[1,0,-1,0,-5163,-8379],[1,1,0,0,4987,-16675],[2,-1,1,0,4036,-12831],[2,0,2,0,3994,-10445],[4,0,0,0,3861,-11650],[2,0,-3,0,3665,14403]];
const MB = [[0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],[2,0,-1,1,55413],[2,0,-1,-1,46271],[2,0,0,1,32573],[0,0,2,1,17198],[2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],[2,0,1,1,4200],[2,1,0,-1,-3359]];
export function moon(ms) {
  const T = cent(ms);
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T, Dm = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T;
  const M = 357.5291092 + 35999.0502909 * T, Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T, F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T;
  const E = 1 - 0.002516 * T; let l = 0, b = 0, r = 0;
  for (const [d, m, p, f, cl, cr] of ML) { const a = d * Dm + m * M + p * Mp + f * F, k = m ? E : 1; l += k * cl * sin(a); r += k * cr * cos(a); }
  for (const [d, m, p, f, cb] of MB) b += (m ? E : 1) * cb * sin(d * Dm + m * M + p * Mp + f * F);
  l += 3958 * sin(119.75 + 131.849 * T) + 1962 * sin(Lp - F);
  b += -2235 * sin(Lp) + 382 * sin(313.45 + 481266.484 * T);
  const lon = Lp + l / 1e6 - 0.00478 * sin(125.04 - 1934.136 * T), lat = b / 1e6, dist = 385000.56 + r / 1000;
  return { ...ecl2eq(lon, lat, obliq(T)), lon: mod(lon, 360), lat, dist };
}
// illuminated fraction, phase angle and age in degrees (0 new, 90 first quarter, 180 full, 270 last quarter)
export function moonPhase(ms) {
  const m = moon(ms), s = sun(ms), el = Math.acos(cos(m.lat) * cos(m.lon - s.lon)) * D, ds = s.dist * 149597871;
  const i = Math.atan2(ds * sin(el), m.dist - ds * cos(el)) * D;
  return { lit: (1 + cos(i)) / 2, i, age: mod(m.lon - s.lon, 360) };
}

const EL = { // a, e, I, L, long.peri, long.node + rates per century
  mercury: [[.38709927,.20563593,7.00497902,252.2503235,77.45779628,48.33076593],[.00000037,.00001906,-.00594749,149472.67411175,.16047689,-.12534081]],
  venus: [[.72333566,.00677672,3.39467605,181.9790995,131.60246718,76.67984255],[.0000039,-.00004107,-.0007889,58517.81538729,.00268329,-.27769418]],
  earth: [[1.00000261,.01671123,-.00001531,100.46457166,102.93768193,0],[.00000562,-.00004392,-.01294668,35999.37244981,.32327364,0]],
  mars: [[1.52371034,.0933941,1.84969142,-4.55343205,-23.94362959,49.55953891],[.00001847,.00007882,-.00813131,19140.30268499,.44441088,-.29257343]],
  jupiter: [[5.202887,.04838624,1.30439695,34.39644051,14.72847983,100.47390909],[-.00011607,-.00013253,-.00183714,3034.74612775,.21252668,.20469106]],
  saturn: [[9.53667594,.05386179,2.48599187,49.95424423,92.59887831,113.66242448],[-.0012506,-.00050991,.00193609,1222.49362201,-.41897216,-.28867794]],
  uranus: [[19.18916464,.04725744,.77263783,313.23810451,170.9542763,74.01692503],[-.00196176,-.00004397,-.00242939,428.48202785,.40805281,.04240589]],
  neptune: [[30.06992276,.00859048,1.77004347,-55.12002969,44.96476227,131.78422574],[.00026291,.00005105,.00035372,218.45945325,-.32241464,-.00508664]]
};
function helio(p, T) {
  const [a, e, I, L, w, N] = EL[p][0].map((v, i) => v + EL[p][1][i] * T), M = mod(L - w + 180, 360) - 180; let E = M + e * D * sin(M);
  for (let k = 0; k < 8; k++) E += (M - (E - e * D * sin(E))) / (1 - e * cos(E));
  const x = a * (cos(E) - e), y = a * Math.sqrt(1 - e * e) * sin(E), o = w - N;
  return [(cos(o) * cos(N) - sin(o) * sin(N) * cos(I)) * x + (-sin(o) * cos(N) - cos(o) * sin(N) * cos(I)) * y, (cos(o) * sin(N) + sin(o) * cos(N) * cos(I)) * x + (-sin(o) * sin(N) + cos(o) * cos(N) * cos(I)) * y, sin(o) * sin(I) * x + cos(o) * sin(I) * y];
}
export const PLANETS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
export function planet(p, ms) {
  const T = cent(ms), g = helio('earth', T); let h = helio(p, T), d = Math.hypot(h[0] - g[0], h[1] - g[1], h[2] - g[2]);
  h = helio(p, T - d * 0.0057755 / 36525); // light time
  const x = h[0] - g[0], y = h[1] - g[1], z = h[2] - g[2]; d = Math.hypot(x, y, z);
  const r = Math.hypot(...h), Rg = Math.hypot(...g), i = Math.acos(Math.max(-1, Math.min(1, (r * r + d * d - Rg * Rg) / (2 * r * d)))) * D, q = 5 * Math.log10(r * d);
  const mag = { mercury: -.42 + .038 * i - .000273 * i * i + 2e-6 * i ** 3, venus: -4.4 + .0009 * i + .000239 * i * i - 6.5e-7 * i ** 3, mars: -1.52 + .016 * i, jupiter: -9.4 + .005 * i, saturn: -9.2 + .044 * i, uranus: -7.19, neptune: -6.87 }[p] + q;
  const e = ecl2eq(Math.atan2(y, x) * D, Math.asin(z / d) * D, 23.4392911);
  return { ...precess(e.ra, e.dec, ms), mag, dist: d, lit: (1 + cos(i)) / 2 };
}

export function altaz(o, ms, lat, lon) {
  const H = gmst(ms) + lon - o.ra, sa = sin(lat) * sin(o.dec) + cos(lat) * cos(o.dec) * cos(H);
  return { alt: Math.asin(sa) * D, az: mod(Math.atan2(-cos(o.dec) * sin(H), sin(o.dec) * cos(lat) - cos(o.dec) * sin(lat) * cos(H)) * D, 360) };
}
// the same, prepared for drawing thousands of fixed points at one moment: fix() once a night, turner() once a picture
export const fix = p => ({ ra: p.ra * R, s: sin(p.dec), c: cos(p.dec) });
export function turner(ms, lat, lon) { const l = (gmst(ms) + lon) * R, S = sin(lat), C = cos(lat); return o => { const H = l - o.ra, ch = Math.cos(H), az = Math.atan2(-o.c * Math.sin(H), o.s * C - o.c * S * ch) * D; return { alt: Math.asin(S * o.s + C * o.c * ch) * D, az: az < 0 ? az + 360 : az }; }; }
export const sunAlt = (ms, lat, lon) => altaz(sun(ms), ms, lat, lon).alt;
export function moonPos(ms, lat, lon) { // seen from the ground, with parallax
  const m = moon(ms), a = altaz(m, ms, lat, lon); a.alt -= Math.asin(6378.14 / m.dist) * D * cos(a.alt); a.dist = m.dist; return a;
}
const moonUp = (ms, lat, lon) => { const a = moonPos(ms, lat, lon); return a.alt + 0.5667 + Math.asin(1737.4 / a.dist) * D; };

// all moments in [a, b] when f crosses zero
function cross(f, a, b, step = 10 * 6e4) {
  const out = []; let t0 = a, v0 = f(a);
  for (let t = a + step; t <= b + step - 1; t += step) {
    const v = f(t);
    if ((v0 < 0) !== (v < 0)) { let lo = t0, hi = t; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if ((f(m) < 0) === (v0 < 0)) lo = m; else hi = m; } if (hi <= b) out.push({ t: Math.round(hi), up: v > v0 }); }
    t0 = t; v0 = v;
  }
  return out;
}
export const sunCross = (a, b, lat, lon, h = -0.833) => cross(t => sunAlt(t, lat, lon) - h, a, b);
export const moonCross = (a, b, lat, lon) => cross(t => moonUp(t, lat, lon), a, b);

// the moment around t when the Sun is lowest (solar midnight)
export function solarMidnight(t, lon) {
  const f = ms => { const H = mod(gmst(ms) + lon - sun(ms).ra - 180 + 180, 360) - 180; return H; };
  let x = t; for (let k = 0; k < 4; k++) x -= f(x) / 360 * DAY; return x;
}

// The night that is on now, or the next one; k = how many nights later.
export function night(now, lat, lon, k = 0, dark = -12) {
  let mid = solarMidnight(now, lon);
  const rise = sunCross(mid, mid + DAY / 2, lat, lon).find(c => c.up);
  if (rise ? rise.t < now : mid + DAY / 2 < now) mid = solarMidnight(mid + DAY, lon);
  if (mid - now > DAY * 1.02) mid = solarMidnight(mid - DAY, lon);
  if (k) mid = solarMidnight(mid + k * DAY, lon);
  const a = mid - DAY / 2, b = mid + DAY / 2;
  const pick = h => { const c = sunCross(a, b, lat, lon, h), s = c.filter(x => !x.up && x.t <= mid + HOUR).pop(), r = c.find(x => x.up && x.t >= mid - HOUR); if (s && r && r.t <= s.t) return { a: null, b: null }; return { a: s ? s.t : null, b: r ? r.t : null }; }; // near the poles the Sun can touch the line and turn back
  const s = pick(-0.833), d = pick(dark), n = pick(-18), lowest = sunAlt(mid, lat, lon), highest = sunAlt(a, lat, lon);
  return { mid, sunset: s.a, sunrise: s.b, darkStart: d.a, darkEnd: d.b, astroStart: n.a, astroEnd: n.b, lowest,
    polarDay: lowest > -0.833, polarNight: highest < -0.833, alwaysDark: highest < dark };
}

// ---- how dark is the sky: zenith brightness in magnitudes per square arcsecond, then the faintest visible star ----
const TW = [[-18, 21.8], [-16, 21.1], [-14, 19.6], [-12, 17.6], [-10, 15.1], [-8, 12.6], [-6, 10.2], [-4, 8], [-2, 6.2], [0, 5], [5, 4], [90, 3]];
export function skyBrightness(ms, lat, lon) {
  const h = sunAlt(ms, lat, lon); let v = 21.8;
  if (h > -18) { const i = TW.findIndex(p => p[0] >= h), a = TW[i - 1], b = TW[i]; v = a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0]); }
  let flux = 10 ** (-.4 * v); const m = moonPos(ms, lat, lon), ph = moonPhase(ms);
  if (m.alt > 0) { // Krisciunas & Schaefer 1991, for the zenith
    const z = 90 - m.alt, X = x => 1 / Math.sqrt(1 - .96 * sin(x) ** 2), I = 10 ** (-.4 * (3.84 + .026 * Math.abs(ph.i) + 4e-9 * ph.i ** 4));
    const f = 10 ** 5.36 * (1.06 + cos(z) ** 2) + 10 ** (6.15 - z / 40), nl = f * I * 10 ** (-.4 * .172 * X(z)) * (1 - 10 ** (-.4 * .172));
    flux += 10 ** (-.4 * ((20.7233 - Math.log(nl / 34.08)) / .92104));
  }
  const mu = -2.5 * Math.log10(flux);
  return { mu, wash: Math.max(0, v - mu), limit: 7.93 - 5 * Math.log10(10 ** (4.316 - mu / 5) + 1), sun: h, moon: m.alt, lit: ph.lit };
}
export const jdate = jd;
