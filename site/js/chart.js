// The Clear Sky Chart: same rows, order and block colours as cleardarksky.com, for any place on Earth.
import { T } from './i18n.js';
import { $, S, esc, canvas, local, time, date, temp, speed, offset, utc } from './util.js';
import { skyBrightness, moonPos, HOUR } from './astro.js';
const CLOUD = ['#004584', '#1E5E9D', '#3777B6', '#5594D4', '#6EADED', '#86C6C6', '#A4E4E4', '#BDFDFD', '#DBDBDB', '#F4F4F4', '#F9F9F9'];
const EC = ['#003F7F', '#4F8FCF', '#77B7F7', '#C2C2C2', '#FBFBFB'], Q = ['#F9F9F9', '#C7C7C7', '#95D5D5', '#63A3E3', '#2C6CAC', '#003F7F'];
const HUM = ['#08035D', '#3070B0', '#4E8ECE', '#71B1F1', '#80C0C0', '#09FEED', '#55FAAD', '#94FE6A', '#EAFB16', '#FEC600', '#FC8602', '#FE3401', '#EA0000', '#B70000', '#E10000'];
const TMP = ['#FC00FC', '#0000B2', '#0000EC', '#0034FE', '#0089FE', '#00D4FE', '#1EFEDE', '#FBFBFB', '#5EFE9E', '#A2FE5A', '#FEDE00', '#FE9E00', '#FE5A00', '#FE1E00', '#E20000', '#A90000', '#7E0000', '#C6C6C6'];
const PM = [[2, '#003F7F'], [5, '#4F8FCF'], [10, '#78BEC8'], [20, '#87D2C1'], [40, '#D68F87'], [60, '#C96459'], [80, '#BD3B2D'], [100, '#B51504'], [200, '#654321'], [1e9, '#37220F']];
const WIND = [[9, '#003F7F'], [19, '#2C6CAC'], [28, '#63A3E3'], [46, '#95D5D5'], [73, '#C7C7C7'], [1e9, '#F9F9F9']];
const DAYSUN = [[0, '#FFAD1C'], [2, '#FFC45C'], [5, '#FFD17F'], [9, '#FFD995'], [14, '#FFE7BC'], [19, '#FFEAC4'], [24, '#FFEFD2'], [29, '#FFF0D6'], [33, '#FFF2DC'], [91, '#FFF5E2']];
const NIGHT = [[6.5, '#000034'], [6.35, '#000046'], [6.2, '#000063'], [6.1, '#000072'], [6, '#00008B'], [5.9, '#00009C'], [5.8, '#0000AA'], [5.7, '#0013B9'], [5.6, '#001FC0'], [5.2, '#0034CC'], [4.4, '#004DDB'], [2.6, '#0074ED'], [0, '#009EFF'], [-99, '#00ACFF']];
const step = (l, v) => l.find(x => v < x[0])[1], bad = { c: '#202020', t: 'No data' };
export const darkColour = s => s.sun > -.833 ? step(DAYSUN, Math.max(s.sun, -.01)) : NIGHT.find(x => s.limit >= x[0])[1];
export const TR = ['Too cloudy to forecast', 'Poor', 'Below average', 'Average', 'Above average', 'Transparent'], SE = ['Too cloudy to forecast', 'Bad 1/5', 'Poor 2/5', 'Average 3/5', 'Good 4/5', 'Excellent 5/5'];
const cov = v => v == null ? bad : { c: CLOUD[Math.round(v / 10)], t: v < 5 ? 'Clear' : v >= 95 ? 'Overcast' : '{n}% covered', v: { n: Math.round(v) } };
const risk = (n, x) => ({ c: ['#003F7F', '#63A3E3', '#95D5D5', '#F9F9F9'][n], t: ['None', 'Low', 'Medium', 'High'][n], x });
export const ROWS = [
  { id: 'cloud', g: 'SKY', n: 'Cloud cover', f: h => cov(h.cloud) },
  { id: 'ecmwf', g: 'SKY', n: 'ECMWF cloud', f: h => h.ecmwf == null ? bad : { c: EC[Math.round(h.ecmwf / 25)], t: ['Clear Sky', 'Cloud {n}%', 'Cloud {n}%', 'Cloud {n}%', 'Overcast'][Math.round(h.ecmwf / 25)], v: { n: Math.round(h.ecmwf) } } },
  { id: 'trans', g: 'SKY', n: 'Transparency', f: h => h.trans == null ? bad : { c: Q[h.trans], t: TR[h.trans], x: h.trans ? T('estimated') : '' } },
  { id: 'see', g: 'SKY', n: 'Seeing', f: h => h.see == null ? bad : { c: Q[h.see], t: SE[h.see], x: h.see ? T('about {x}″', { x: h.seeing.toFixed(1) }) + ', ' + T('estimated') : '' } },
  { id: 'dark', g: 'SKY', n: 'Darkness', f: h => ({ c: darkColour(h.sky), t: h.sky.sun > -.833 ? 'Day' : h.sky.sun > -12 ? 'Twilight' : h.sky.moon > 0 && h.sky.limit < 6.35 ? 'Moonlight' : 'Dark', x: h.sky.sun < -6 ? T('faintest star {m} mag', { m: h.sky.limit.toFixed(1) }) : '' }) },
  { id: 'smoke', g: 'GROUND', n: 'Smoke', f: h => h.pm == null ? bad : { c: step(PM, h.pm), t: h.pm < 2 ? 'No Smoke' : '', x: 'PM2.5 ' + h.pm.toFixed(0) + ' µg/m³' } },
  { id: 'wind', g: 'GROUND', n: 'Wind', f: h => h.wind == null ? bad : { c: step(WIND, h.wind), t: '', x: speed(h.wind) } },
  { id: 'hum', g: 'GROUND', n: 'Humidity', f: h => h.rh == null ? bad : { c: HUM[Math.max(0, Math.min(14, Math.floor((h.rh - 25) / 5)))], t: '', x: Math.round(h.rh) + '%' } },
  { id: 'temp', g: 'GROUND', n: 'Temperature', f: h => h.temp == null ? bad : { c: TMP[Math.max(0, Math.min(17, Math.floor((h.temp + 40) / 5)))], t: '', x: temp(h.temp) } },
  { id: 'high', g: 'MORE', n: 'High cloud', f: h => cov(h.high) }, { id: 'mid', g: 'MORE', n: 'Middle cloud', f: h => cov(h.mid) }, { id: 'low', g: 'MORE', n: 'Low cloud', f: h => cov(h.low) },
  { id: 'pp', g: 'MORE', n: 'Rain chance', f: h => h.pp == null ? bad : { ...cov(h.pp), t: '', x: Math.round(h.pp) + '%' } },
  { id: 'dew', g: 'MORE', n: 'Dew risk', f: h => { if (h.dew == null) return bad; const d = h.temp - h.dew; return risk(d < 1.5 ? 3 : d < 3 ? 2 : d < 5 ? 1 : 0, ''); } },
  { id: 'jet', g: 'MORE', n: 'Jet stream', f: h => h.jet == null ? bad : risk(h.jet > 180 ? 3 : h.jet > 120 ? 2 : h.jet > 70 ? 1 : 0, speed(h.jet)) },
  { id: 'agree', g: 'MORE', n: 'Forecasts agree', f: h => { if (!h.models || h.spread == null) return bad; const m = h.models.filter(x => x != null), n = m.filter(x => x <= 30).length; return { c: Q[h.spread < 10 ? 5 : h.spread < 20 ? 4 : h.spread < 32 ? 3 : 2], t: h.spread < 14 ? 'Good' : h.spread < 32 ? 'Fair' : 'Weak', x: T('{n} of {m} forecasts say clear', { n, m: m.length }) }; } }
];
const DAYC = ['#98FB98', '#F0E68C', '#FA8072', '#EE44EE', '#8888FF', '#66D9D9', '#F4A460'];
export const LEGEND = () => [['Cloud cover', CLOUD, [T('Clear'), T('Overcast')]], ['ECMWF cloud', EC, [T('Clear Sky'), T('Overcast')]], ['Transparency', Q.slice().reverse(), [T('Transparent'), T('Poor'), T('Too cloudy to forecast')]], ['Seeing', Q.slice().reverse(), [T('Excellent 5/5'), T('Bad 1/5'), T('Too cloudy to forecast')]], ['Darkness', [...NIGHT.map(x => x[1]), ...DAYSUN.map(x => x[1])], [T('Dark'), T('Moonlight'), T('Twilight'), T('Day')]], ['Smoke', PM.map(x => x[1]), ['0', '500 µg/m³']], ['Wind', WIND.map(x => x[1]), ['0', speed(73)]], ['Humidity', HUM, ['25%', '100%']], ['Temperature', TMP, [temp(-40), temp(45)]]];

