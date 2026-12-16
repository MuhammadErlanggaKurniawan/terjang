// Reads what is happening now: airport weather reports (METAR) and BMKG's short-term warnings.
import { AIRPORTS, kilometres, mayContain } from './places.js';

const MINUTE_MS = 60 * 1000;
const STATION_KM = 30;
const RIDE_KM = 10; // a warning this close is on the way to somewhere

/** "TL1130" names a time but no day, so the 11.30 UTC nearest to the report is the one meant. */
function nearestUtc(hour, minute, around) {
  const date = new Date(around);
  date.setUTCHours(hour, minute, 0, 0);
  const half = 12 * 60 * MINUTE_MS;
  if (date - around > half) date.setUTCDate(date.getUTCDate() - 1);
  if (around - date > half) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

const hasRain = (words) => words.some((word) => /^(?:[+-]|VC)?(?:TS|SH)?(?:RA|DZ)+$/.test(word));

/** One METAR report: what fell when it was taken, whether there was thunder, and what its two-hour trend expects. */
export function readMetar(raw, at) {
  const [, now, trend = ''] = raw.replace(/\s+/g, ' ').trim().match(/^(.*?)(?:\s(?=TEMPO|BECMG|NOSIG|RMK)(.*))?$/);
  const words = now.split(' ');
  const thunder = words.some((word) => /^(?:[+-]|VC)?TS/.test(word));
  let kind = 'kering';
  for (const word of words) {
    const [, strength, what] = word.match(/^([+-])?(?:TS|SH)?((?:RA|DZ)+)$/) ?? [];
    if (!what) continue;
    if (strength === '+') kind = 'deras';
    else if (kind !== 'deras') kind = !what.includes('RA') || (strength === '-' && !thunder) ? 'gerimis' : 'hujan';
  }

  const soaking = kind === 'hujan' || kind === 'deras';
  let until = null;
  let expects = null;
  for (const [, type, times, rest] of trend.matchAll(/(TEMPO|BECMG)((?:\s(?:FM|TL|AT)\d{4})*)(.*?)(?=TEMPO|BECMG|RMK|$)/g)) {
    const time = (mark) => {
      const found = times.match(new RegExp(`${mark}(\\d\\d)(\\d\\d)`));
      return found && nearestUtc(Number(found[1]), Number(found[2]), at);
    };
    const end = time('TL') ?? time('AT') ?? new Date(at.getTime() + 120 * MINUTE_MS);
    const rain = hasRain(rest.trim().split(' '));
    if (!soaking && rain) expects = { from: time('FM') ?? at, to: end };
    // Rain that comes and goes until `end`, or a change to something dry by `end`.
    if (soaking && (type === 'TEMPO') === rain) until = end;
  }
  return { at, kind, thunder, until, expects };
}

/** The nearest airport's latest report, or null when none is close. `currents` is IEM's list for Indonesia. */
export function nearestReport(currents, place) {
  const [closest] = currents.data
    .filter((row) => row.raw && row.utc_valid)
    .map((row) => ({ row, km: kilometres(place, { latitude: row.lat, longitude: row.lon }) }))
    .sort((a, b) => a.km - b.km);
  if (!closest || closest.km > STATION_KM) return null;
  const name = AIRPORTS[closest.row.station] ?? 'Bandara terdekat';
  return { name, km: closest.km, ...readMetar(closest.row.raw, new Date(closest.row.utc_valid)) };
}

/** Links to the warnings worth opening for this place, out of the whole country's. */
export function warningLinks(rss, place) {
  return [...rss.matchAll(/<item>.*?<title>(.*?)<\/title>.*?<link>(.*?)<\/link>/gs)]
    .filter(([, title]) => mayContain(title.split(' di ').at(-1).trim(), place))
    .map(([, , link]) => link.trim());
}

function isInside({ latitude, longitude }, points) {
  let inside = false;
  points.forEach((a, i) => {
    const b = points[(i || points.length) - 1];
    const crosses = a.longitude > longitude !== b.longitude > longitude;
    if (crosses && latitude < ((b.latitude - a.latitude) * (longitude - a.longitude)) / (b.longitude - a.longitude) + a.latitude) inside = !inside;
  });
  return inside;
}

/** A warning that covers the place, or comes within a ride of it; null otherwise. */
export function readWarning(xml, place) {
  const field = (name) => xml.match(new RegExp(`<${name}>(.*?)</${name}>`, 's'))?.[1].trim();
  if (field('status') !== 'Actual' || field('msgType') === 'Cancel') return null;
  let km = Infinity;
  for (const [, text] of xml.matchAll(/<polygon>(.*?)<\/polygon>/gs)) {
    const points = text.trim().split(/\s+/).map((pair) => {
      const [latitude, longitude] = pair.split(',').map(Number);
      return { latitude, longitude };
    });
    km = Math.min(km, isInside(place, points) ? 0 : Math.min(...points.map((point) => kilometres(place, point))));
  }
  return km <= RIDE_KM ? { from: new Date(field('effective')), to: new Date(field('expires')), km } : null;
}
