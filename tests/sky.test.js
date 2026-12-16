import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nearestReport, readMetar, readWarning, warningLinks } from '../sky.js';
import { mayContain } from '../places.js';

const utc = (hour, minute = 0, day = 16) => new Date(Date.UTC(2026, 11, day, hour, minute));
const SURABAYA = { latitude: -7.25, longitude: 112.75 };

test('the storm at Juanda on 16 December, and the thunder before it', () => {
  assert.deepEqual(readMetar('WARR 161030Z 36007KT 3000 +TSRA SCT020CB 29/27 Q1006 TEMPO TL1130 1000 +TSRA', utc(10, 30)),
    { at: utc(10, 30), kind: 'deras', thunder: true, until: utc(11, 30), expects: null });
  const before = readMetar('WARR 160941Z 05006KT 9999 TS SCT020CB 33/26 Q1006 NOSIG', utc(9, 41));
  assert.deepEqual([before.kind, before.thunder], ['kering', true]);
});

test('other reports', () => {
  const kind = (raw) => readMetar(raw, utc(10, 30)).kind;
  assert.equal(kind('WIDN 161030Z 06005KT 8000 -RA SCT016 26/26 Q1007 NOSIG'), 'gerimis');
  assert.equal(kind('WIII 161030Z 21004KT 4500 -TSRA SCT016CB 27/26 Q1008 NOSIG RMK CB ALL RWY'), 'hujan');
  assert.equal(kind('WADY 161030Z VRB02KT 9999 VCTS FEW017CB SCT018 26/25 Q1008 RERA NOSIG'), 'kering');
  assert.equal(kind('WARR 160900Z 08006KT 9999 FEW020CB 33/26 Q1005 TEMPO TL1100 4000 TSRA'), 'kering');
});

test('trends: rain expected, rain ending, and past midnight', () => {
  assert.deepEqual(readMetar('WARR 160900Z 08006KT 9999 FEW020CB 33/26 Q1005 TEMPO FM0930 TL1100 4000 TSRA', utc(9)).expects, { from: utc(9, 30), to: utc(11) });
  assert.deepEqual(readMetar('WARR 160900Z 08006KT 4000 RA SCT018 27/26 Q1005 BECMG TL1000 9999 NSW', utc(9)).until, utc(10));
  assert.deepEqual(readMetar('WARR 162330Z 08006KT 4000 RA SCT018 27/26 Q1005 TEMPO TL0030 2000 RA', utc(23, 30)).until, utc(0, 30, 17));
});

test('the nearest airport, and none when it is far', () => {
  const currents = { data: [
    { station: 'WADD', lat: -8.74817, lon: 115.16717, utc_valid: '2026-12-16T10:30:00Z', raw: 'WADD 161030Z 09003KT 9999 FEW016 30/27 Q1007 NOSIG' },
    { station: 'WARR', lat: -7.37983, lon: 112.78686, utc_valid: '2026-12-16T10:30:00Z', raw: 'WARR 161030Z 36007KT 3000 +TSRA SCT020CB 29/27 Q1006 NOSIG' }] };
  assert.equal(nearestReport(currents, SURABAYA).name, 'Juanda');
  assert.equal(nearestReport(currents, { latitude: -7.98, longitude: 112.63 }), null);
});

test("BMKG's real East Java warning of 16 December", () => {
  const xml = readFileSync(new URL('data/bmkg-jatim-20261216.xml', import.meta.url), 'utf8');
  assert.deepEqual(readWarning(xml, { latitude: -7.335, longitude: 112.725 }), { from: utc(9), to: utc(12), km: 0 }); // Gayungan
  const centre = readWarning(xml, SURABAYA);
  assert.ok(centre.km > 5 && centre.km < 8, `${centre?.km} km`);
  assert.equal(readWarning(xml, { latitude: -8.65, longitude: 115.2 }), null);
  assert.equal(readWarning(xml.replace('<msgType>Alert', '<msgType>Cancel'), SURABAYA), null);
});

test('only the provinces around the place are opened', () => {
  const item = (name) => `<item><title>Hujan Lebat disertai Petir di ${name}</title>\n<link>https://x/${name}.xml</link></item>`;
  assert.deepEqual(warningLinks(`<title>Peringatan Dini</title>${['Riau', 'Jawa Timur', 'Provinsi Baru'].map(item).join('')}`, SURABAYA),
    ['https://x/Jawa Timur.xml', 'https://x/Provinsi Baru.xml']);
  assert.ok(mayContain('Jawa Timur', { latitude: -8.17, longitude: 113.7 }));
});
