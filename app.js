import { answer, describe, distance, jam, toSlots, weigh, whereabouts } from './logic.js';
import { readRadar, SIDE, tilesAround } from './radar.js';
import { nearestReport, readWarning, warningLinks } from './sky.js';
import { paintWord } from './letters.js';
import { makeRain } from './rain.js';

const $ = (id) => document.getElementById(id);
// `spot` is what distances are measured from; until the rider shares a location that is the middle of the city.
const SURABAYA = { name: 'Surabaya', spot: 'tengah Surabaya', latitude: -7.25, longitude: 112.75 };
const STALE_MS = 3 * 60 * 1000;

const rain = makeRain($('rain'));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let place = SURABAYA;
let data = null; // { slots, radar, report, warnings }; all but the first are undefined when their source didn't answer
let says = null; // what the rider sees outside: 'hujan', 'kering', or null until they tell us
let word = '';
let fetchedAt = 0;
let painted = 0;

/** Small flecks missing from the paint and showing in the road, so both look laid down rather than printed. */
function roughen() {
  const tile = (count, size, prepare) => {
    const canvas = document.createElement('canvas');
    const sharp = Math.min(3, Math.ceil(window.devicePixelRatio || 1));
    canvas.width = canvas.height = 320 * sharp;
    const pen = canvas.getContext('2d');
    pen.scale(sharp, sharp);
    prepare(pen);
    for (let i = 0; i < count; i++) {
      const r = Math.random() ** 4 * size + 0.3;
      const [x, y] = [size + Math.random() * (320 - 2 * size), size + Math.random() * (320 - 2 * size)];
      pen.beginPath();
      for (let corner = 0; corner < 7; corner++) {
        const reach = r * (0.5 + Math.random() * 0.7);
        pen.lineTo(x + Math.cos(corner * 0.9) * reach, y + Math.sin(corner * 0.9) * reach * 1.5);
      }
      pen.fill();
    }
    return `url(${canvas.toDataURL()})`;
  };
  document.body.style.setProperty('--wear', tile(480, 3.8, (pen) => {
    pen.fillRect(0, 0, 320, 320);
    pen.globalCompositeOperation = 'destination-out';
  }));
  document.body.style.setProperty('--grit', tile(600, 2.5, (pen) => { pen.fillStyle = 'rgb(21 20 15 / 0.16)'; }));
}

function show(next, line) {
  const changed = next !== word;
  word = next;
  document.body.dataset.word = next;
  $('spoken').textContent = `${next}.`;
  $('line').textContent = line;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue('--field').trim();
  if (!changed) return;
  paintWord($('word'), next);
  $('word').classList.remove('painting');
  void $('word').offsetWidth; // restarts the animation
  $('word').classList.add('painting');
  // Off again once it is dry, or every resize would lay the paint anew.
  clearTimeout(painted);
  painted = setTimeout(() => $('word').classList.remove('painting'), 1600);
}

const RINGS = { gerimis: [7], hujan: [7, 15], deras: [7, 15, 23] };
// A dry hour is a lane dash, rain is rings on the road, and a warning is the diamond of a warning sign.
const SHAPES = {
  kering: '<path stroke="none" d="M0 0h16v56H0z"/>',
  rawan: '<path class="ring" d="M17.500 12 33.500 28l-16 16-16-16z"/><path stroke="none" d="M15.700 19h3.600l-.6 10.500h-2.400zM15.700 32.500h3.600V36h-3.600z"/>',
};
function glyph(kind) {
  const inside = SHAPES[kind]
    ?? RINGS[kind].map((r) => `<circle class="ring" cx="${Math.max(...RINGS[kind]) + 1.5}" cy="28" r="${r}"/>`).join('');
  return `<svg viewBox="0 0 50 56" preserveAspectRatio="xMinYMid meet" aria-hidden="true">${inside}</svg>`;
}

