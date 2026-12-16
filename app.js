import { answer, correctNow, jam, toSlots } from './logic.js';
import { paintWord } from './letters.js';
import { makeRain } from './rain.js';

const $ = (id) => document.getElementById(id);
const SURABAYA = { name: 'Surabaya', latitude: -7.25, longitude: 112.75 };
const STALE_MS = 10 * 60 * 1000;

const rain = makeRain($('rain'));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let place = SURABAYA;
let slots = [];
let corrected = false;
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
function glyph(kind) {
  const inside = kind === 'kering'
    ? '<path stroke="none" d="M0 0h16v56H0z"/>'
    : RINGS[kind].map((r) => `<circle class="ring" cx="${Math.max(...RINGS[kind]) + 1.5}" cy="28" r="${r}"/>`).join('');
  return `<svg viewBox="0 0 50 56" preserveAspectRatio="xMinYMid meet" aria-hidden="true">${inside}</svg>`;
}

function render() {
  const current = corrected ? correctNow(slots) : slots;
  const result = answer(current);
  show(result.word, result.line);
  const now = current[0].kind;
  rain(now, getComputedStyle(document.body).getPropertyValue('--paint').trim(), calm.matches);
  $('hours').innerHTML = current.map((slot) => `<li>${glyph(slot.kind)}<b>${jam(slot.start)}</b>${slot.kind}</li>`).join('');
  const wet = now === 'hujan' || now === 'deras';
  $('correct').textContent = corrected ? 'Balik ke ramalan' : wet ? 'Di sini kering kok' : 'Di sini udah hujan';
  $('forecast').hidden = false;
  $('correct').hidden = false;
  $('retry').hidden = true;
}

function fail(line) {
  show('MACET', line);
  rain('kering', '', true);
  $('forecast').hidden = true;
  $('correct').hidden = true;
  $('retry').hidden = false;
}

/**
 * Open-Meteo sometimes never picks up: 3 of 16 connections from Surabaya hung while the rest answered within 3 s.
 * So a second and a third request go out while the first is still waiting, and whichever answers first is used.
 */
async function fetchForecast(url) {
  const stop = new AbortController();
  const limit = setTimeout(() => stop.abort(), 12000);
  const request = async (delay) => {
    await new Promise((resolve) => setTimeout(resolve, delay));
    const response = await fetch(url, { signal: stop.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  };
  try {
    return await Promise.any([request(0), request(3000), request(6000)]);
  } finally {
    clearTimeout(limit);
    stop.abort();
  }
}

async function load() {
  fetchedAt = Date.now();
  const query = new URLSearchParams({
    latitude: place.latitude, longitude: place.longitude, timeformat: 'unixtime',
    hourly: 'precipitation_probability,precipitation', forecast_hours: 10,
  });
  try {
    const forecast = await fetchForecast(`https://api.open-meteo.com/v1/forecast?${query}`);
    slots = toSlots(forecast.hourly, new Date());
    if (slots.length < 2) throw new Error('forecast came back empty');
  } catch (error) {
    console.error(error);
    fail(navigator.onLine ? 'Ramalannya gak kejawab. Coba sebentar lagi.' : 'HP lo lagi offline. Nyalain internet dulu.');
    return;
  }
  corrected = false;
  $('fetched').textContent = ` Diambil jam ${new Date().toTimeString().slice(0, 5).replace(':', '.')}.`;
  render();
}

function locate() {
  const button = $('locate');
  button.disabled = true;
  button.textContent = 'Nyari lokasi';
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    // Two decimals is about a kilometre: plenty for a forecast this coarse, and not a home address.
    place = { name: 'Lokasi lo', latitude: coords.latitude.toFixed(2), longitude: coords.longitude.toFixed(2) };
    $('place').textContent = place.name;
    button.hidden = true;
    load();
  }, () => {
    button.disabled = false;
    button.textContent = 'Coba lagi';
    $('place').textContent = 'Gagal, pakai Surabaya';
  }, { timeout: 10000, maximumAge: STALE_MS });
}

$('correct').addEventListener('click', () => { corrected = !corrected; render(); });
$('retry').addEventListener('click', load);
$('locate').addEventListener('click', locate);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - fetchedAt > STALE_MS) load();
});
new ResizeObserver(() => { if (word) paintWord($('word'), word); }).observe($('word'));

roughen();
load();
