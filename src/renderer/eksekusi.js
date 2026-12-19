'use strict';
/*
 * Eksekusi tugas agent KumpulMuse (1.0.78).
 * Modul murni: nama folder tugas, perintah kerja untuk agent,
 * pengenalan tugas dari pesan Bos, berkas hasil baru, dan
 * klasifikasi hambatan. Folder sungguhan dikelola proses
 * utama lewat src/folder-kerja.js.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EksekusiTugas = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function teks(v, maks) {
    return String(v == null ? '' : v).trim().slice(0, maks || 2000);
  }
  function slugFolder(judul) {
    const slug = String(judul || '')
      .toLowerCase()
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .replace(/-+$/g, '');
    return slug || 'tugas';
  }
  function namaFolderTugas(tugas) {
    const id = Number(tugas && tugas.id) || 0;
    return 'tugas-' + id + '-' + slugFolder(tugas && tugas.judul);
  }
  function jalurBersih(jalur) {
    return String(jalur || '').replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  }
  function jalurToolDalamTugas(relatif, jalurTool) {
    const folder = jalurBersih(relatif);
    const tujuan = jalurBersih(jalurTool);
    if (!folder || !tujuan) return false;
    if (tujuan.split('/').includes('..')) return false;
    return tujuan === folder || tujuan.startsWith(folder + '/');
  }

  /* Perintah kerja yang diterima agent penanggung jawab.
   * Isinya tugas, peran, folder tugas, tool berizin, kewajiban
   * berkas hasil, dan format laporan akhir. */
  function perintahKerja(pilihan) {
    const o = pilihan || {};
    const tugas = o.tugas || {};
    const member = o.member || {};
    const relatif = jalurBersih(o.relatif || namaFolderTugas(tugas));
    const pluginNames = (o.pluginNames || []).filter(Boolean);
    const baris = [
      '[Perintah kerja KumpulMuse]',
      'Kamu ' + (member.name || 'agent') + (member.role ? ', peranmu ' + member.role : '') +
        '. Tugas ini untuk dikerjakan sekarang, bukan hanya dibahas.',
      '',
      'Tugas: ' + teks(tugas.judul, 160)
    ];
    if (teks(tugas.deskripsi, 2000)) baris.push('Rincian: ' + teks(tugas.deskripsi, 2000));
    if (tugas.tenggat) baris.push('Tenggat: ' + tugas.tenggat);
    if (teks(o.catatan, 1000)) {
      baris.push('', (o.jenis === 'revisi' ? 'Catatan revisi Bos: ' : 'Catatan: ') + teks(o.catatan, 1000));
    }
    if (teks(o.hasilPemeriksaan, 1000)) {
      baris.push('', 'Hasil pemeriksaan: ' + teks(o.hasilPemeriksaan, 1000));
    }
    baris.push(
      '',
      'Folder tugasmu: ' + relatif,
      'Lampiran awal, bila ada, tersimpan di ' + relatif + '/lampiran-awal/. Baca lewat tool daftar_folder dan baca_berkas.',
      'Tool plugin yang boleh kamu pakai: ' + (pluginNames.length ? pluginNames.join(', ') : 'Berkas lokal') + '.',
      '',
      'Cara kerja:',
      '1. Kerjakan tugasnya sampai menghasilkan berkas hasil di folder tugas. Nama berkas bebas dan jelas, contoh ' +
        relatif + '/hasil.md. Tulis lewat tool tulis_berkas dari plugin "Berkas lokal" dengan path persis diawali "' +
        relatif + '/". Penulisan di dalam folder tugas ini sudah diizinkan Bos lewat penugasan ini.',
      '2. Bila perlu bahan, baca lampiran awal atau pakai tool lain yang berizin lebih dulu, lalu tetap tulis berkas hasil.',
      '3. Sesudah berkas hasil tertulis, balas laporan akhir persis format ini:',
      'Tugas: ' + teks(tugas.judul, 160),
      'Hasil: sebut berkas hasil yang kamu tulis dan ringkasan isinya. Kemajuan 100%.',
      'Hambatan: tidak ada',
      'Langkah berikutnya: menunggu persetujuan Bos',
      '',
      'Bila benar benar terhambat, tetap balas format laporan yang sama, isi Hambatan dengan sebabnya dan Kemajuan persen terakhir. Jangan mengarang berkas hasil yang belum tertulis.',
      '',
      'Bila Bos perlu memilih jalan sebelum kamu lanjut, akhiri balasan dengan blok "Pilihan:" lalu tiap pilihan satu baris diawali strip, dua sampai enam pilihan. Aplikasi mengubahnya jadi tombol pilihan di chat.'
    );
    return baris.join('\n');
  }

  function perintahPeriksa(pilihan) {
    const o = pilihan || {};
    const tugas = o.tugas || {};
    const member = o.member || {};
    const relatif = jalurBersih(o.relatif || namaFolderTugas(tugas));
    const berkas = (o.berkas || []).map((b) => b.nama || b.name || b).filter(Boolean);
    return [
      '[Perintah pemeriksaan KumpulMuse]',
      'Kamu ' + (member.name || 'agent pemeriksa') + (member.role ? ', peranmu ' + member.role : '') +
        '. Periksa hasil tugas ini sekarang.',
      '',
      'Tugas: ' + teks(tugas.judul, 160),
      tugas.deskripsi ? 'Rincian: ' + teks(tugas.deskripsi, 2000) : '',
      'Folder tugas: ' + relatif,
      'Berkas hasil: ' + (berkas.length ? berkas.join(', ') : 'belum terbaca'),
      '',
      'Baca berkas hasil lewat tool baca_berkas dari plugin "Berkas lokal", path diawali "' + relatif + '/".',
      'Sesudah membaca, balas persis format ini:',
      'Tugas: ' + teks(tugas.judul, 160),
      'Hasil: pemeriksaan lolos, atau pemeriksaan minta revisi beserta alasan singkatnya. Kemajuan 100%.',
      'Hambatan: tidak ada',
      'Langkah berikutnya: menunggu persetujuan Bos',
      '',
      'Bila Bos perlu memilih jalan, akhiri balasan dengan blok "Pilihan:" lalu tiap pilihan satu baris diawali strip. Aplikasi mengubahnya jadi tombol pilihan di chat.'
    ].filter(Boolean).join('\n');
  }

  /* Tugas dari pesan Bos di grup. Hanya bentuk eksplisit:
   * Tugas: judul @Pepper
   * Tugas untuk Pepper: judul
   * Mention dan obrolan biasa tidak jadi kartu (1.0.78). */
  function parseTugasBos(isi, members) {
    const t = String(isi || '').trim();
    if (!t) return [];
    const daftar = members || [];
    const cari = (nama) => daftar.find((m) =>
      String(m.name || '').toLowerCase() === String(nama || '').toLowerCase());
    const hasil = [];
    const sudah = new Set();
    const tambah = (member, judul) => {
      const bersih = teks(judul, 160)
        .replace(/@[\p{L}\p{N}_.-]+/gu, '')
        .replace(/\s+/g, ' ')
        .replace(/^[:\-\s]+/, '')
        .trim();
      if (!member || bersih.length < 3 || sudah.has(member.id)) return;
      sudah.add(member.id);
      hasil.push({ memberId: member.id, judul: bersih, deskripsi: t });
    };
    let cocok = /^tugas\s+untuk\s+@?([\p{L}\p{N}_.-]+)\s*:\s*([\s\S]+)$/iu.exec(t);
    if (cocok) {
      tambah(cari(cocok[1]), cocok[2]);
      return hasil;
    }
    cocok = /^tugas\s*:\s*([\s\S]+)$/iu.exec(t);
    if (cocok) {
      const mention = Array.from(t.matchAll(/@([\p{L}\p{N}_.-]+)/gu))
        .map((m) => cari(m[1])).filter(Boolean);
      if (!mention.length) return [];
      mention.forEach((m) => tambah(m, cocok[1]));
      return hasil;
    }
    return [];
  }

  function laporanSelesai(laporan) {
    if (!laporan || !laporan.hasil) return false;
    const hambatan = String(laporan.hambatan || '').trim().toLowerCase();
    if (hambatan && !/^(tidak ada|tak ada|nihil|-|none|aman)\b/.test(hambatan)) return false;
    const gabungan = (laporan.hasil + ' ' + (laporan.langkah || '') + ' ' +
      (laporan.kemajuan || '')).toLowerCase();
    return /100\s*%|menunggu persetujuan|siap diperiksa|selesai|tuntas|rampung|beres/.test(gabungan);
  }
  function pemeriksaanLolos(laporan) {
    const isi = String((laporan && laporan.hasil) || '').toLowerCase();
    if (/minta revisi|perlu revisi|belum lolos|tidak lolos/.test(isi)) return false;
    return /lolos|setuju|layak/.test(isi);
  }

  /* Berkas hasil adalah berkas yang baru muncul atau berubah
   * sesudah eksekusi mulai. Lampiran awal tidak dihitung. */
  function berkasHasilBaru(awal, sekarang) {
    const petaAwal = new Map((awal || []).map((b) => [
      jalurBersih(b.relRelatif || b.relatif || b.nama || b.name),
      (b.ukuran || b.size || 0) + ':' + (b.diubahAt || b.mtimeMs || 0)
    ]));
    return (sekarang || []).filter((b) => {
      const rel = jalurBersih(b.relRelatif || b.relatif || b.nama || b.name);
      if (!rel || rel.includes('/lampiran-awal/') || rel.startsWith('lampiran-awal/')) return false;
      const sidik = (b.ukuran || b.size || 0) + ':' + (b.diubahAt || b.mtimeMs || 0);
      return petaAwal.get(rel) !== sidik;
    });
  }

  function klasifikasiHambatan(pesan) {
    const p = String(pesan || '');
    if (/belum login|login dulu|halaman login|masuk dulu/i.test(p)) {
      return { jenis: 'login', label: 'Buka ruang akun' };
    }
    if (/plugin|tool.*tidak|belum terhubung|folder.*belum|izin memakai/i.test(p)) {
      return { jenis: 'plugin', label: 'Hubungkan plugin' };
    }
    if (/ditolak|menolak/i.test(p)) {
      return { jenis: 'ditolak', label: 'Jalankan lagi' };
    }
    return { jenis: 'lain', label: 'Jalankan lagi' };
  }

  function tambahLogTugas(tugas, isi, sekarang) {
    if (!tugas) return null;
    if (!Array.isArray(tugas.logEksekusi)) tugas.logEksekusi = [];
    const entri = {
      ts: sekarang || Date.now(),
      teks: teks(isi, 500)
    };
    tugas.logEksekusi.push(entri);
    if (tugas.logEksekusi.length > 50) {
      tugas.logEksekusi = tugas.logEksekusi.slice(-50);
    }
    tugas.diubahAt = entri.ts;
    return entri;
  }

  return {
    slugFolder, namaFolderTugas, jalurBersih, jalurToolDalamTugas,
    perintahKerja, perintahPeriksa, parseTugasBos,
    laporanSelesai, pemeriksaanLolos, berkasHasilBaru,
    klasifikasiHambatan, tambahLogTugas
  };
});
