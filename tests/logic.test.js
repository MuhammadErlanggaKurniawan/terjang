import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, correctNow, jam, kindOf, toSlots } from '../logic.js';

const at = (hour, minute = 0) => new Date(2026, 11, 16, hour, minute);
// `rain` is [chance, mm] per clock hour starting at `from`, written the way Open-Meteo stamps it: an hour later.
const forecast = (from, rain) => ({
  time: rain.map((_, i) => at(from + i + 1).getTime() / 1000),
  precipitation_probability: rain.map(([chance]) => chance),
  precipitation: rain.map(([, mm]) => mm),
});
const DRY = [10, 0], WET = [90, 2], DRIZZLE = [95, 0.8], POUR = [98, 14];
const ask = (from, rain, now) => answer(toSlots(forecast(from, rain), now));

test('kinds of rain', () => {
  assert.equal(kindOf(49, 9), 'kering');
  assert.equal(kindOf(90, 0), 'kering');
  assert.equal(kindOf(95, 0.8), 'gerimis');
  assert.equal(kindOf(50, 1), 'hujan');
  assert.equal(kindOf(98, 14), 'deras');
});

test('a stamp covers the hour before it, and the hour that is over is dropped', () => {
  const slots = toSlots(forecast(16, [WET, DRY, DRY]), at(17, 10));
  assert.deepEqual(slots.map((s) => [jam(s.start), s.kind]), [['17.00', 'kering'], ['18.00', 'kering']]);
});

test('ten to the hour already counts as the next hour', () => {
  assert.equal(jam(toSlots(forecast(17, [WET, DRY, DRY]), at(17, 50))[0].start), '18.00');
});

test('four answers', () => {
  assert.deepEqual(ask(17, Array(7).fill(DRY), at(17, 5)), { word: 'GAS', line: 'Gak kelihatan hujan 6 jam ke depan.' });
  assert.deepEqual(ask(17, [DRY, DRY, DRY, WET], at(17, 5)), { word: 'GAS', line: 'Hujan baru turun sekitar jam 20.00.' });
  assert.deepEqual(ask(17, [DRY, WET, DRY], at(17, 5)), { word: 'BURUAN', line: 'Jam 18.00 hujannya turun.' });
  assert.deepEqual(ask(17, [WET, POUR, DRY, DRY], at(17, 5)), { word: 'TUNGGU', line: 'Reda sekitar jam 19.00.' });
  assert.deepEqual(ask(17, Array(7).fill(POUR), at(17, 5)),
    { word: 'TERJANG', line: 'Sampai jam 00.00 belum ada tanda reda. Pakai jas hujan.' });
});

test('drizzle and a short dry gap are said out loud', () => {
  assert.equal(ask(17, [DRIZZLE, DRY, DRY], at(17, 5)).line, 'Paling gerimis. Hujan beneran gak kelihatan 2 jam ke depan.');
  assert.equal(ask(17, [DRY, DRIZZLE, DRY], at(17, 5)).line, 'Paling gerimis. Hujan beneran gak kelihatan 2 jam ke depan.');
  assert.equal(ask(17, [WET, DRIZZLE, DRY], at(17, 5)).line, 'Tinggal gerimis sekitar jam 18.00.');
  assert.equal(ask(17, [WET, DRY, WET], at(17, 5)).line, 'Reda sekitar jam 18.00. Langsung jalan, sejam kemudian hujan lagi.');
});

test('the rider overrules the first hour, both ways', () => {
  const dry = toSlots(forecast(17, [DRY, DRY, DRY]), at(17, 5));
  assert.equal(answer(correctNow(dry)).word, 'TUNGGU');
  const wet = toSlots(forecast(17, [WET, WET, DRY]), at(17, 5));
  assert.equal(answer(correctNow(wet)).word, 'BURUAN');
});

test('missing values are skipped', () => {
  assert.equal(toSlots(forecast(17, [[null, 1], [90, null], DRY]), at(17, 5)).length, 1);
});
