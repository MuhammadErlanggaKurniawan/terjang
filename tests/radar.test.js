import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kindOfColour, readRadar, REACH, SIDE, tilesAround } from '../radar.js';
import { answer, toSlots, weigh } from '../logic.js';

const JUANDA = { latitude: -7.3798, longitude: 112.7868 };
const at = (hour, minute = 0) => new Date(2026, 11, 29, hour, minute);
const COLOURS = { '.': [0, 0, 0, 0], g: [146, 136, 113, 100], h: [0, 163, 224, 255], d: [255, 170, 0, 255] };
const paint = (rows) => Uint8ClampedArray.from(rows.flatMap((row) => [...row].flatMap((mark) => COLOURS[mark])));
const saved = (name) => paint(readFileSync(new URL(`data/${name}.txt`, import.meta.url), 'utf8').trim().split('\n'));
/** An empty sky with marks at [east, south] pixels from the middle. */
function sky(...marks) {
  const rows = Array.from({ length: SIDE }, () => Array(SIDE).fill('.'));
  for (const [east, south, mark] of marks) rows[REACH + south][REACH + east] = mark;
  return paint(rows.map((row) => row.join('')));
}
const forecast = (chance, mm) => ({
  time: Array.from({ length: 8 }, (_, i) => at(18 + i + 1).getTime() / 1000),
  precipitation_probability: Array(8).fill(chance), precipitation: Array(8).fill(mm),
});
const ask = (radar, more = {}) => answer(weigh({ slots: toSlots(forecast(10, 0), at(18, 30)), warnings: [], radar, now: at(18, 30), ...more }));

test('every step of the colour scale', () => {
  assert.equal(kindOfColour(0, 0, 0), 'kering');
  assert.equal(kindOfColour(146, 113, 100), 'hujan'); // 5 dBZ
  assert.equal(kindOfColour(222, 151, 190), 'hujan'); // 14
  assert.equal(kindOfColour(136, 238, 255), 'hujan'); // 15
  assert.equal(kindOfColour(0, 104, 255), 'hujan'); // 34
  for (const [red, blue] of [[255, 0], [193, 0], [93, 0], [255, 255], [0, 0]]) assert.equal(kindOfColour(red, blue, 255), 'deras'); // 35 and up
});

test('tiles cover the whole square, across a seam too', () => {
  assert.deepEqual(tilesAround(JUANDA).map(({ path }) => path), ['512/7/104/66/2/0_0.png']);
  for (const place of [JUANDA, { latitude: -7.28, longitude: 112.6 }, { latitude: 0, longitude: 112.5 }]) {
    const tiles = tilesAround(place);
    for (const [column, row] of [[0, 0], [SIDE - 1, 0], [0, SIDE - 1], [SIDE - 1, SIDE - 1]]) {
      assert.equal(tiles.filter(({ left, top }) => column >= left && column < left + 512 && row >= top && row < top + 512).length, 1);
    }
  }
  assert.equal(tilesAround({ latitude: 0, longitude: 112.5 }).length, 4);
});

test('rain on the spot, beside it and out of sight', () => {
  assert.equal(readRadar(sky([0, 0, 'h']), JUANDA, at(18)).kind, 'hujan');
  assert.equal(readRadar(sky([0, 0, 'g']), JUANDA, at(18)).kind, 'hujan');
  assert.equal(readRadar(sky([0, 0, 'd'], [1, 0, 'g']), JUANDA, at(18)).kind, 'deras');
  assert.equal(readRadar(sky([3, 0, 'd']), JUANDA, at(18)).kind, 'kering');
  assert.equal(readRadar(sky(), JUANDA, at(18)).near, null);
  for (const [east, south, side] of [[0, -9, 'utara'], [9, -9, 'timur laut'], [9, 0, 'timur'], [9, 9, 'tenggara'], [0, 9, 'selatan'], [-9, 9, 'barat daya'], [-9, 0, 'barat'], [-9, -9, 'barat laut']]) {
    assert.equal(readRadar(sky([east, south, 'h']), JUANDA, at(18)).near.side, side);
  }
});

test('29 December at Juanda: dry at 18.30, light rain at 19.30, a thunderstorm at 21.14', () => {
  assert.equal(readRadar(saved('radar-juanda-20261229-1820'), JUANDA, at(18, 20)).kind, 'kering');
  assert.equal(readRadar(saved('radar-juanda-20261229-1930'), JUANDA, at(19, 30)).kind, 'hujan');
  assert.equal(readRadar(saved('radar-juanda-20261229-2110'), JUANDA, at(21, 10)).kind, 'hujan');
});

test('the radar decides about now', () => {
  const radar = (more) => ({ at: at(18, 20), kind: 'kering', near: null, ...more });
  const near = (km) => ({ km, side: 'timur' });
  assert.deepEqual(ask(radar()), { word: 'GAS', line: 'Di tempat lo kering. Gak ada hujan dalam 25 km.' });
  assert.deepEqual(ask(radar({ near: near(7.1) })), { word: 'GAS', line: 'Di tempat lo kering. Hujan terdekat 7 km di timur.' });
  assert.deepEqual(ask(radar({ near: near(4.2) })), { word: 'BURUAN', line: 'Di tempat lo kering, tapi ada hujan 4 km di timur.' });
  assert.equal(ask(radar({ near: near(0.8) })).line, 'Di tempat lo kering, tapi ada hujan kurang dari 1 km di timur.');
  assert.deepEqual(ask(radar({ kind: 'hujan', near: near(0.2) })), { word: 'TUNGGU', line: 'Di tempat lo lagi hujan. Belum ketahuan kapan redanya, cek lagi nanti.' });
  assert.equal(ask(radar(), { spot: 'tengah Surabaya' }).line, 'Di tengah Surabaya kering. Gak ada hujan dalam 25 km.');
});

test('the radar outranks the airport and the forecast, but not the rider', () => {
  const dry = { at: at(18, 20), kind: 'kering', near: null };
  const wet = { at: at(18, 20), kind: 'hujan', near: { km: 0.2, side: 'utara' } };
  const report = { name: 'Juanda', km: 5, at: at(18), kind: 'hujan', thunder: false, until: null, expects: null };
  assert.equal(ask(dry, { report }).word, 'GAS');
  assert.equal(ask(wet, { report: { ...report, kind: 'kering' } }).word, 'TUNGGU');
  assert.deepEqual(ask(dry, { slots: toSlots(forecast(90, 7), at(18, 30)) }),
    { word: 'GAS', line: 'Di tempat lo kering. Gak ada hujan dalam 25 km. Ramalannya hujan mulai jam 19.00.' });
  assert.equal(ask(wet, { says: 'kering' }).word, 'BURUAN');
  assert.equal(ask(dry, { says: 'hujan' }).word, 'TUNGGU');
  // Thunder is the one thing the radar can't show: rain that is still forming.
  assert.equal(ask(dry, { report: { ...report, kind: 'kering', thunder: true } }).word, 'BURUAN');
  // An old picture says nothing about now.
  assert.equal(ask({ ...wet, at: at(17, 50) }).word, 'GAS');
});
