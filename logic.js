// Turns an hourly forecast into one answer for someone about to ride. No DOM here, so node can test it.

// Below 1 mm an hour a rider gets damp, not soaked; from 5 mm the road itself is the problem.
const SOAKING_MM = 1;
const HEAVY_MM = 5;
const LIKELY_PERCENT = 50;
// Nobody leaves the second they look, so the answer is for a quarter of an hour from now.
const GETTING_READY_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const SLOTS = 7;

export function kindOf(chance, mm) {
  if (chance < LIKELY_PERCENT || mm < 0.1) return 'kering';
  if (mm < SOAKING_MM) return 'gerimis';
  return mm < HEAVY_MM ? 'hujan' : 'deras';
}

const isWet = (slot) => slot.kind === 'hujan' || slot.kind === 'deras';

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

// The rider can see the sky and the forecast can't, so their word replaces the first hour.
export function correctNow(slots) {
  const [first, ...rest] = slots;
  return [{ ...first, kind: isWet(first) ? 'kering' : 'hujan' }, ...rest];
}

export const jam = (date) => `${String(date.getHours()).padStart(2, '0')}.00`;

export function answer(slots) {
  const last = slots[slots.length - 1];
  const firstWet = slots.findIndex(isWet);

  if (firstWet === 0) {
    const dry = slots.findIndex((slot) => !isWet(slot));
    if (dry === -1) {
      return { word: 'TERJANG', line: `Sampai jam ${jam(new Date(last.start.getTime() + HOUR_MS))} belum ada tanda reda. Pakai jas hujan.` };
    }
    const again = slots[dry + 1] && isWet(slots[dry + 1]);
    const easing = slots[dry].kind === 'gerimis' ? `Tinggal gerimis sekitar jam ${jam(slots[dry].start)}.` : `Reda sekitar jam ${jam(slots[dry].start)}.`;
    return {
      word: 'TUNGGU',
      line: `${easing}${again ? ' Langsung jalan, sejam kemudian hujan lagi.' : ''}`,
    };
  }

  const drizzle = slots[0].kind === 'gerimis' ? 'Paling gerimis. ' : '';
  if (firstWet === 1) return { word: 'BURUAN', line: `${drizzle}Jam ${jam(slots[1].start)} hujannya turun.` };
  if (firstWet > 1) return { word: 'GAS', line: `${drizzle}Hujan baru turun sekitar jam ${jam(slots[firstWet].start)}.` };
  const hours = `${slots.length - 1} jam ke depan`;
  return {
    word: 'GAS',
    line: slots.some((slot) => slot.kind === 'gerimis') ? `Paling gerimis. Hujan beneran gak kelihatan ${hours}.` : `Gak kelihatan hujan ${hours}.`,
  };
}
