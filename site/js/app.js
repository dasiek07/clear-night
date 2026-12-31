// DasiekSky: the frame around the views. Places, clocks, settings, loading, drawing.
import { T, lang, setLang } from './i18n.js';
import { $, S, esc, time, date, offset, utc, temp, canvas, drawMoon, phaseName } from './util.js';
import { night, moonPhase, HOUR } from './astro.js';
import { loadForecast, build, searchCity, nightSummary } from './data.js';
import { drawChart, chartEvents, LEGEND } from './chart.js';
import { drawTonight, tonightEvents } from './tonight.js';
import { drawSky, domeTick } from './sky.js';
import { drawMaps, stopMaps, mapsTick } from './maps.js';
import { drawCompare } from './compare.js';
import { drawWeather } from './weather.js';
import { loadRoof } from './roof.js';

const STARFRONT = { id: 'starfront', name: 'Starfront Observatories', sub: 'Rockwood, Texas, USA', lat: 31.546934, lon: -99.381944, tz: 'America/Chicago', elev: 471, fixed: 1 };
const BIALYSTOK = { id: 'g776069', name: 'Białystok', sub: 'Podlaskie, Polska', lat: 53.13333, lon: 23.16433, tz: 'Europe/Warsaw', elev: 135, fixed: 1 };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
Object.assign(S, { lang: 'en', model: 'auto' }, read('cn.set', {})); setLang(S.lang);
let places = read('cn.places', [STARFRONT, BIALYSTOK]), cur = places.find(p => p.id === read('cn.cur', 'starfront')) || places[0], home = read('cn.home', null) || BIALYSTOK, view = 'tonight', k = 0, chart = read('cn.chart', { more: false, long: false, legend: false, orig: false });
const DATA = new Map(), busy = new Map(); let install = null;
const VIEWS = [['tonight', 'Night', '<path d="M20 14.5A8.5 8.5 0 1 1 10.2 4a7 7 0 0 0 9.8 10.5z"/>'], ['weather', 'Weather', '<path d="M7 18.5h10a4 4 0 0 0 .5-8A6 6 0 0 0 6.2 9.8 4.4 4.4 0 0 0 7 18.5z"/>'], ['sky', 'Sky', '<circle cx="12" cy="12" r="9"/><path d="M8 9l3.5 2 1.5 4 3.5-1.5"/>'], ['maps', 'Maps', '<path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20"/>'], ['compare', 'Compare', '<circle cx="8" cy="12" r="5.5"/><circle cx="16" cy="12" r="5.5"/>'], ['settings', 'Settings', '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>']];

const views = () => VIEWS.filter(v => v[0] !== 'compare' || S.cmp); // Compare can be switched off in Settings

// ---- loading: the last forecast of every place is kept, so the app also opens without internet ----
async function load(pl, force) {
  const h = DATA.get(pl.id); const keep = pl.id !== 'starfront' || (h && h.has.roof) ? 25 : h && h.raw.roof === undefined ? 0 : 5; // minutes; without the roof plan Starfront is asked again sooner
  if (h && !force && !h.offline && Date.now() - h.at < keep * 6e4) return h; if (busy.has(pl.id)) return busy.get(pl.id);
  const p = (async () => {
    try { const raw = await loadForecast(pl), d = build(raw, pl, S.model); DATA.set(pl.id, d); try { localStorage.setItem('cn.f.' + pl.id, JSON.stringify(slim(raw))); } catch (e) { for (const x of Object.keys(localStorage)) if (x.startsWith('cn.f.') && x !== 'cn.f.' + home.id) localStorage.removeItem(x); try { localStorage.setItem('cn.f.' + pl.id, JSON.stringify(slim(raw))); } catch (e2) {} } return d; }
    catch (e) { if (h) { h.offline = true; return h; } const raw = read('cn.f.' + pl.id, null); if (raw) { raw.offline = true; const d = build(raw, pl, S.model); if (d.hours.length && d.hours.at(-1).t > Date.now() + 3 * HOUR) { DATA.set(pl.id, d); return d; } } throw e; }
    finally { busy.delete(pl.id); }
  })(); busy.set(pl.id, p); return p;
}
// the saved forecast is on the screen at once, the new one replaces it when it arrives
function saved(pl) { try { const raw = read('cn.f.' + pl.id, null); if (!raw || Date.now() - raw.at > 24 * HOUR) return; const d = build(raw, pl, S.model); if (d.hours.length) DATA.set(pl.id, d); } catch (e) {} }
const slim = r => r; // everything is needed offline; about 150 kB for each place