let st = null; // what is drawn now, for the pointer
export function drawChart(root, data, pl, home, o) {
  const from = Math.floor((o.now - HOUR) / HOUR) * HOUR, hours = data.hours.filter(h => h.t >= from).slice(0, o.long ? 168 : 85);
  const rows = ROWS.filter(r => r.g !== 'MORE' || o.more), two = offset(o.now, pl.tz) !== offset(o.now, home.tz) && pl.id !== home.id;
  const box = $('.ck-scroll', root), W = box.clientWidth, rh = innerWidth < 700 ? 20 : innerHeight > innerWidth ? 28 : innerHeight > 1000 ? 25 : innerHeight > 940 ? 21 : 18, min = matchMedia('(pointer:coarse)').matches ? 13 : 11, cw = Math.max(min, W / hours.length), w = Math.max(W, cw * hours.length);
  const gap = 8, head = two ? 62 : 44, y = {}; let Y = head, g0 = rows[0].g; for (const r of rows) { if (r.g !== g0) { Y += gap; g0 = r.g; } y[r.id] = Y; Y += rh; }
  const lab = $('.ck-labels', root); let html = `<span class="ck-day" style="top:0">${esc(T('Local time'))} <i>${utc(offset(o.now, pl.tz))}</i></span>` + (two ? `<span class="ck-day home" style="top:${head - 21}px">${esc(home.name)} <i>${utc(offset(o.now, home.tz))}</i></span>` : '');
  for (const G of ['SKY', 'GROUND', 'MORE']) { const l = rows.filter(r => r.g === G); if (l.length) html += `<b class="ck-g ${G.toLowerCase()}" style="top:${y[l[0].id]}px;height:${l.length * rh - 2}px"><em>${esc(T(G))}</em></b>`; }
  lab.innerHTML = html + rows.map(r => `<span style="top:${y[r.id]}px;height:${rh - 2}px;line-height:${rh - 2}px" data-row="${r.id}">${esc(T(r.n))}</span>`).join(''); lab.style.height = Y + 'px';
  const c = $('canvas', box), g = canvas(c, w, Y), dig = Math.min(13, cw * .95); g.textAlign = 'center'; g.textBaseline = 'middle';
  let day = -1, dayNo = -1; const lines = [];
  hours.forEach((h, i) => {
    const x = i * cw, p = local(h.t, pl.tz), first = i === 0 || p.day !== day; if (first) { dayNo++; day = p.day; if (i) lines.push(x); const left = i ? 24 : 24 - p.hour; if (left * cw > 60) { g.textAlign = 'left'; g.font = '600 12px Inter, system-ui, sans-serif'; g.fillStyle = DAYC[dayNo % 7]; g.fillText(date(h.t, pl.tz, left * cw > 150 ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric' }), x + 2, 7, left * cw - 6); g.textAlign = 'center'; } }
    g.font = `500 ${dig}px Inter, system-ui, sans-serif`; const hr = S.clock === 12 ? p.hour % 12 || 12 : p.hour, s = String(hr); g.fillStyle = DAYC[dayNo % 7];
    if (cw >= 17) g.fillText(s, x + cw / 2, 31); else if (s.length > 1) { g.fillText(s[0], x + cw / 2, 23); g.fillText(s[1], x + cw / 2, 35); } else g.fillText(s, x + cw / 2, 35);
    if (two) { const q = local(h.t, home.tz), z = String(S.clock === 12 ? q.hour % 12 || 12 : q.hour); g.fillStyle = '#7d879b'; g.font = `500 ${Math.min(10, cw * .78)}px Inter, system-ui, sans-serif`; g.fillText(z, x + cw / 2, 52); }
    for (const r of rows) {
      const v = r.f(h), yy = y[r.id];
      if (r.id === 'dark') { for (let k = 0; k < 4; k++) { const s = skyBrightness(h.t + (k + .5) * HOUR / 4, pl.lat, pl.lon); g.fillStyle = darkColour(s); g.fillRect(x + 1 + k * (cw - 2) / 4, yy, (cw - 2) / 4 + .4, rh - 4); } g.strokeStyle = 'rgba(120,140,220,.16)'; g.lineWidth = 1; g.strokeRect(x + 1.5, yy + .5, cw - 3, rh - 5); }
      else { g.fillStyle = v.c; g.fillRect(x + 1, yy, cw - 2, rh - 4); if (v === bad) { g.strokeStyle = '#444'; g.beginPath(); g.moveTo(x + 2, yy + rh - 5); g.lineTo(x + cw - 2, yy + 1); g.stroke(); } }
    }
  });
  g.fillStyle = '#FF1010'; for (const x of lines) g.fillRect(x - 1, head - 4, 2, Y - head + 2);
  const nx = (o.now - hours[0].t) / HOUR * cw; g.fillStyle = '#ffd23f'; g.fillRect(nx - 1, head - 5, 2, Y - head + 3); g.beginPath(); g.moveTo(nx - 5, head - 10); g.lineTo(nx + 5, head - 10); g.lineTo(nx, head - 3); g.fill();
  st = { root, hours, rows, y, rh, cw, pl, home, two, box, W, w, Y }; hide();
}
let pinned = false;
function hide() { if (st) { $('.ck-tip', st.root).hidden = true; $('.ck-cur', st.root).hidden = true; } pinned = false; }
function show(e) {
  if (!S.tip) return hide(); const r = $('canvas', st.box).getBoundingClientRect(), x = e.clientX - r.left, yy = e.clientY - r.top, i = Math.floor(x / st.cw), h = st.hours[i]; if (!h || yy < 0 || yy > st.Y) return hide();
  const row = st.rows.find(q => yy >= st.y[q.id] && yy < st.y[q.id] + st.rh), tip = $('.ck-tip', st.root), cur = $('.ck-cur', st.root);
  const line = q => { const v = q.f(h), s = [v.t && T(v.t, v.v), v.x].filter(Boolean).join(', '); return `<p class="${q === row ? 'on' : ''}"><i style="background:${v.c}"></i><span>${esc(T(q.n))}</span><b>${esc(s)}</b></p>`; };
  // the popup lies in columns below the grid (or above it when there is no room), so it never covers a block
  const cols = Math.max(1, Math.min(st.rows.length > 9 ? 4 : 3, Math.floor(st.root.clientWidth / 292))); tip.style.setProperty('--n', Math.ceil(st.rows.length / cols)); tip.style.left = '0px';
  tip.innerHTML = `<header><b>${esc(date(h.t, st.pl.tz))}, ${time(h.t, st.pl.tz)}</b>${st.two ? `<small>${esc(st.home.name)}: ${esc(date(h.t, st.home.tz, { weekday: 'short' }))} ${time(h.t, st.home.tz)}</small>` : ''}</header><div>${st.rows.map(line).join('')}</div>`;
  tip.hidden = cur.hidden = false; const b = st.root.getBoundingClientRect(), bx = st.box.getBoundingClientRect(); cur.style.left = bx.left - b.left + i * st.cw - st.box.scrollLeft + 'px'; cur.style.width = st.cw + 'px'; cur.style.height = st.Y + 'px'; cur.style.top = bx.top - b.top + 'px';
  const tw = tip.offsetWidth, th = tip.offsetHeight, cx = e.clientX - b.left, L = cx - tw / 2; tip.style.left = Math.max(0, Math.min(b.width - tw, L)) + 'px';
  const nav = $('#nav'), floor = getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().top : innerHeight, below = r.top + st.Y + 8, above = bx.top - th - 8; tip.style.top = (below + th <= floor - 4 || above < 4 ? below : above) - b.top + 'px';
}
export function chartEvents(root) {
  const box = $('.ck-scroll', root); let down = null;
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && st) show(e); });
  box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
  box.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  box.addEventListener('click', e => { if (!st || (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10)) return; show(e); pinned = true; });
  document.addEventListener('pointerdown', e => { if (pinned && !box.contains(e.target)) hide(); }); box.addEventListener('scroll', () => { if (pinned) hide(); });
}