/** Who said what, so the rider can judge the answer instead of trusting it. */
function sources({ warning, scan, report, fresh, spot }) {
  const rows = [];
  if (scan) {
    const near = scan.near ? `Hujan terdekat ${whereabouts(scan.near)}` : 'Gak ada hujan dalam 25 km';
    rows.push([`Radar jam ${jam(scan.at)}`, `${describe(scan)} di ${spot === 'lo' ? 'tempat lo' : spot}. ${near}`]);
  } else rows.push(['Radar', data.radar ? 'gambarnya udah lama, jadi gak dihitung' : 'gak kejawab, jadi belum dihitung']);
  if (data.report === undefined) rows.push(['Bandara terdekat', 'gak kejawab, jadi belum dihitung']);
  else if (!report) rows.push(['Bandara', `gak ada yang dekat ${spot}`]);
  else {
    const ending = fresh && report.until ? `, perkiraannya sampai jam ${jam(report.until)}` : '';
    const detail = fresh ? `${describe(report)}${ending}` : 'laporannya udah lama, jadi gak dihitung';
    rows.push([`${report.name} jam ${jam(report.at)}`, `${detail}. Jaraknya ${distance(report.km, spot)}`]);
  }
  if (data.warnings === undefined) rows.push(['BMKG', 'gak kejawab, jadi belum dihitung']);
  else if (!warning) rows.push(['BMKG', `gak ada peringatan hujan lebat di dekat ${spot}`]);
  else {
    const where = warning.km > 0 ? distance(warning.km, spot) : `kena ${spot === 'lo' ? 'tempat lo' : spot}`;
    rows.push(['BMKG', `peringatan hujan lebat + petir jam ${jam(warning.from)} sampai ${jam(warning.to)}, ${where}`]);
  }
  rows.push(['Ramalan per jam', 'cuma buat jam berikutnya. Sering meleset: 15 Nov sampai 16 Des, dari 17 jam hujan serius di Juanda cuma 7 yang ketangkep']);
  return rows;
}

function render() {
  const sky = weigh({ ...data, says, spot: place.spot, now: new Date() });
  $('hours').innerHTML = sky.slots.map((slot) => `<li>${glyph(slot.kind)}<b>${jam(slot.start)}</b>${slot.kind}</li>`).join('');
  $('sources').replaceChildren(...sources(sky).map(([who, what]) => {
    const [pair, term, detail] = ['div', 'dt', 'dd'].map((tag) => document.createElement(tag));
    term.textContent = who;
    detail.textContent = what;
    pair.append(term, detail);
    return pair;
  }));
  $('correct').textContent = says ? 'Balik ke data' : sky.raining ? 'Di sini kering kok' : 'Di sini udah hujan';
  $('details').hidden = false;
  $('correct').hidden = false;
  $('retry').hidden = true;
  // Last, so the word is painted at the size everything above leaves for it.
  const { word: next, line } = answer(sky);
  show(next, line);
  rain(sky.slots[0].kind, getComputedStyle(document.body).getPropertyValue('--paint').trim(), calm.matches);
}

function fail(line) {
  show('MACET', line);
  rain('kering', '', true);
  $('details').hidden = true;
  $('correct').hidden = true;
  $('retry').hidden = false;
}

/**
 * Free weather services sometimes never pick up: 3 of 16 connections to Open-Meteo from Surabaya hung while the rest
 * answered within 3 s. So a second and a third request go out while the first is waiting, and the first answer is used.
 */
