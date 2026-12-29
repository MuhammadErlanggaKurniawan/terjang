# Terjang?

Web app satu layar buat yang mau naik motor: gas sekarang, buruan, tunggu reda, atau terjang pakai jas hujan.

Yang lagi kejadian selalu menang dari ramalan. Urutannya:

1. **Mata lo.** Tombol "Di sini udah hujan" dan "Di sini kering kok".
2. **Radar hujan** [RainViewer](https://www.rainviewer.com/), gambar baru tiap 10 menit, satu piksel sekitar 600 m. Ada warna di titik lo berarti lagi hujan. Hujan dalam 6 km berarti BURUAN: di sekitar Jawa, 29 Desember 2026, 34% titik kering yang hujannya sedekat itu kehujanan dalam 30 menit.
3. **Bandara terdekat**, dipakai kalau radarnya gak kejawab, plus tanda petirnya: laporan cuaca (METAR) tiap 30 menit lewat [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/). Sampai 10 km dianggap sama dengan langit lo. Dari 10 sampai 30 km cuma jadi tanda rawan, karena hujan di satu tempat belum tentu hujan di tempat lain: di Halim dan Soekarno-Hatta yang jaraknya 30 km, pas satu hujan yang satunya ikut hujan sekitar 30% (November sampai pertengahan Desember 2026). Petir tanpa hujan dihitung rawan selama 90 menit.
4. **Peringatan dini BMKG**, kena titik lo atau dalam 10 km: [data terbuka BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)](https://data.bmkg.go.id/peringatan-dini-cuaca/).
5. **Ramalan per jam** [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), cuma buat jam berikutnya. Dianggap hujan kalau peluangnya 50% ke atas dan minimal 1 mm per jam.

Jawabannya buat 15 menit dari sekarang.

**Seberapa akurat?** Ramalan per jam dicek ke laporan Bandara Juanda, 15 Nov sampai 16 Des 2026, jam 06.00 sampai 22.00: dari 17 jam hujan sedang ke atas, 7 ketangkep. Dari 40 kali bilang hujan, 7 yang bener. Karena itu ramalan ditaruh paling bawah.

Radar dicek ke laporan 27 bandara, 29 Desember 2026, jam 19.30 sampai 21.14. Di Jawa cocok semua: 6 laporan hujan, 19 laporan kering. Di luar Jawa 7 laporan hujan ketangkep semua, tapi 16 dari 77 laporan kering kelihatan hujan di radar (Balikpapan, Tarakan, Lombok, Padang, Denpasar, Banjarmasin). Ini baru satu malam. Peta jangkauan RainViewer sendiri nandain Surabaya di luar jangkauan, padahal gambarnya ada isinya, jadi asal datanya di sini belum jelas. Deras atau enggaknya juga belum bisa dipercaya: hujan petir di Juanda jam 21.14 cuma kelihatan tipis.

- **Lokasi:** Surabaya, atau GPS kalau diizinin. Yang dikirim cuma koordinat yang dibulatin sekitar 1 km, ke Open-Meteo. Radarnya diambil per petak 300 km, terus titik lo dicari di HP lo sendiri. Gak ada yang disimpan.
- **Desain:** jawabannya dicat di aspal. Huruf marka jalan digambar sendiri (`letters.js`), warnanya ngikutin rambu Indonesia: hijau petunjuk, kuning peringatan, merah larangan, biru perintah.
- **Font:** Overpass, lisensi OFL (`fonts/OFL.txt`).

Tanpa build dan tanpa dependency.

```sh
npm test
python3 -m http.server 8767 --bind 127.0.0.1    # lalu buka http://127.0.0.1:8767
```
