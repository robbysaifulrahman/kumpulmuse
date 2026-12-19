'use strict';
/*
 * Sidik jari pesan agent KumpulMuse (1.0.65).
 *
 * Balasan yang sama bisa terpanen dua kali, misalnya
 * konfirmasi peran tampil sebagai balasan awal lalu muncul
 * lagi sesudah ronde diskusi. Modul murni ini memberi tiap
 * balasan agent sidik dari teks ternormalisasi, kunci node
 * halaman, dan waktu halaman bila terbaca. Pesan yang sama
 * dari agent yang sama pada grup dan ronde yang sama hanya
 * masuk satu kali. Balasan yang sama pada ronde berbeda
 * tetap boleh masuk, karena agent memang bisa mengulang
 * kalimat yang sama untuk pertanyaan baru.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.SidikPesan = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function normalisasiTeks(teks) {
    return String(teks || '')
      .toLowerCase()
      .replace(/[*_`#>]/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function hash(teks) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    const s = String(teks || '');
    for (let i = 0; i < s.length; i++) {
      h1 ^= s.charCodeAt(i);
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 = (Math.imul(h2, 31) + s.charCodeAt(i)) >>> 0;
    }
    return h1.toString(36) + '-' + h2.toString(36);
  }

  function namaLampiran(pesan) {
    const daftar = [];
    if (pesan && pesan.attachment && pesan.attachment.name) daftar.push(pesan.attachment.name);
    (pesan && pesan.attachments || []).forEach((a) => { if (a && a.name) daftar.push(a.name); });
    return daftar.sort().join('|');
  }

  /* Sidik satu pesan. Kunci node dan waktu halaman ikut
   * bila ada, jadi node balasan lama yang terpanen ulang
   * dikenali walau teksnya berubah sedikit. */
  function sidik(pesan) {
    if (!pesan) return '';
    const teks = normalisasiTeks(pesan.body != null ? pesan.body : pesan.isi);
    const lampiran = namaLampiran(pesan);
    if (!teks && !lampiran) return '';
    return hash([
      pesan.memberId != null ? pesan.memberId : '',
      pesan.groupId != null ? 'grup:' + pesan.groupId : 'pribadi',
      teks,
      lampiran,
      pesan.kunciHalaman || '',
      pesan.waktuHalaman || ''
    ].join('\n'));
  }

  function teksSama(a, b) {
    const ta = normalisasiTeks(a && (a.body != null ? a.body : a.isi));
    const tb = normalisasiTeks(b && (b.body != null ? b.body : b.isi));
    if (ta || tb) return ta.length > 0 && ta === tb;
    const la = namaLampiran(a);
    return !!la && la === namaLampiran(b);
  }

  /* Dua pesan agent dianggap dobel bila agent dan grupnya
   * sama, teksnya sama, dan keduanya berasal dari ronde
   * yang sama atau node halaman yang sama. Ronde berbeda
   * dengan node berbeda adalah pengulangan yang sah. */
  function adalahDobel(lama, baru) {
    if (!lama || !baru) return false;
    if (lama.senderType !== 'member' || baru.senderType !== 'member') return false;
    if (String(lama.memberId) !== String(baru.memberId)) return false;
    if (String(lama.groupId != null ? lama.groupId : '') !==
        String(baru.groupId != null ? baru.groupId : '')) return false;
    const kunciSama = !!lama.kunciHalaman && lama.kunciHalaman === baru.kunciHalaman;
    const waktuSama = !!lama.waktuHalaman && lama.waktuHalaman === baru.waktuHalaman;
    if ((kunciSama || waktuSama) && teksSama(lama, baru)) return true;
    if (!teksSama(lama, baru)) return false;
    if (lama.round != null && baru.round != null) {
      return Number(lama.round) === Number(baru.round);
    }
    const ta = Number(lama.ts || 0);
    const tb = Number(baru.ts || Date.now());
    return ta > 0 && Math.abs(tb - ta) <= 10 * 60 * 1000;
  }

  function cariDobel(daftar, baru) {
    return (daftar || []).find((lama) => adalahDobel(lama, baru)) || null;
  }

  /* Bersihkan riwayat lama yang sudah dobel saat aplikasi
   * dibuka. Salinan pertama dipertahankan, urutan pesan
   * lain tidak berubah. */
  function bersihkanDobel(daftar) {
    const hasil = [];
    (daftar || []).forEach((pesan) => {
      if (pesan && pesan.senderType === 'member' && cariDobel(hasil, pesan)) return;
      hasil.push(pesan);
    });
    return hasil;
  }

  /* Chat pribadi menyimpan pesan sebagai { dari, isi, ts }.
   * Balasan agent yang sama berurutan dekat dibersihkan,
   * pengulangan sesudah jeda panjang tetap dipertahankan. */
  function bersihkanDobelPribadi(daftar, memberId) {
    const hasil = [];
    (daftar || []).forEach((pesan) => {
      if (pesan && pesan.dari === 'agent') {
        const dobel = hasil.some((lama) => lama && lama.dari === 'agent' &&
          teksSama({ body: lama.isi, attachment: lama.attachment },
                   { body: pesan.isi, attachment: pesan.attachment }) &&
          ((lama.kunciHalaman && lama.kunciHalaman === pesan.kunciHalaman) ||
           Math.abs(Number(pesan.ts || 0) - Number(lama.ts || 0)) <= 10 * 60 * 1000));
        if (dobel) return;
      }
      hasil.push(pesan);
    });
    return hasil;
  }

  return { normalisasiTeks, sidik, teksSama, adalahDobel, cariDobel,
    bersihkanDobel, bersihkanDobelPribadi };
});
