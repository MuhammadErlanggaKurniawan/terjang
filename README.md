# Terjang?

Web app satu layar buat yang mau naik motor: gas sekarang, buruan, tunggu reda, atau terjang pakai jas hujan.

- **Ramalan:** [Open-Meteo](https://open-meteo.com/) per jam (CC BY 4.0). Dianggap hujan kalau peluangnya 50% ke atas dan minimal 1 mm per jam. Jawabannya buat 15 menit dari sekarang.
- **Lokasi:** Surabaya, atau GPS kalau diizinin. Koordinatnya dibulatin sekitar 1 km sebelum dikirim ke Open-Meteo. Gak ada yang disimpan.
- **Desain:** jawabannya dicat di aspal. Huruf marka jalan digambar sendiri (`letters.js`), warnanya ngikutin rambu Indonesia: hijau petunjuk, kuning peringatan, merah larangan, biru perintah.
- **Font:** Overpass, lisensi OFL (`fonts/OFL.txt`).

Tanpa build dan tanpa dependency.

```sh
npm test
python3 -m http.server 8767 --bind 127.0.0.1    # lalu buka http://127.0.0.1:8767
```
