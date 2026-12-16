// Turns what is falling now, what BMKG warns about and an hourly forecast into one answer. No DOM here, so node can test it.

// Below 1 mm an hour a rider gets damp, not soaked; from 5 mm the road itself is the problem.
const SOAKING_MM = 1;
const HEAVY_MM = 5;
const LIKELY_PERCENT = 50;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
// Nobody leaves the second they look, so the answer is for a quarter of an hour from now.
const GETTING_READY_MS = 15 * MINUTE_MS;
// Airports report every half hour; older than this says little about now.
const REPORT_FRESH_MS = 75 * MINUTE_MS;
// At Juanda (15 Nov to 16 Dec 2026) rain followed thunder within 90 minutes 10 times out of 28, against 18 out of 363 at any time.
const THUNDER_MS = 90 * MINUTE_MS;
const SLOTS = 7;

export function kindOf(chance, mm) {
  if (chance < LIKELY_PERCENT || mm < 0.1) return 'kering';
  if (mm < SOAKING_MM) return 'gerimis';
  return mm < HEAVY_MM ? 'hujan' : 'deras';
}

const isWet = ({ kind }) => kind === 'hujan' || kind === 'deras';
const isBad = (slot) => isWet(slot) || slot.kind === 'rawan';
const later = (date, ms) => new Date(date.getTime() + ms);

// Open-Meteo stamps rain with the END of the hour it fell in: the value at 18.00 is the rain between 17.00 and 18.00.
export function toSlots(hourly, now) {
  const leaving = now.getTime() + GETTING_READY_MS;
  return hourly.time
    .map((seconds, i) => ({
      start: new Date(seconds * 1000 - HOUR_MS),
      chance: hourly.precipitation_probability[i],
      mm: hourly.precipitation[i],
    }))
    .filter((slot) => slot.start.getTime() + HOUR_MS > leaving && slot.chance != null && slot.mm != null)
    .slice(0, SLOTS)
    .map((slot) => ({ ...slot, kind: kindOf(slot.chance, slot.mm) }));
}

export const jam = (date) => [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, '0')).join('.');

const RAIN_WORDS = { gerimis: 'gerimis', hujan: 'hujan', deras: 'hujan deras' };
export function describe({ kind, thunder }) {
  const rain = RAIN_WORDS[kind];
  if (rain) return rain + (thunder ? ' + petir' : '');
  return thunder ? 'petir, belum hujan' : 'gak hujan';
}

/**
 * What is seen beats what is forecast: the rider first (`says`: 'hujan', 'kering' or null), then the nearest airport,
 * and the hourly forecast only for what nobody has seen yet. `warnings` is undefined when BMKG couldn't be reached.
 */
export function weigh({ slots, report = null, warnings, says = null, now }) {
  const seen = report && now - report.at <= REPORT_FRESH_MS ? report : null;
  const wetThere = Boolean(seen && isWet(seen));
  const witnessed = says ? says === 'hujan' : wetThere;
  const raining = witnessed || (!says && !seen && isWet(slots[0]));
  const warning = (warnings ?? []).filter(({ to }) => to > now).sort((a, b) => a.km - b.km)[0] ?? null;

  let until = null;
  if (raining) {
    const ends = [wetThere && seen.until, warning && warning.from <= now && warning.to].filter((end) => end && end > now);
    // With no word on when it stops, count on one more hour: at Juanda it was still raining an hour later 11 times out of 16.
    if (ends.length) until = new Date(Math.max(...ends));
    // Rounded to the half hour, since nobody knows it to the minute.
    else if (witnessed) until = new Date(Math.round(later(now, HOUR_MS) / (30 * MINUTE_MS)) * 30 * MINUTE_MS);
  }

  const risks = [];
  if (warning) risks.push({ by: 'bmkg', ...warning });
  if (says === 'kering' && wetThere) risks.push({ by: 'hujan', from: seen.at, to: later(seen.at, THUNDER_MS) });
  if (seen?.expects) risks.push({ by: 'tren', ...seen.expects });
  if (seen?.thunder && !wetThere) risks.push({ by: 'petir', from: seen.at, to: later(seen.at, THUNDER_MS) });

  const weighed = slots.map((slot, i) => {
    let { kind } = slot;
    if (i === 0 && !raining && (says || seen)) kind = !says && seen.kind === 'gerimis' ? 'gerimis' : 'kering';
    if (raining && (i === 0 || (until && slot.start < until)) && !isWet({ kind })) kind = wetThere ? seen.kind : 'hujan';
    const end = later(slot.start, HOUR_MS);
    const risk = risks.find(({ from, to }) => from < end && to > slot.start && to > now);
    return risk && !isWet({ kind }) ? { ...slot, kind: 'rawan', risk } : { ...slot, kind };
  });
  return { slots: weighed, raining, until, warning, report, fresh: Boolean(seen), guessing: !seen && !says && !warnings, says, now };
}

function whyRisky({ by, from, to, km }, { report, now }) {
  if (by === 'bmkg') {
    const when = from > now ? `mulai jam ${jam(from)}` : `sampai jam ${jam(to)}`;
    return `BMKG: hujan lebat + petir bisa turun ${when}${km > 0 ? ' di dekat lo' : ''}. Bawa jas hujan.`;
  }
  if (by === 'petir') return `${report.name} udah ada petir. Hujan bisa nyusul.`;
  if (by === 'tren') return `${report.name}: hujan bisa turun sampai jam ${jam(to)}.`;
  return `${report.name} lagi ${describe(report)}. Bisa nyampe tempat lo.`;
}

export function answer(sky) {
  const { slots, until, report, fresh, says } = sky;

  if (isWet(slots[0])) {
    const now = fresh && !says && isWet(report) ? `${report.name} lagi ${describe(report)}. ` : '';
    const dry = slots.findIndex((slot) => !isWet(slot));
    if (dry === -1) {
      return { word: 'TERJANG', line: `${now}Sampai jam ${jam(later(slots.at(-1).start, HOUR_MS))} belum ada tanda reda. Pakai jas hujan.` };
    }
    const exact = until && until > slots[dry - 1].start && until <= slots[dry].start;
    const again = slots[dry + 1] && isWet(slots[dry + 1]);
    return {
      word: 'TUNGGU',
      line: `${now}${slots[dry].kind === 'gerimis' ? 'Tinggal gerimis' : 'Reda'} sekitar jam ${jam(exact ? until : slots[dry].start)}.`
        + (again ? ' Sejam kemudian bisa hujan lagi.' : ''),
    };
  }

  const bad = slots.findIndex(isBad);
  if (bad === 0 || bad === 1) {
    const { kind, risk, start } = slots[bad];
    return { word: 'BURUAN', line: kind === 'rawan' ? whyRisky(risk, sky) : `Ramalannya hujan mulai jam ${jam(start)}.` };
  }
  const doubt = sky.guessing ? ' Ini cuma dari ramalan, cek langit dulu.' : '';
  const drizzle = slots[0].kind === 'gerimis' ? 'Paling gerimis. ' : '';
  if (bad > 1) return { word: 'GAS', line: `${drizzle}Ramalannya hujan baru mulai jam ${jam(slots[bad].start)}.${doubt}` };
  const hours = `${slots.length - 1} jam ke depan`;
  const clear = slots.some((slot) => slot.kind === 'gerimis') ? `Paling gerimis. Hujan beneran gak kelihatan ${hours}.` : `Gak kelihatan hujan ${hours}.`;
  return { word: 'GAS', line: clear + doubt };
}
