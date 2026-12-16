import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, describe, jam, kindOf, toSlots, weigh } from '../logic.js';

const at = (hour, minute = 0) => new Date(2026, 11, 16, hour, minute);
// `rain` is [chance, mm] per clock hour starting at `from`, written the way Open-Meteo stamps it: an hour later.
const forecast = (from, rain) => ({
  time: rain.map((_, i) => at(from + i + 1).getTime() / 1000),
  precipitation_probability: rain.map(([chance]) => chance),
  precipitation: rain.map(([, mm]) => mm),
});
const DRY = [10, 0], WET = [90, 2], DRIZZLE = [95, 0.8], POUR = [98, 14];
const ask = (from, rain, now, more = {}) => answer(weigh({ slots: toSlots(forecast(from, rain), now), warnings: [], now, ...more }));
// Five kilometres away unless a test says otherwise, which is close enough to be the rider's own sky.
const juanda = (hour, minute, more) => ({ name: 'Juanda', km: 5, at: at(hour, minute), kind: 'kering', thunder: false, until: null, expects: null, ...more });
const hours = (count, rain) => Array(count).fill(rain);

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

test('the forecast alone', () => {
  assert.deepEqual(ask(17, hours(7, DRY), at(17, 5)), { word: 'GAS', line: 'Gak kelihatan hujan 6 jam ke depan.' });
  assert.deepEqual(ask(17, [DRY, DRY, DRY, WET], at(17, 5)), { word: 'GAS', line: 'Ramalannya hujan baru mulai jam 20.00.' });
  assert.deepEqual(ask(17, [DRY, WET, DRY], at(17, 5)), { word: 'BURUAN', line: 'Ramalannya hujan mulai jam 18.00.' });
  assert.deepEqual(ask(17, [WET, POUR, DRY, DRY], at(17, 5)), { word: 'TUNGGU', line: 'Ramalannya lagi hujan. Reda sekitar jam 19.00.' });
  assert.deepEqual(ask(17, hours(7, POUR), at(17, 5)), { word: 'TERJANG', line: 'Ramalannya lagi hujan. Sampai jam 00.00 belum ada tanda reda. Pakai jas hujan.' });
  assert.equal(ask(17, [DRIZZLE, DRY, DRY], at(17, 5)).line, 'Paling gerimis. Hujan beneran gak kelihatan 2 jam ke depan.');
  assert.equal(ask(17, [WET, DRY, WET], at(17, 5)).line, 'Ramalannya lagi hujan. Reda sekitar jam 18.00. Sejam kemudian bisa hujan lagi.');
});

test('an airport across town warns, but does not speak for the rider', () => {
  const far = (more) => ({ report: juanda(17, 30, { km: 14.9, ...more }) });
  const storm = { kind: 'deras', thunder: true, until: at(18, 30) };
  assert.deepEqual(ask(17, hours(8, DRY), at(17, 44), far(storm)),
    { word: 'BURUAN', line: 'Juanda, 15 km dari lo, lagi hujan deras + petir. Bisa nyampe tempat lo.' });
  assert.equal(ask(17, hours(8, DRY), at(17, 44), { ...far(storm), spot: 'tengah Surabaya' }).line,
    'Juanda, 15 km dari tengah Surabaya, lagi hujan deras + petir. Bisa nyampe tempat lo.');
  assert.equal(ask(17, hours(8, DRY), at(17, 44), far({ thunder: true })).line, 'Juanda, 15 km dari lo, udah ada petir. Hujan bisa nyusul.');
  // Dry over there leaves the forecast for here standing.
  assert.equal(ask(17, [WET, DRY, DRY], at(17, 40), far()).word, 'TUNGGU');
  // The rider sees it raining too: now the airport's trend counts.
  assert.deepEqual(ask(17, hours(8, DRY), at(17, 44), { ...far(storm), says: 'hujan' }), { word: 'TUNGGU', line: 'Reda sekitar jam 18.30.' });
});

test('16 December, 17.44: a storm at Juanda that the forecast called drizzle', () => {
  const report = juanda(17, 30, { kind: 'deras', thunder: true, until: at(18, 30) });
  assert.deepEqual(ask(17, hours(8, DRIZZLE), at(17, 44), { report }),
    { word: 'TUNGGU', line: 'Juanda lagi hujan deras + petir. Tinggal gerimis sekitar jam 18.30.' });
});

