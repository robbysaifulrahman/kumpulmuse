'use strict';
/*
 * Avatar robot geometris KumpulMuse (Konsep A, 1.0.39).
 * Pustaka 16 wajah vektor SVG yang digambar sendiri untuk
 * aplikasi ini. Tiap wajah adalah gabungan bentuk kepala,
 * mata, mulut, dan aksesori. Warna kepala dipilih dari palet
 * tema aplikasi. Modul murni tanpa DOM supaya bisa diuji
 * headless dan dipakai renderer lewat window.AvatarRobot.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.AvatarRobot = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const WARNA = [
    { id: 'teal', nama: 'Teal', hex: '#0e7c86' },
    { id: 'oranye', nama: 'Oranye', hex: '#e4572e' },
    { id: 'ungu', nama: 'Ungu', hex: '#7c4d9e' },
    { id: 'hijau', nama: 'Hijau', hex: '#2e9e4f' },
    { id: 'merah-muda', nama: 'Merah muda', hex: '#e56b9f' },
    { id: 'biru', nama: 'Biru', hex: '#3e7cb1' },
    { id: 'amber', nama: 'Amber', hex: '#d9930d' },
    { id: 'merah', nama: 'Merah', hex: '#c73e3a' },
    { id: 'indigo', nama: 'Indigo', hex: '#4f5fc0' },
    { id: 'toska', nama: 'Toska', hex: '#159a8c' }
  ];

  /* bentuk: kotak, lingkaran, kubah, segienam, kapsul,
   * berlian, segitiga, persegi (tinggi).
   * mata: titik, garis (lengkung senyum), visor, bintang, kedip.
   * mulut: senyum, zigzag, datar.
   * aksesori: antena, telinga, cincin, zigzag-antena, tidak-ada. */
  const WAJAH = [
    { id: 'kotak-antena', nama: 'Kotak antena', bentuk: 'kotak', mata: 'titik', mulut: 'senyum', aksesori: 'antena' },
    { id: 'lingkaran-visor', nama: 'Lingkaran visor', bentuk: 'lingkaran', mata: 'visor', mulut: 'senyum', aksesori: 'telinga' },
    { id: 'kubah-senyum', nama: 'Kubah senyum', bentuk: 'kubah', mata: 'garis', mulut: 'senyum', aksesori: 'antena' },
    { id: 'segienam-zigzag', nama: 'Segi enam zigzag', bentuk: 'segienam', mata: 'titik', mulut: 'zigzag', aksesori: 'zigzag-antena' },
    { id: 'kapsul-cincin', nama: 'Kapsul cincin', bentuk: 'kapsul', mata: 'kedip', mulut: 'senyum', aksesori: 'cincin' },
    { id: 'kapsul-visor', nama: 'Kapsul visor', bentuk: 'kapsul', mata: 'visor', mulut: 'datar', aksesori: 'telinga' },
    { id: 'berlian-bintang', nama: 'Berlian bintang', bentuk: 'berlian', mata: 'bintang', mulut: 'senyum', aksesori: 'tidak-ada' },
    { id: 'segitiga-senyum', nama: 'Segitiga senyum', bentuk: 'segitiga', mata: 'titik', mulut: 'senyum', aksesori: 'antena' },
    { id: 'kotak-visor', nama: 'Kotak visor', bentuk: 'kotak', mata: 'visor', mulut: 'datar', aksesori: 'telinga' },
    { id: 'lingkaran-antena', nama: 'Lingkaran antena', bentuk: 'lingkaran', mata: 'titik', mulut: 'senyum', aksesori: 'antena' },
    { id: 'kubah-visor', nama: 'Kubah visor', bentuk: 'kubah', mata: 'visor', mulut: 'senyum', aksesori: 'tidak-ada' },
    { id: 'segienam-senyum', nama: 'Segi enam senyum', bentuk: 'segienam', mata: 'garis', mulut: 'senyum', aksesori: 'telinga' },
    { id: 'berlian-zigzag', nama: 'Berlian zigzag', bentuk: 'berlian', mata: 'titik', mulut: 'zigzag', aksesori: 'antena' },
    { id: 'segitiga-bintang', nama: 'Segitiga bintang', bentuk: 'segitiga', mata: 'bintang', mulut: 'datar', aksesori: 'tidak-ada' },
    { id: 'persegi-telinga', nama: 'Persegi telinga', bentuk: 'persegi', mata: 'titik', mulut: 'datar', aksesori: 'telinga' },
    { id: 'kapsul-bintang', nama: 'Kapsul bintang', bentuk: 'kapsul', mata: 'bintang', mulut: 'senyum', aksesori: 'antena' }
  ];

  const BAWAAN_NAMA = {
    mate: { wajah: 'kotak-antena', warna: '#0e7c86' },
    nexa: { wajah: 'lingkaran-visor', warna: '#e4572e' },
    pepper: { wajah: 'kubah-senyum', warna: '#7c4d9e' },
    ziggy: { wajah: 'segienam-zigzag', warna: '#2e9e4f' },
    elsa: { wajah: 'kapsul-cincin', warna: '#e56b9f' },
    bos: { wajah: 'kotak-visor', warna: '#3e7cb1' }
  };

  function wajahById(id) {
    return WAJAH.find((w) => w.id === id) || WAJAH[0];
  }
  function warnaValid(hex) {
    return /^#[0-9a-fA-F]{6}$/.test(String(hex || ''));
  }
  function bawaanUntuk(anggota) {
    const nama = String((anggota && anggota.name) || '').trim().toLowerCase();
    if (BAWAAN_NAMA[nama]) return Object.assign({}, BAWAAN_NAMA[nama]);
    const id = Math.abs(Number(anggota && anggota.id) || 0);
    const wajah = WAJAH[id % WAJAH.length];
    const warna = warnaValid(anggota && anggota.color)
      ? anggota.color
      : WARNA[id % WARNA.length].hex;
    return { wajah: wajah.id, warna };
  }
  /* Normalisasi bidang avatar anggota. Data lama tanpa avatar
   * mendapat wajah bawaan. Warna avatar menjadi warna anggota
   * supaya kartu dan aksen lain tetap sejalan. */
  function normalisasi(anggota) {
    if (!anggota || typeof anggota !== 'object') return anggota;
    const bawaan = bawaanUntuk(anggota);
    const a = anggota.avatar && typeof anggota.avatar === 'object' ? anggota.avatar : {};
    const wajah = WAJAH.some((w) => w.id === a.wajah) ? a.wajah : bawaan.wajah;
    const warna = warnaValid(a.warna) ? a.warna : bawaan.warna;
    anggota.avatar = { wajah, warna };
    anggota.color = warna;
    return anggota;
  }

  function gelapkan(hex, faktor) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) * faktor);
    const g = Math.round(((n >> 8) & 255) * faktor);
    const b = Math.round((n & 255) * faktor);
    return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  function bentukKepala(bentuk, warna, gelap) {
    switch (bentuk) {
      case 'lingkaran':
        return '<circle cx="32" cy="36" r="21" fill="' + warna + '"/>';
      case 'kubah':
        return '<path d="M13 54 V34 a19 19 0 0 1 38 0 V54 Z" fill="' + warna + '"/>';
      case 'segienam':
        return '<polygon points="32,13 51,24 51,46 32,57 13,46 13,24" fill="' + warna + '"/>';
      case 'kapsul':
        return '<rect x="15" y="13" width="34" height="44" rx="17" fill="' + warna + '"/>';
      case 'berlian':
        return '<polygon points="32,11 52,32 32,57 12,32" fill="' + warna + '"/>';
      case 'segitiga':
        return '<path d="M32 12 L54 54 Q55 57 51 57 H13 Q9 57 10 54 Z" fill="' + warna + '"/>';
      case 'persegi':
        return '<rect x="16" y="11" width="32" height="46" rx="9" fill="' + warna + '"/>';
      case 'kotak':
      default:
        return '<rect x="12" y="16" width="40" height="40" rx="13" fill="' + warna + '"/>' +
          '<rect x="12" y="16" width="40" height="40" rx="13" fill="none" stroke="' + gelap + '" stroke-opacity=".25"/>';
    }
  }
  function layarWajah(bentuk) {
    if (bentuk === 'berlian') return '<polygon points="32,22 44,34 32,49 20,34" fill="#fff7ea"/>';
    if (bentuk === 'segitiga') return '<path d="M32 25 L45 50 H19 Z" fill="#fff7ea"/>';
    if (bentuk === 'segienam') return '<polygon points="32,21 45,28 45,43 32,50 19,43 19,28" fill="#fff7ea"/>';
    if (bentuk === 'lingkaran') return '<circle cx="32" cy="37" r="14.5" fill="#fff7ea"/>';
    if (bentuk === 'kubah') return '<path d="M19 51 V36 a13 13 0 0 1 26 0 V51 Z" fill="#fff7ea"/>';
    if (bentuk === 'kapsul' || bentuk === 'persegi') {
      return '<rect x="20" y="20" width="24" height="31" rx="11" fill="#fff7ea"/>';
    }
    return '<rect x="18" y="23" width="28" height="27" rx="10" fill="#fff7ea"/>';
  }
  function mataSvg(jenis, warna) {
    const tinta = '#26303a';
    if (jenis === 'visor') {
      return '<rect x="19" y="29" width="26" height="13" rx="6.5" fill="#2b2118"/>' +
        '<circle cx="26.5" cy="35.5" r="2.6" fill="#ffd166"/>' +
        '<circle cx="37.5" cy="35.5" r="2.6" fill="#ffd166"/>';
    }
    if (jenis === 'garis') {
      return '<path d="M21 35 q4 -4.5 8 0" fill="none" stroke="' + tinta + '" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M35 35 q4 -4.5 8 0" fill="none" stroke="' + tinta + '" stroke-width="2.6" stroke-linecap="round"/>';
    }
    if (jenis === 'bintang') {
      const bintang = (cx) => '<path d="M' + cx + ' 30 l1.7 3.6 3.9.5 -2.9 2.7 .8 3.9 -3.5 -2 -3.5 2 .8 -3.9 -2.9 -2.7 3.9 -.5 Z" fill="' + tinta + '"/>';
      return bintang(25) + bintang(39);
    }
    if (jenis === 'kedip') {
      return '<path d="M20.5 34.5 l4 -2.6 M20.5 34.5 l4 1.4" stroke="' + tinta + '" stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle cx="39" cy="34" r="2.7" fill="' + tinta + '"/>' +
        '<circle cx="40" cy="33" r="0.9" fill="#ffffff"/>';
    }
    return '<circle cx="25" cy="34" r="2.8" fill="' + tinta + '"/>' +
      '<circle cx="39" cy="34" r="2.8" fill="' + tinta + '"/>' +
      '<circle cx="26" cy="33" r="0.9" fill="#ffffff"/>' +
      '<circle cx="40" cy="33" r="0.9" fill="#ffffff"/>';
  }
  function mulutSvg(jenis, mata) {
    const tinta = '#26303a';
    const y = mata === 'visor' ? 47 : 43;
    if (jenis === 'zigzag') {
      return '<path d="M24 ' + y + ' l4 -3.4 4 3.4 4 -3.4 4 3.4" fill="none" stroke="' + tinta + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
    }
    if (jenis === 'datar') {
      return '<path d="M26 ' + y + ' h12" stroke="' + tinta + '" stroke-width="2.6" stroke-linecap="round"/>';
    }
    return '<path d="M25 ' + (y - 2) + ' q7 6 14 0" fill="none" stroke="' + tinta + '" stroke-width="2.6" stroke-linecap="round"/>';
  }
  function aksesoriSvg(jenis, warna, gelap) {
    if (jenis === 'antena') {
      return '<path d="M32 16 V8" stroke="' + gelap + '" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="32" cy="6" r="3.6" fill="#f2a03d"/>';
    }
    if (jenis === 'zigzag-antena') {
      return '<path d="M32 14 l5 -5 -6 -1 5 -5" fill="none" stroke="#2e9e4f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
    }
    if (jenis === 'cincin') {
      return '<circle cx="32" cy="8" r="4" fill="none" stroke="' + warna + '" stroke-width="3.4"/>';
    }
    if (jenis === 'telinga') {
      return '<rect x="6" y="30" width="6" height="13" rx="3" fill="' + gelap + '"/>' +
        '<rect x="52" y="30" width="6" height="13" rx="3" fill="' + gelap + '"/>';
    }
    return '';
  }

  /* SVG utuh satu avatar. warna boleh hex bebas dari palet
   * atau pilihan warna pengguna. */
  function svg(wajahId, warnaHex) {
    const w = wajahById(wajahId);
    const warna = warnaValid(warnaHex) ? warnaHex : WARNA[0].hex;
    const gelap = gelapkan(warna, 0.72);
    const pipi = '<circle cx="21" cy="41" r="2.7" fill="#f4a7b9" opacity=".75"/>' +
      '<circle cx="43" cy="41" r="2.7" fill="#f4a7b9" opacity=".75"/>';
    return '<svg class="avatar-robot" viewBox="0 0 64 64" role="img" aria-label="Avatar ' + w.nama + '" xmlns="http://www.w3.org/2000/svg">' +
      aksesoriSvg(w.aksesori, warna, gelap) +
      bentukKepala(w.bentuk, warna, gelap) +
      layarWajah(w.bentuk) +
      mataSvg(w.mata, warna) +
      (w.mata === 'visor' ? '' : pipi) +
      mulutSvg(w.mulut, w.mata) +
      '</svg>';
  }
  function svgAnggota(anggota) {
    const a = anggota && anggota.avatar ? anggota.avatar : bawaanUntuk(anggota);
    return svg(a.wajah, a.warna);
  }

  return { WARNA, WAJAH, BAWAAN_NAMA, wajahById, warnaValid, bawaanUntuk, normalisasi, svg, svgAnggota };
});