async function get(url, read, patience) {
  const stop = new AbortController();
  const limit = setTimeout(() => stop.abort(), patience);
  const request = async (delay) => {
    await new Promise((resolve) => setTimeout(resolve, delay));
    const response = await fetch(url, { signal: stop.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response[read]();
  };
  try {
    return await Promise.any([request(0), request(3000), request(6000)]);
  } finally {
    clearTimeout(limit);
    stop.abort();
  }
}

async function getSlots() {
  const query = new URLSearchParams({
    // Two decimals is about a kilometre: enough for a forecast, and not a home address.
    latitude: place.latitude.toFixed(2), longitude: place.longitude.toFixed(2), timeformat: 'unixtime',
    hourly: 'precipitation_probability,precipitation', forecast_hours: 10,
  });
  const forecast = await get(`https://api.open-meteo.com/v1/forecast?${query}`, 'json', 12000);
  const slots = toSlots(forecast.hourly, new Date());
  if (slots.length < 2) throw new Error('forecast came back empty');
  return slots;
}

/** Only whole map tiles are asked for, so the rider's position stays on the phone. */
async function getRadar() {
  const { latitude, longitude } = place;
  const { host, radar } = await get('https://api.rainviewer.com/public/weather-maps.json', 'json', 9000);
  const { path, time } = radar.past.at(-1);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  await Promise.all(tilesAround(place).map(async (tile) => {
    pen.drawImage(await createImageBitmap(await get(`${host}${path}/${tile.path}`, 'blob', 9000)), tile.left, tile.top);
  }));
  return readRadar(pen.getImageData(0, 0, SIDE, SIDE).data, { latitude, longitude }, new Date(time * 1000));
}

async function getReport() {
  return nearestReport(await get('https://mesonet.agron.iastate.edu/api/1/currents.json?network=ID__ASOS', 'json', 9000), place);
}

async function getWarnings() {
  const links = warningLinks(await get('https://www.bmkg.go.id/alerts/nowcast/id', 'text', 9000), place);
  const warnings = await Promise.all(links.map(async (link) => readWarning(await get(link, 'text', 9000), place)));
  return warnings.filter(Boolean);
}

async function load() {
  fetchedAt = Date.now();
  // The forecast fills the hours ahead and is required; the others sharpen it and may fail without stopping the answer.
  const optional = (promise) => promise.catch((error) => { console.warn(error); });
  try {
    const [slots, radar, report, warnings] = await Promise.all([getSlots(), optional(getRadar()), optional(getReport()), optional(getWarnings())]);
    data = { slots, radar, report, warnings };
  } catch (error) {
    console.error(error);
    fail(navigator.onLine ? 'Ramalannya gak kejawab. Coba sebentar lagi.' : 'HP lo lagi offline. Nyalain internet dulu.');
    return;
  }
  says = null;
  $('fetched').textContent = ` Diambil jam ${jam(new Date())}.`;
  render();
}

function locate() {
  const button = $('locate');
  button.disabled = true;
  button.textContent = 'Nyari lokasi';
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    // A radar pixel is 600 m, so a fix vaguer than a kilometre may be looking at someone else's rain.
    place = { name: coords.accuracy > 1000 ? 'Kira-kira lokasi lo' : 'Lokasi lo', spot: 'lo', latitude: coords.latitude, longitude: coords.longitude };
    $('place').textContent = place.name;
    button.hidden = true;
    load();
  }, () => {
    // On the way back to the page, where they last were beats the middle of the city.
    if (place !== SURABAYA) { load(); return; }
    button.disabled = false;
    button.textContent = 'Coba lagi';
    $('place').textContent = 'Gagal, pakai Surabaya';
    if (!data) load();
  }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 });
}

/** Uses the rider's location straight away when they allowed it before, and never asks uninvited. */
async function start() {
  const permission = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
  if (permission?.state === 'granted') locate();
  else load();
}

$('correct').addEventListener('click', () => {
  says = says ? null : weigh({ ...data, now: new Date() }).raining ? 'kering' : 'hujan';
  render();
});
$('retry').addEventListener('click', load);
$('locate').addEventListener('click', locate);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || Date.now() - fetchedAt < STALE_MS) return;
  // Someone who shared a location has probably ridden on since.
  if (place === SURABAYA) load();
  else locate();
});
new ResizeObserver(() => { if (word) paintWord($('word'), word); }).observe($('word'));

roughen();
start();