test('a dry airport beats a wet forecast for now, not for later', () => {
  assert.equal(ask(17, [WET, DRY, DRY], at(17, 40), { report: juanda(17, 30) }).word, 'GAS');
  assert.equal(ask(17, [WET, WET, DRY], at(17, 40), { report: juanda(17, 30) }).word, 'BURUAN');
});

test('an old report is ignored', () => {
  assert.equal(ask(17, hours(3, DRY), at(17, 50), { report: juanda(16, 30, { kind: 'deras' }) }).word, 'GAS');
});

test('rain with no end in sight is given one more hour', () => {
  assert.equal(ask(17, hours(5, DRY), at(17, 40), { report: juanda(17, 30, { kind: 'hujan' }) }).line, 'Juanda lagi hujan. Reda sekitar jam 18.30.');
});

test('thunder without rain means hurry', () => {
  assert.deepEqual(ask(16, hours(8, DRY), at(16, 43), { report: juanda(16, 41, { thunder: true }) }),
    { word: 'BURUAN', line: 'Juanda udah ada petir. Hujan bisa nyusul.' });
});

test('BMKG warnings: over the place, nearby, not started, over', () => {
  const during = (from, to, km) => ask(17, hours(8, DRY), at(17, 10), { warnings: [{ from, to, km }] });
  assert.deepEqual(during(at(16), at(19), 0), { word: 'BURUAN', line: 'BMKG: hujan lebat + petir bisa turun sampai jam 19.00. Bawa jas hujan.' });
  assert.equal(during(at(16), at(19), 6.2).line, 'BMKG: hujan lebat + petir bisa turun sampai jam 19.00 di dekat lo. Bawa jas hujan.');
  assert.equal(during(at(18, 11), at(21), 0).line, 'BMKG: hujan lebat + petir bisa turun mulai jam 18.11. Bawa jas hujan.');
  assert.equal(during(at(14), at(17), 0).word, 'GAS');
});

test('with neither the airport nor BMKG, a green light admits it is a guess', () => {
  const alone = { warnings: undefined };
  assert.equal(ask(17, hours(7, DRY), at(17, 5), alone).line, 'Gak kelihatan hujan 6 jam ke depan. Ini cuma dari ramalan, cek langit dulu.');
  assert.equal(ask(17, hours(7, DRY), at(17, 5), { ...alone, report: juanda(17, 0) }).line, 'Gak kelihatan hujan 6 jam ke depan.');
});

test('while it rains, the later of the airport and BMKG decides when it stops', () => {
  const report = juanda(17, 30, { kind: 'deras', until: at(18, 30) });
  assert.equal(ask(17, hours(8, DRY), at(17, 44), { report, warnings: [{ from: at(16), to: at(19), km: 6 }] }).line,
    'Juanda lagi hujan deras. Reda sekitar jam 19.00.');
});

test('the rider overrules everyone about now', () => {
  const report = juanda(17, 30, { kind: 'deras', until: at(18, 30) });
  assert.deepEqual(ask(17, hours(8, DRY), at(17, 40), { report, says: 'kering' }),
    { word: 'BURUAN', line: 'Juanda lagi hujan deras. Bisa nyampe tempat lo.' });
  assert.deepEqual(ask(17, hours(8, DRY), at(17, 40), { says: 'hujan' }), { word: 'TUNGGU', line: 'Reda sekitar jam 18.30.' });
  assert.equal(ask(17, [WET, DRY, DRY], at(17, 5), { says: 'kering' }).word, 'GAS');
});

test('describing a report', () => {
  assert.equal(describe({ kind: 'deras', thunder: true }), 'hujan deras + petir');
  assert.equal(describe({ kind: 'kering', thunder: true }), 'petir, belum hujan');
  assert.equal(describe({ kind: 'kering', thunder: false }), 'gak hujan');
});

test('missing values are skipped', () => {
  assert.equal(toSlots(forecast(17, [[null, 1], [90, null], DRY]), at(17, 5)).length, 1);
});
