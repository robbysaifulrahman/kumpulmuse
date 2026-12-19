'use strict';
/*
 * Aturan jawab grup dan hemat kuota KumpulMuse (1.0.80).
 * Modul murni: siapa yang menjawab pesan Bos, kapan diskusi
 * berjalan, panggilan berantai dari koordinator, peran tiap
 * agent, dan ringkasan konteks relevan.
 * Bawaan: @Nama hanya agent itu, tanpa @ hanya koordinator,
 * diskusi manual pilihan Bos, konteks ringkas. Balasan
 * koordinator yang menyebut @Nama memanggil agent itu,
 * rantai berhenti sesudah dua agent yang dipanggil.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.AturanGrup = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const BAWAAN = {
    tanpaMention: 'koordinator',
    diskusi: 'manual',
    konteks: 'ringkas',
    peranKetat: true
  };
  function normalisasi(pengaturan) {
    const p = pengaturan && typeof pengaturan === 'object' ? pengaturan : {};
    return {
      tanpaMention: ['koordinator', 'semua'].includes(p.tanpaMention)
        ? p.tanpaMention : BAWAAN.tanpaMention,
      diskusi: ['manual', 'otomatis'].includes(p.diskusi) ? p.diskusi : BAWAAN.diskusi,
      konteks: ['ringkas', 'penuh'].includes(p.konteks) ? p.konteks : BAWAAN.konteks,
      peranKetat: p.peranKetat !== false
    };
  }
  function koordinatorDari(members) {
    return (members || []).find((m) =>
      /koordinator|coordinator/i.test(m.role || '') || /^mate$/i.test(m.name || '')) || null;
  }
  function mentionDari(teks, members) {
    const asli = String(teks || '');
    const lower = asli.toLowerCase();
    return (members || []).filter((m) => {
      if (!m || !m.name) return false;
      if (lower.includes('@' + m.name.toLowerCase())) return true;
      const pertama = m.name.toLowerCase().split(/\s+/)[0]
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp('@' + pertama + '(?![a-z0-9])', 'i').test(asli);
    });
  }
  /* Diskusi hanya dari perintah eksplisit Bos: pesan diawali
   * kata diskusi. Peserta adalah agent yang di-mention Bos. */
  function perintahDiskusi(teks, members) {
    const t = String(teks || '').trim();
    if (!/^diskusi\b/i.test(t)) return null;
    const peserta = mentionDari(t, members);
    const topik = t.replace(/^diskusi\b\s*:?\s*/i, '')
      .replace(/@[\p{L}\p{N}_.-]+/gu, '').replace(/\s+/g, ' ').trim();
    return { topik: topik || 'Topik diskusi tim', peserta };
  }
  /* Sasaran jawab pesan Bos. Mention menang mutlak, agent
   * lain diam total dan tidak menerima relay. */
  function sasaranJawab(teks, members, pengaturan) {
    const aturan = normalisasi(pengaturan);
    const daftar = members || [];
    const diskusi = perintahDiskusi(teks, daftar);
    if (diskusi) {
      return { jenis: 'diskusi', members: diskusi.peserta, topik: diskusi.topik };
    }
    const disebut = mentionDari(teks, daftar);
    if (disebut.length) return { jenis: 'mention', members: disebut };
    if (aturan.tanpaMention === 'semua') return { jenis: 'semua', members: daftar.slice() };
    const koordinator = koordinatorDari(daftar);
    return { jenis: 'koordinator', members: koordinator ? [koordinator] : daftar.slice(0, 1) };
  }
  /* Panggilan berantai: balasan agent mana pun yang menyebut
   * @Nama memicu agent itu, termasuk lempar balik ke
   * koordinator dan kembali lagi. Batas enam panggilan,
   * satu agent paling banyak dipanggil dua kali, pasangan
   * dan isi yang sama tidak diulang, agent lain diam. */
  const PANGGILAN_MAKS = 6;
  function rencanaPanggilan(pilihan) {
    const o = pilihan || {};
    const members = o.members || [];
    const pengirim = o.pengirim || null;
    if (!pengirim) return [];
    const sisa = PANGGILAN_MAKS - (o.jumlahDipanggil || 0);
    if (sisa <= 0) return [];
    const riwayat = o.riwayatPanggilan || [];
    const hitungSasaran = {};
    riwayat.forEach((k) => {
      const sasaran = String(k).split('>')[1].split(':')[0];
      if (sasaran) hitungSasaran[sasaran] = (hitungSasaran[sasaran] || 0) + 1;
    });
    const isi = String(o.teks || '').replace(/\s+/g, ' ').trim().toLowerCase();
    return mentionDari(o.teks, members)
      .filter((m) => String(m.id) !== String(pengirim.id))
      .filter((m) => (hitungSasaran[String(m.id)] || 0) < 2)
      .filter((m) => !riwayat.includes(pengirim.id + '>' + m.id + ':' + isi))
      .slice(0, sisa);
  }
  /* Teks relay untuk agent yang dipanggil: konteks panggilan
   * Bos dan balasan pemanggilnya ikut, supaya agent itu tahu
   * kenapa ia dipanggil tanpa menerima seluruh riwayat grup. */
  function teksPanggilan(pilihan) {
    const o = pilihan || {};
    const bagian = [];
    if (o.pesanBos) bagian.push('Bos menulis di grup: ' + ringkasTeks(o.pesanBos, 400));
    if (o.pengirim && o.teksBalasan) {
      bagian.push(o.pengirim.name + ' memanggilmu di grup: ' + ringkasTeks(o.teksBalasan, 600));
    }
    bagian.push('Jawab panggilan ini langsung di grup sesuai peranmu, singkat. ' +
      'Sebut @Nama hanya bila memang perlu memanggil satu agent lain.');
    return bagian.join('\n\n');
  }
  const PERAN_TETAP = [
    [/^mate$/i, 'koordinator, membagi tugas dan merangkum keputusan Bos'],
    [/^pepper$/i, 'riset dan strategi'],
    [/^ciora$/i, 'penulis dan konten'],
    [/^nexa$/i, 'visual dan produksi'],
    [/^elsa$/i, 'pemeriksa hasil dan klaim'],
    [/^ziggy$/i, 'cadangan, mengerjakan tugas yang diberikan koordinator atau Bos']
  ];
  function peranAgent(member) {
    if (!member) return '';
    const tetap = PERAN_TETAP.find(([re]) => re.test(member.name || ''));
    if (tetap) return tetap[1];
    return String(member.role || 'anggota tim').trim();
  }
  /* Instruksi peran singkat yang ditempel ke pesan relay.
   * Agent menjawab sesuai perannya, pertanyaan di luar peran
   * diteruskan koordinator, agent lain diam. */
  function instruksiPeran(member, pengaturan) {
    const aturan = normalisasi(pengaturan);
    if (!aturan.peranKetat || !member) return '';
    const koordinator = koordinatorDari([member]);
    return '[Aturan grup] Kamu ' + member.name + ', peranmu ' + peranAgent(member) +
      '. Jawab hanya sesuai peranmu dan singkat. Bila pertanyaan ini di luar peranmu, ' +
      'katakan singkat agent mana yang tepat, jangan mengerjakan bagian agent lain. ' +
      'Bila kamu melempar diskusi atau tugas ke agent lain, tulis @Nama di balasanmu ' +
      'supaya aplikasi meneruskan panggilan itu ke agent tersebut. ' +
      'Laporan memakai format tetap: Tugas, Hasil, Hambatan, Langkah berikutnya. ' +
      'Bila Bos perlu memilih di antara beberapa jalan, akhiri balasan dengan blok ' +
      '"Pilihan:" lalu tiap pilihan satu baris diawali strip, dua sampai enam pilihan. ' +
      'Aplikasi mengubahnya jadi tombol pilihan di chat.';
  }
  function ringkasTeks(teks, maks) {
    const t = String(teks || '').replace(/\s+/g, ' ').trim();
    const batas = maks || 240;
    return t.length > batas ? t.slice(0, batas - 1) + '…' : t;
  }
  /* Konteks hemat kuota: ringkasan relevan saja. Topik grup,
   * pesan Bos terakhir sebelum pemicu, dan tugas aktif agent
   * itu. Seluruh riwayat grup tidak dikirim. */
  function ringkasanKonteks(pilihan) {
    const o = pilihan || {};
    const baris = [];
    if (o.topik) baris.push('Topik grup: ' + ringkasTeks(o.topik, 160));
    if (o.pesanBosTerakhir) {
      baris.push('Pesan Bos sebelumnya: ' + ringkasTeks(o.pesanBosTerakhir, 240));
    }
    if (o.tugasAktif) baris.push('Tugas aktifmu: ' + ringkasTeks(o.tugasAktif, 160));
    if (!baris.length) return '';
    return '[Konteks ringkas]\n' + baris.join('\n');
  }
  function teksUntukAgent(teks, member, pengaturan, konteks) {
    const aturan = normalisasi(pengaturan);
    const bagian = [];
    const peran = instruksiPeran(member, aturan);
    if (peran) bagian.push(peran);
    if (aturan.konteks === 'ringkas') {
      const ringkas = ringkasanKonteks(konteks);
      if (ringkas) bagian.push(ringkas);
    }
    bagian.push(String(teks || ''));
    return bagian.join('\n\n');
  }
  return {
    BAWAAN, PANGGILAN_MAKS, normalisasi, koordinatorDari, mentionDari, perintahDiskusi,
    sasaranJawab, rencanaPanggilan, teksPanggilan,
    peranAgent, instruksiPeran, ringkasanKonteks, teksUntukAgent
  };
});