const msg = (t, btn) => { const m = $('#msg'); m.hidden = !t; m.innerHTML = t ? `<span>${esc(t)}</span>${btn ? `<button>${esc(T(btn))}</button>` : ''}` : ''; if (btn) $('button', m).onclick = () => refresh(true); };
let turn = 0;
async function refresh(force) {
  const my = ++turn, pl = cur; if (pl.id === 'starfront') loadRoof().then(() => { if (my === turn && view === 'tonight') draw(); }); if (!DATA.has(pl.id)) saved(pl); if (!DATA.has(pl.id)) msg(T('Loading the sky over {n}…', { n: pl.name }));
  if (DATA.has(pl.id)) draw(); else if (['sky', 'maps', 'settings'].includes(view)) draw();
  try { await load(pl, force); if (my !== turn) return; status(); draw(); load(home).then(() => { if (my === turn && view === 'compare') draw(); }).catch(() => {}); }
  catch (e) { if (my === turn) { msg(T('The forecast could not be loaded. Check the internet and try again.'), 'Try again'); $('#v-tonight').classList.toggle('empty', true); } }
}
function status() { const d = DATA.get(cur.id); if (!d) return; const miss = [!d.has.up && 'seeing', !d.has.air && 'air quality', !d.has.md && 'other forecasts'].filter(Boolean).map(x => T(x)); msg(d.offline ? T('No internet. Showing the forecast saved at {t}.', { t: date(d.at, home.tz) + ' ' + time(d.at, home.tz) }) : miss.length ? T('Some data is missing right now: {l}.', { l: miss.join(', ') }) : '', d.offline || miss.length ? 'Try again' : null); }

