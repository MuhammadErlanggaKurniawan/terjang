// Airports that report the weather every half hour, by the name people use.
export const AIRPORTS = {
  WAAA: 'Hasanuddin', WABB: 'Frans Kaisiepo', WADD: 'Ngurah Rai', WADL: 'Bandara Lombok', WADY: 'Bandara Banyuwangi',
  WAHI: 'Bandara YIA', WAHS: 'Ahmad Yani', WAJJ: 'Sentani', WALL: 'Sepinggan', WAMM: 'Sam Ratulangi', WAOO: 'Syamsudin Noor',
  WAPP: 'Pattimura', WAQQ: 'Juwata', WARR: 'Juanda', WATT: 'El Tari', WIBB: 'Sultan Syarif Kasim', WIDD: 'Hang Nadim',
  WIDN: 'Raja Haji Fisabilillah', WIEE: 'Minangkabau', WIHH: 'Halim', WIII: 'Soekarno-Hatta', WILL: 'Radin Inten',
  WIMM: 'Kualanamu', WIMN: 'Silangit', WIOO: 'Supadio', WIPP: 'Sultan Mahmud Badaruddin', WITT: 'Sultan Iskandar Muda',
};

// Rough boxes (south, north, west, east), only used to skip BMKG warnings for provinces that can't contain the rider.
// They overlap on purpose; the warning's own polygons decide.
export const BOXES = {
  'Aceh': [1.9, 6.3, 94.8, 98.5], 'Sumatera Utara': [-0.8, 4.5, 96.9, 100.6], 'Sumatera Barat': [-3.5, 1.1, 98.3, 102],
  'Riau': [-1.3, 3, 99.9, 104], 'Kep. Riau': [-1.5, 5, 103, 109.4], 'Jambi': [-3, -0.6, 101, 104.7],
  'Bengkulu': [-5.7, -2.1, 100.9, 103.9], 'Sumatera Selatan': [-5.1, -1.5, 101.9, 106.3],
  'Kep. Bangka Belitung': [-3.6, -1.3, 104.9, 108.5], 'Lampung': [-6.3, -3.5, 103.3, 106.1], 'Banten': [-7.2, -5.7, 104.9, 107],
  'Jakarta': [-7, -5, 106.2, 107.5], 'Jawa Barat': [-8, -5.8, 106.2, 109], 'Jawa Tengah': [-8.4, -5.6, 108.4, 111.9],
  'Jawa Timur': [-9, -5, 110.7, 116.6], 'Bali': [-9, -7.9, 114.3, 115.9], 'Nusa Tenggara Barat': [-9.3, -7.9, 115.6, 119.5],
  'Nusa Tenggara Timur': [-11.2, -7.8, 118.8, 125.5], 'Kalimantan Barat': [-3.3, 2.3, 108.3, 114.4],
  'Kalimantan Tengah': [-3.8, 1, 110.5, 116.1], 'Kalimantan Selatan': [-5, -1.2, 114.1, 116.9],
  'Kalimantan Timur': [-2.7, 2.8, 113.6, 119.3], 'Kalimantan Utara': [0.9, 4.6, 114.3, 118.3], 'Sulawesi Utara': [0.1, 5.8, 122.9, 127.3],
  'Gorontalo': [0, 1.3, 120.9, 123.7], 'Sulawesi Tengah': [-3.8, 1.6, 119.2, 124.4], 'Sulawesi Barat': [-3.8, -0.6, 118.5, 120],
  'Sulawesi Selatan': [-8, -1.7, 116.9, 122], 'Sulawesi Tenggara': [-6.4, -2.6, 120.7, 124.9], 'Maluku': [-8.6, -2.3, 123.9, 135.1],
  'Maluku Utara': [-2.7, 2.9, 124, 130],
};
for (const name of ['Papua', 'Papua Barat', 'Papua Barat Daya', 'Papua Tengah', 'Papua Pegunungan', 'Papua Selatan']) BOXES[name] = [-9.5, 1.5, 128.8, 141.3];

/** True for a province missing from the list too: opening one warning too many beats missing one. */
export function mayContain(province, { latitude, longitude }) {
  const box = BOXES[province];
  return !box || (latitude >= box[0] && latitude <= box[1] && longitude >= box[2] && longitude <= box[3]);
}

export function kilometres(a, b) {
  const north = (a.latitude - b.latitude) * 110.6;
  const east = (a.longitude - b.longitude) * 111.3 * Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(north, east);
}
