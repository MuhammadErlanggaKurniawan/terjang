// Turns what the radar and the airport see, what BMKG warns about and an hourly forecast into one answer. No DOM here, so node can test it.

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
// Closer than this, the airport's weather is taken as the rider's own. Farther off it is only a sign: between Halim and
// Soekarno-Hatta, 30 km apart, rain at one meant rain at the other within 15 minutes about 30% of the time.
const SAME_SKY_KM = 10;
// At Juanda (15 Nov to 16 Dec 2026) rain followed thunder within 90 minutes 10 times out of 28, against 18 out of 363 at any time.
const THUNDER_MS = 90 * MINUTE_MS;
// A new radar picture comes every ten minutes; two missed ones and it no longer shows now.
const RADAR_FRESH_MS = 30 * MINUTE_MS;
// Around Java on 29 Dec 2026, rain reached 34% of the spots with rain within 6 km in the next half hour. Of all the spots it
// reached, 76% had it that close. Following which way the rain moved did no better than distance alone.
const NEAR_KM = 6;
const NEAR_MS = 30 * MINUTE_MS;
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
 * What is seen beats what is forecast: the rider first (`says`: 'hujan', 'kering' or null), then the radar over the spot,
 * then the nearest airport, and the hourly forecast only for what nobody has seen yet. `warnings` is undefined when BMKG couldn't be reached.
 * `spot` is what distances are measured from, in words: 'lo', or the city when the rider's position is unknown.
 */
export function weigh({ slots, radar = null, report = null, warnings, says = null, spot = 'lo', now }) {
  const seen = report && now - report.at <= REPORT_FRESH_MS ? report : null;
  const scan = radar && now - radar.at <= RADAR_FRESH_MS ? radar : null;
  const here = scan ?? (seen && seen.km <= SAME_SKY_KM ? seen : null);
  const wetThere = Boolean(seen && isWet(seen));
  const witnessed = says ? says === 'hujan' : Boolean(here && isWet(here));
  const raining = witnessed || (!says && !here && isWet(slots[0]));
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
  if (scan?.near?.km <= NEAR_KM && !raining) risks.push({ by: 'radar', from: scan.at, to: later(now, NEAR_MS) });
  if (wetThere && !raining && !scan) risks.push({ by: 'hujan', from: seen.at, to: later(seen.at, THUNDER_MS) });
  if (warning) risks.push({ by: 'bmkg', ...warning });
  if (seen?.expects) risks.push({ by: 'tren', ...seen.expects });
  if (seen?.thunder && !wetThere) risks.push({ by: 'petir', from: seen.at, to: later(seen.at, THUNDER_MS) });

  const weighed = slots.map((slot, i) => {
    let { kind } = slot;
    if (i === 0 && !raining && (says || here)) kind = !says && here.kind === 'gerimis' ? 'gerimis' : 'kering';
    if (raining && (i === 0 || (until && slot.start < until)) && !isWet({ kind })) kind = !says && scan ? scan.kind : wetThere ? seen.kind : 'hujan';
    const end = later(slot.start, HOUR_MS);
    const risk = risks.find(({ from, to }) => from < end && to > slot.start && to > now);
    return risk && !isWet({ kind }) ? { ...slot, kind: 'rawan', risk } : { ...slot, kind };
  });
  return { slots: weighed, raining, until, warning, scan, report, fresh: Boolean(seen), guessing: !scan && !seen && !says && !warnings, says, spot, now };
}

export const distance = (km, spot) => `${Math.max(1, Math.round(km))} km dari ${spot}`;

/** "Juanda", or "Juanda, 15 km dari lo," when it is too far to speak for the rider's own sky. */
const airportOf = ({ report, spot }) => report.km > SAME_SKY_KM ? `${report.name}, ${distance(report.km, spot)},` : report.name;

const at = (spot) => (spot === 'lo' ? 'tempat lo' : spot);

/** The nearest rain on the radar: "4 km di timur". */
export const whereabouts = ({ km, side }) => `${km < 1 ? 'kurang dari 1' : Math.round(km)} km di ${side}`;

function whyRisky({ by, from, to, km }, sky) {
  const { report, scan, spot, now } = sky;
  if (by === 'radar') return `Di ${at(spot)} kering, tapi ada hujan ${whereabouts(scan.near)}.`;
  if (by === 'bmkg') {
    const when = from > now ? `mulai jam ${jam(from)}` : `sampai jam ${jam(to)}`;
    return `BMKG: hujan lebat + petir bisa turun ${when}${km > 0 ? ` di dekat ${spot}` : ''}. Bawa jas hujan.`;
  }
  const airport = airportOf(sky);
  if (by === 'petir') return `${airport} udah ada petir. Hujan bisa nyusul.`;
  if (by === 'tren') return `${airport} bisa hujan sampai jam ${jam(to)}.`;
  return `${airport} lagi ${describe(report)}. Bisa nyampe tempat lo.`;
}

export function answer(sky) {
  const { slots, until, report, scan, fresh, says, spot } = sky;

  if (isWet(slots[0])) {
    // Of the spots with rain on the radar, about 7 in 10 still had it an hour later, so no time is promised.
    if (scan && !says) return { word: 'TUNGGU', line: `Di ${at(spot)} lagi ${describe(scan)}. Belum ketahuan kapan redanya, cek lagi nanti.` };
    const now = says ? '' : fresh && isWet(report) ? `${airportOf(sky)} lagi ${describe(report)}. ` : 'Ramalannya lagi hujan. ';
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
  // With the radar clear, a forecast of rain is mentioned but doesn't hurry anyone: at Juanda it was right 7 times out of 40.
  const onlyForecast = Boolean(scan) && bad === 1 && isWet(slots[1]);
  if ((bad === 0 || bad === 1) && !onlyForecast) {
    const { kind, risk, start } = slots[bad];
    return { word: 'BURUAN', line: kind === 'rawan' ? whyRisky(risk, sky) : `Ramalannya hujan mulai jam ${jam(start)}.` };
  }
  if (scan) {
    const rain = scan.near ? `Hujan terdekat ${whereabouts(scan.near)}.` : 'Gak ada hujan dalam 25 km.';
    const ahead = bad > 0 && isWet(slots[bad]) ? ` Ramalannya hujan mulai jam ${jam(slots[bad].start)}.` : '';
    return { word: 'GAS', line: `Di ${at(spot)} kering. ${rain}${ahead}` };
  }
  const doubt = sky.guessing ? ' Ini cuma dari ramalan, cek langit dulu.' : '';
  const drizzle = slots[0].kind === 'gerimis' ? 'Paling gerimis. ' : '';
  if (bad > 1) return { word: 'GAS', line: `${drizzle}Ramalannya hujan baru mulai jam ${jam(slots[bad].start)}.${doubt}` };
  const hours = `${slots.length - 1} jam ke depan`;
  const clear = slots.some((slot) => slot.kind === 'gerimis') ? `Paling gerimis. Hujan beneran gak kelihatan ${hours}.` : `Gak kelihatan hujan ${hours}.`;
  return { word: 'GAS', line: clear + doubt };
}