// ---- drawing ----
let cut = {};
function draw() {
  const d = DATA.get(cur.id), now = Date.now(), o = { now, k, more: chart.more, long: chart.long }; if (view !== 'maps') stopMaps();
  if (view === 'tonight') { const v = $('#v-tonight'); v.hidden = !d; if (!d) return; const tl = $('.tl', v), kept = [innerWidth, innerHeight, cur.id, home.id, chart.more, chart.legend, chart.orig, S.lang].join(); if (cut.k !== kept) cut = { k: kept, h: 0 }; tl.style.height = cut.h ? cut.h + 'px' : ''; drawTonight(v, d, cur, home, o); drawChart($('.ck', v), d, cur, home, o); nights(d, now);
    // on a wide screen the picture of the night gives up a little height when the page would otherwise just not fit
    const over = document.documentElement.scrollHeight - innerHeight, h = tl.clientHeight; if (over > 0 && over <= h - 90 && innerWidth > 700) { cut.h = h - over; tl.style.height = cut.h + 'px'; drawTonight(v, d, cur, home, o); } }
  else if (view === 'weather') drawWeather($('#v-weather'), d, cur, home, o); else if (view === 'sky') drawSky($('#v-sky'), d, cur, home, o); else if (view === 'maps') drawMaps($('#v-maps'), d, cur, home);
  else if (view === 'compare') { const other = cur.id === home.id ? places.find(p => p.id !== home.id) || STARFRONT : cur; if (!DATA.has(other.id)) load(other).then(() => view === 'compare' && draw(), () => {}); drawCompare($('#v-compare'), DATA.get(home.id), home, DATA.get(other.id), other, now); }
}
const tone = s => s >= 70 ? '#3ddc84' : s >= 45 ? '#8fc7ff' : s >= 20 ? '#8b95aa' : '#4d566a';
function nights(d, now) {
  const row = $('.nn-row'); $('.nn-title').textContent = T('Next nights'); row.innerHTML = Array.from({ length: 7 }, (_, i) => { const n = night(now, cur.lat, cur.lon, i, S.dark), s = nightSummary(d.hours, n); if (!s) return ''; const w = s.win[0]; return `<button data-n="${i}" aria-pressed="${i === k}"><b>${i ? esc(date(n.mid - 8 * HOUR, cur.tz, { weekday: 'short', day: 'numeric' })) : esc(T('Tonight'))}<i>${n.polarDay ? '–' : s.score}</i></b><small>${esc(T(s.word))}, ${temp(s.low)}</small><small class="wm"><span>${w && !n.polarDay ? `${time(w[0], cur.tz)}–${time(w[1], cur.tz)}` : '–'}</span>${!n.polarDay && s.moon >= 3 ? `<em title="${esc(T('The Moon is {n}% lit and takes {p} points from the score.', { n: Math.round(s.lit * 100), p: s.moon }))}"><span>${esc(T('Moon'))}</span><svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 1 1 10.2 4a7 7 0 0 0 9.8 10.5z"/></svg> −${s.moon}</em>` : ''}</small><span class="bar"><u style="width:${s.score}%;--c:${tone(s.score)}"></u></span></button>`; }).join('');
  $('#n-prev').disabled = k === 0; $('#n-next').disabled = k >= row.children.length - 1;
}
function clocks() {
  const now = Date.now(), one = (p, h) => `<div><b>${time(now, p.tz, 1).replace(/:\d\d(?= |$)/, '')}</b><small>${esc(p.name)}</small></div>`, same = cur.id === home.id; const s = (same ? '' : one(cur)) + one(home); if ($('#clocks').dataset.s !== s) { $('#clocks').dataset.s = s; $('#clocks').innerHTML = s; } astro(now);
}
// sunset, sunrise and the Moon of the chosen place, next to the clocks
let ak = ''; function astro(now) {
  const key = [cur.id, home.id, Math.floor(now / 6e4), S.clock, S.lang].join(); if (key === ak) return; ak = key;
  const n = night(now, cur.lat, cur.lon, 0, S.dark), ph = moonPhase(now), two = offset(now, cur.tz) !== offset(now, home.tz), sun = (t, name, d) => `<div title="${esc(T(name) + ', ' + cur.name + ': ' + time(t, cur.tz) + (two && t ? '. ' + home.name + ': ' + time(t, home.tz) : ''))}"><svg viewBox="0 0 24 24" stroke="#f3b562" aria-hidden="true"><path d="M3 18.5h18M7 18.5a5 5 0 0 1 10 0M4.8 12.300l1.300 1.300M19.200 12.300l-1.300 1.300M12 3v6${d}"/></svg><p><b>${time(t, cur.tz)}</b><small>${esc(T(name))}</small></p></div>`;
  $('#astro').innerHTML = sun(n.sunset, 'Sunset', 'M9.300 6.500L12 9.200l2.700-2.700') + sun(n.sunrise, 'Sunrise', 'M9.300 5.700L12 3l2.700 2.700') + `<div title="${esc(T('Moon phase') + ': ' + phaseName(ph.age))}"><canvas role="img" aria-label="${esc(phaseName(ph.age))}"></canvas><p><b>${Math.round(ph.lit * 100)}%</b><small>${esc(phaseName(ph.age))}</small></p></div>`; drawMoon(canvas($('#astro canvas'), 28, 28), 14, 14, 13, ph.age, cur.lat < 0);
}
// the name and logo in the corner: DasiekSky (a D made of a crescent Moon with a star inside) or the first name, Clear Night
const NAMES = {
  dasiek: ['DasiekSky', '<b>Dasiek<i>Sky</i></b>', '<svg viewBox="13 4 42 56" aria-hidden="true"><defs><linearGradient id="dm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#8fb8ff"/></linearGradient></defs><path d="M14 8a3 3 0 0 1 3-3h4C42 5 54 16.500 54 32S42 59 21 59h-4a3 3 0 0 1-3-3zM20 9.500v45C33 51 40.500 43 40.500 32S33 13 20 9.500z" fill="url(#dm)" fill-rule="evenodd"/><path class="tw" d="M30.200 24Q31.100 31.100 38.200 32Q31.100 32.900 30.200 40Q29.300 32.900 22.200 32Q29.300 31.100 30.200 24Z" fill="#ffc933"/></svg>'],
  clear: ['Clear Night', '<b>Clear Night</b>', '<svg class="ln" viewBox="2 2 20 21" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 1 1 10.2 4a7 7 0 0 0 9.8 10.5z"/><circle class="tw" cx="17.5" cy="6" r="1.3"/><circle cx="13.8" cy="9.6" r=".8"/></svg>']
}, brand = () => NAMES[S.name] || NAMES.dasiek;
// the name is written out wherever the top bar has room for it; otherwise the logo stays alone
function fitName() { const h = $('.top'), p = $('#place'), t = $('span', p); h.classList.remove('nt'); if (h.scrollWidth > h.clientWidth + 1 || (t.scrollWidth > t.clientWidth + 1 && p.offsetWidth < 129) || $('#clocks').offsetTop > $('#brand').offsetTop + 30) h.classList.add('nt'); }
function shell() {
  $('#brand').innerHTML = brand()[2] + brand()[1]; $('#brand').setAttribute('aria-label', brand()[0]); $('#by').textContent = T('Made by Dasiek'); document.documentElement.classList.toggle('still', !S.motion);
  $('#place').innerHTML = `<svg viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg><span>${esc(cur.name)}</span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>`; $('#place').setAttribute('aria-label', T('Change place') + ': ' + cur.name);
  $('#nav').innerHTML = views().map(([id, n, p]) => `<button data-v="${id}" ${id === view ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24">${p}</svg>${esc(T(n))}</button>`).join('');
  $('.ck-title').innerHTML = `<b>${esc(cur.name)}</b> <span>${esc(T('Clear sky chart'))}</span>`; const b = (id, t) => `<button class="btn" data-c="${id}" aria-pressed="${!!chart[id]}">${esc(t)}</button>`;
  $('#ck-opt').innerHTML = b('long', '7 ' + (S.lang === 'pl' ? 'dni' : 'days')) + b('more', T('More rows')) + b('legend', T('What the colours mean')) + (cur.id === 'starfront' ? b('orig', T('Original chart')) : ''); extra(); clocks(); $('#n-prev').setAttribute('aria-label', T('Previous night')); $('#n-next').setAttribute('aria-label', T('Next night'));
  document.title = brand()[0] + ': ' + cur.name; fitName();
}
function extra() {
  const e = $('#ck-extra'); let h = ''; if (chart.orig && cur.id === 'starfront') h += `<div class="orig"><a href="https://www.cleardarksky.com/c/StrfrntObsTXkey.html" target="_blank" rel="noopener"><img src="https://www.cleardarksky.com/c/StrfrntObsTXcsk.gif?c=${Math.floor(Date.now() / 36e5)}" alt="${esc(T('Original chart'))}"></a><p class="attr">© Attilla Danko, cleardarksky.com. Forecast: A. Rahill, Environment Canada</p></div>`;
  if (chart.legend) h += `<div class="lg">${LEGEND().map(([n, c, l]) => `<div>${esc(T(n))}<i>${c.map(x => `<u style="background:${x}"></u>`).join('')}</i><small>${l.map(x => `<span>${esc(x)}</span>`).join('')}</small></div>`).join('')}</div>`; e.innerHTML = h; e.hidden = !h;
}
function go(v, push = true) { if (!views().some(x => x[0] === v)) v = 'tonight'; view = v; document.querySelectorAll('.view').forEach(e => { e.hidden = e.id !== 'v-' + v; }); document.querySelectorAll('#nav button').forEach(b => b.dataset.v === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); if (push) history.replaceState(null, '', '#' + v); scrollTo(0, 0); if (v === 'settings') settings(); refresh(); }
function choose(p) { const i = places.findIndex(x => x.id === p.id); if (i < 0) { places.push(p); if (places.length > 14) { const [x] = places.splice(places.findIndex(x => !x.fixed && x.id !== home.id), 1); localStorage.removeItem('cn.f.' + x.id); } save('cn.places', places); } cur = i < 0 ? p : places[i]; k = 0; save('cn.cur', cur.id); $('#find').close(); shell(); refresh(); }

// ---- search ----
let sq = 0, st = 0;
const item = (p, own) => `<div class="fp ${own && p.id === cur.id ? 'on' : ''}" data-id="${esc(p.id)}"><button type="button" class="pk"><span>${esc(p.name)}${p.id === home.id ? `<span class="tag">${esc(T('Home'))}</span>` : ''}</span><small>${esc(p.sub || '')}</small></button>${own ? `<span class="mut">${time(Date.now(), p.tz)}</span>${!p.fixed && p.id !== home.id ? `<button type="button" class="ib rm" aria-label="${esc(T('Remove {n}', { n: p.name }))}"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button>` : '<span style="width:14px"></span>'}` : ''}</div>`;
let hits = [];
function own() { hits = places; $('#found').innerHTML = `<h3>${esc(T('Your places'))}</h3>${places.map(p => item(p, 1)).join('')}<div class="fp"><button type="button" class="gps"><span>${esc(T('Use my location'))}</span></button></div>`; }
function find() {
  const q = $('#q').value.trim(), my = ++sq; clearTimeout(st); if (q.length < 2) return own(); const c = q.match(/^(-?\d+(?:\.\d+)?)[ ,;]+(-?\d+(?:\.\d+)?)$/);
  if (c && Math.abs(c[1]) <= 90 && Math.abs(c[2]) <= 180) { st = setTimeout(async () => { const p = await point(+c[1], +c[2], `${(+c[1]).toFixed(3)}, ${(+c[2]).toFixed(3)}`); if (my === sq && p) { hits = [p]; $('#found').innerHTML = item(p); } }, 400); return; }
  st = setTimeout(async () => { try { if (!$('#found .pk') || hits === places) $('#found').innerHTML = `<h3>${esc(T('Searching…'))}</h3>`; const r = await searchCity(q, S.lang); if (my !== sq) return; hits = r; $('#found').innerHTML = r.length ? r.map(p => item(p)).join('') : `<h3>${esc(T('No city found. Try another spelling or the English name.'))}</h3>`; } catch (e) { if (my === sq) $('#found').innerHTML = `<h3>${esc(T('Search needs the internet.'))}</h3>`; } }, 260);
}
async function point(lat, lon, name) { try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&timezone=auto`).then(r => r.json()); return { id: 'p' + lat.toFixed(2) + '_' + lon.toFixed(2), name, sub: r.timezone.replace(/_/g, ' '), lat, lon, tz: r.timezone === 'GMT' ? 'UTC' : r.timezone, elev: r.elevation }; } catch (e) { return null; } }
function locate() { const no = () => { $('#found').insertAdjacentHTML('afterbegin', `<h3>${esc(T('Location is not available. Allow it in the browser, or search for the city.'))}</h3>`); }; if (!navigator.geolocation) return no(); navigator.geolocation.getCurrentPosition(async g => { const p = await point(+g.coords.latitude.toFixed(2), +g.coords.longitude.toFixed(2), T('My location')); p ? choose(p) : no(); }, no, { timeout: 12000, maximumAge: 6e5 }); }

// ---- settings ----
function settings() {
  const seg = (k, l) => `<div class="seg">${l.map(([v, t]) => `<button class="btn" data-s="${k}" data-v="${v}" aria-pressed="${String(S[k]) === String(v)}">${esc(T(t))}</button>`).join('')}</div>`, row = (n, c, p) => `<div class="row"><span>${esc(T(n))}</span>${c}${p ? `<p>${p}</p>` : ''}</div>`, standalone = matchMedia('(display-mode:standalone),(display-mode:window-controls-overlay)').matches || navigator.standalone || window.__TAURI_INTERNALS__, d = DATA.get(cur.id);
  $('#v-settings').innerHTML = `<div class="set"><h1>${esc(T('Settings'))}</h1>` + row('Language', seg('lang', [['en', 'English'], ['pl', 'Polski']])) + row('Name in the corner', seg('name', [['dasiek', 'DasiekSky'], ['clear', 'Clear Night']])) + row('Home place', `<div class="seg">${places.map(p => `<button class="btn" data-home="${esc(p.id)}" aria-pressed="${p.id === home.id}">${esc(p.name)}</button>`).join('')}</div>`) + row('Clock', seg('clock', [[24, '24-hour'], [12, '12-hour']])) + row('Units', seg('units', [['c', '°C, km/h'], ['f', '°F, mph']])) + row('Night begins when the Sun is', seg('dark', [[-12, '12° below (as Starfront)'], [-18, '18° below (full darkness)']])) + row('Moving background', seg('motion', [[1, 'On'], [0, 'Off']])) + row('Compare tab', seg('cmp', [[1, 'On'], [0, 'Off']])) + row('Popup with details on the chart', seg('tip', [[1, 'On'], [0, 'Off']]), esc(T('Shows all values of an hour when you point at the clear sky chart or touch it.')))
    + row('Forecast', seg('model', [['auto', 'Automatic'], ['best', 'Best local'], ['ecmwf_ifs025', 'ECMWF'], ['gem_seamless', 'GEM'], ['icon_seamless', 'ICON'], ['gfs_seamless', 'GFS']]), esc(T('Automatic averages the clouds of four world models, which was the most accurate when checked against airport reports. GEM is the model of the original Clear Sky Chart.')))
    + row('Install the app', standalone ? `<span class="mut">${esc(T('Already installed on this device.'))}</span>` : install ? `<button class="btn" id="inst">${esc(T('Install'))}</button>` : '', standalone ? '' : esc(T('On an Android tablet: open the Chrome menu and choose Install app. On an iPad: Share, then Add to Home Screen.'))) + (window.__TAURI_INTERNALS__ ? '' : row('Windows app', `<a class="btn" href="https://github.com/dasiek07/clear-night/releases/latest" target="_blank" rel="noopener">${esc(T('Download'))}</a>`))
    + row('Refresh', `<button class="btn" id="ref">${esc(T('Refresh'))}</button>`, d ? esc(T('Updated {t}', { t: time(d.at, home.tz) })) : '') + row('Where the data comes from', '', `Forecast and air quality: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (ECMWF, GFS, ICON, GEM, CAMS). Satellite: EUMETSAT, NOAA, JMA, <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a>. Aurora: NOAA SWPC. Starfront roofs: the forecasts of its status page (US National Weather Service, Open-Meteo, Clear Sky Chart) and its public roof state. Radar: <a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a>. Sky cameras: their owners, from the public <a href="https://www.thomasjacquin.com/allsky-map/" target="_blank" rel="noopener">Allsky map</a>. Stars: <a href="https://github.com/ofrohn/d3-celestial" target="_blank" rel="noopener">d3-celestial</a>. Targets: <a href="https://github.com/mattiaverga/OpenNGC" target="_blank" rel="noopener">OpenNGC</a> by Mattia Verga (CC BY-SA 4.0), others from the <a href="https://stellarium.org/" target="_blank" rel="noopener">Stellarium</a> catalogue. Chart idea and colours: <a href="https://www.cleardarksky.com/" target="_blank" rel="noopener">Clear Sky Chart</a> by Attilla Danko. Schedule idea: <a href="https://status.starfront.space/" target="_blank" rel="noopener">Starfront Observatories</a>. Sun, Moon, planets, seeing and transparency are calculated in the app.`) + '</div>';
}

// ---- stars in the background ----
let sky = []; function stars() { const c = $('#stars'), d = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * d; c.height = innerHeight * d; c.style.width = '100%'; c.style.height = '100%'; const n = Math.round(innerWidth * innerHeight / 9500); sky = Array.from({ length: n }, () => [Math.random(), Math.random(), Math.random() ** 3 * 1.1 + .4, Math.random() * 6.3]); twinkle(0); }
let tw = 0; function twinkle(t) { // only a few stars change at a time, so the background costs almost nothing
  const c = $('#stars'), g = c.getContext('2d'), d = Math.min(2, devicePixelRatio || 1), all = !t; if (all) g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; tw = (tw + 1) % 8; for (let i = all ? 0 : tw; i < sky.length; i += all ? 1 : 8) { const [x, y, r, p] = sky[i]; if (!all) g.clearRect(x * c.width - 1, y * c.height - 1, r * d + 2, r * d + 2); g.globalAlpha = .28 + .3 * Math.sin(t / 1400 + p) * (S.motion ? 1 : 0) + r * .2; const q = r * d; g.fillRect(x * c.width, y * c.height, q, q); } }

// ---- events ----
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.v); });
$('#place').addEventListener('click', () => { $('#q').value = ''; $('#q').placeholder = T('Search any city in the world'); $('#q').setAttribute('aria-label', T('Search any city in the world')); own(); $('#find').showModal(); if (matchMedia('(pointer:fine)').matches) $('#q').focus(); });
$('#q').addEventListener('input', find); $('#find form').addEventListener('submit', e => { if (e.submitter && e.submitter.value === 'x') return; e.preventDefault(); const b = $('#found .pk'); if (b && $('#q').value.trim()) b.click(); }); $('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const b = $('#found .pk'); if (b && $('#q').value.trim()) b.click(); } });
$('#find').addEventListener('click', e => { if (e.target === $('#find')) return $('#find').close(); if (e.target.closest('.gps')) return locate(); const r = e.target.closest('.fp'); if (!r || !r.dataset.id) return; if (e.target.closest('.rm')) { places = places.filter(p => p.id !== r.dataset.id); save('cn.places', places); localStorage.removeItem('cn.f.' + r.dataset.id); if (cur.id === r.dataset.id) { cur = places[0]; save('cn.cur', cur.id); shell(); refresh(); } return own(); } const p = hits.find(p => p.id === r.dataset.id); if (p) choose(p); });
$('#ck-opt').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; chart[b.dataset.c] = !chart[b.dataset.c]; save('cn.chart', chart); b.setAttribute('aria-pressed', chart[b.dataset.c]); extra(); draw(); });
$('#n-prev').onclick = () => { if (k) { k--; draw(); } }; $('#n-next').onclick = () => { if (k < 6) { k++; draw(); } }; $('.nn-row').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { k = +b.dataset.n; draw(); if ($('.st').getBoundingClientRect().top < 0) scrollTo({ top: 0, behavior: 'smooth' }); } });
$('#v-settings').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s) { const v = b.dataset.v; S[b.dataset.s] = isNaN(+v) ? v : +v; save('cn.set', S); if (b.dataset.s === 'lang') setLang(v); if (b.dataset.s === 'model') for (const [id, d] of DATA) DATA.set(id, { ...build(d.raw, d.pl, v), offline: d.offline }); shell(); status(); settings(); } else if (b.dataset.home) { home = places.find(p => p.id === b.dataset.home); save('cn.home', home); shell(); settings(); load(home).catch(() => {}); } else if (b.id === 'ref') { b.disabled = true; load(cur, true).catch(() => {}).then(() => { status(); settings(); }); } else if (b.id === 'inst' && install) { install.prompt(); install.userChoice.then(() => { install = null; settings(); }); } });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; if (view === 'settings') settings(); }); addEventListener('appinstalled', () => { install = null; if (view === 'settings') settings(); });
addEventListener('keydown', e => { if ($('#find').open || e.ctrlKey || e.altKey || e.metaKey || e.target.matches('input,.map')) return; if (e.key === '/') { e.preventDefault(); $('#place').click(); } else if (e.key >= '1' && e.key <= String(views().length)) go(views()[e.key - 1][0]); else if (view === 'tonight' && e.key === 'ArrowRight') $('#n-next').click(); else if (view === 'tonight' && e.key === 'ArrowLeft') $('#n-prev').click(); });
let rz, lw = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (Math.abs(innerWidth - lw) > 1 || matchMedia('(pointer:fine)').matches) { lw = innerWidth; stars(); fitName(); draw(); } }, 160); });
addEventListener('hashchange', () => go(location.hash.slice(1), false)); addEventListener('online', () => refresh(true)); document.addEventListener('visibilitychange', () => { if (!document.hidden) { clocks(); refresh(); } });
setInterval(clocks, 1000); setInterval(() => { if (!document.hidden && S.motion) twinkle(performance.now()); }, 160); // every minute: a new forecast when the old one is over 25 minutes old, on every screen, and the clock moves on
export async function tick() {
  if (document.hidden) return; const was = DATA.get(cur.id), pl = cur, tip = $('.ck-tip:not([hidden]),.tl-tip:not([hidden])');
  try { if (pl.id === 'starfront') await loadRoof(); await load(pl); if (view === 'compare') await load(home); } catch (e) {} if (pl !== cur) return; status(); const fresh = DATA.get(cur.id) !== was;
  if (view === 'sky') fresh ? draw() : domeTick(Date.now()); else if (view === 'maps') mapsTick(DATA.get(cur.id), cur, home); else if (view === 'settings') { if (fresh) settings(); } else if (!tip) draw();
}
setInterval(tick, 6e4);
chartEvents($('.ck')); tonightEvents($('#v-tonight')); lw = innerWidth; stars(); shell(); go(location.hash.slice(1) || 'tonight', false); if (document.fonts) document.fonts.ready.then(() => { fitName(); draw(); });
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
export { load, DATA };
