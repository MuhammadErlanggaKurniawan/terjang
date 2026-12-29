// Reads the rain radar: is it raining on this spot, and if not, how far off is the nearest rain?

export const ZOOM = 7; // the closest the free radar goes: one pixel is about 600 m in Java
export const TILE = 512;
export const REACH = 42; // pixels looked at in every direction, about 25 km
export const SIDE = 2 * REACH + 1;
const WORLD = TILE * 2 ** ZOOM;
// At 27 Indonesian airports on 29 Dec 2026 all 13 rain reports had an echo within this distance.
const HERE_KM = 0.6;
const WINDS = ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut'];

/** Where a place falls on the radar map, in pixels from its top left corner. */
export function toPixel({ latitude, longitude }) {
  const north = Math.asinh(Math.tan((latitude * Math.PI) / 180)) / Math.PI;
  return { x: ((longitude + 180) / 360) * WORLD, y: ((1 - north) / 2) * WORLD };
}

/** The tiles that cover the square around a place, and where each one goes in it. Usually one or two. */
export function tilesAround(place) {
  const { x, y } = toPixel(place);
  const [left, top] = [Math.floor(x) - REACH, Math.floor(y) - REACH];
  const tiles = [];
  for (let row = Math.floor(top / TILE); row * TILE < top + SIDE; row++) {
    for (let column = Math.floor(left / TILE); column * TILE < left + SIDE; column++) {
      tiles.push({ path: `${TILE}/${ZOOM}/${column}/${row}/2/0_0.png`, left: column * TILE - left, top: row * TILE - top });
    }
  }
  return tiles;
}

/**
 * RainViewer's Universal Blue: see-through below 15 dBZ, blue up to 35, then yellow, red, pink and white. The faintest
 * colour counts as rain like any other: it is all the radar drew at Juanda during the thunderstorm of 29 Dec 2026, 21.14.
 */
export function kindOfColour(red, blue, alpha) {
  if (alpha < 40) return 'kering'; // well above zero, because some browsers add noise to what a page reads back
  return alpha > 220 && (blue < 80 || red > 200) ? 'deras' : 'hujan';
}

/** `pixels` is the RGBA square around the place. `near` is the closest rain in it, or null. */
export function readRadar(pixels, place, at) {
  const { x, y } = toPixel(place);
  const kmPerPixel = (40075 * Math.cos((place.latitude * Math.PI) / 180)) / WORLD;
  let kind = 'kering';
  let near = null;
  for (let row = 0; row < SIDE; row++) {
    for (let column = 0; column < SIDE; column++) {
      const i = 4 * (row * SIDE + column);
      const found = kindOfColour(pixels[i], pixels[i + 2], pixels[i + 3]);
      if (found === 'kering') continue;
      const east = column + 0.5 - REACH - (x % 1);
      const south = row + 0.5 - REACH - (y % 1);
      const km = Math.hypot(east, south) * kmPerPixel;
      if (km <= HERE_KM && kind !== 'deras') kind = found;
      if (km < (near?.km ?? REACH * kmPerPixel)) {
        near = { km, side: WINDS[Math.round(Math.atan2(east, -south) / (Math.PI / 4) + 8) % 8] };
      }
    }
  }
  return { at, kind, near };
}
