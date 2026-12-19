'use strict';
/*
 * Indikator agent sedang bekerja KumpulMuse (1.0.65).
 *
 * Satu pengelola murni menyimpan keadaan tiap agent per
 * konteks chat. Chat pribadi memakai konteks pribadi,
 * Grup Tim memakai konteks grup dengan id grupnya. Urutan
 * tampil mengikuti waktu agent mulai bekerja, perubahan
 * keadaan tidak menggeser urutan itu.
 *
 * Keadaan dibaca dari tahap relay dan indikator halaman
 * muse.ai: menyiapkan, mengirim, memikir, mengetik,
 * membuat gambar, membuat video, memeriksa berkas, dan
 * mencari balasan. Balasan yang masuk menghapus indikator.
 * Batas waktu yang habis mengubahnya jadi pesan gagal yang
 * jelas selama beberapa saat, lalu indikator dibersihkan
 * pemanggil.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.IndikatorKerja = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const LABEL = {
    antre: 'menunggu giliran',
    menyiapkan: 'sedang menyiapkan sesi',
    mengirim: 'sedang mengirim pesan',
    memikir: 'sedang memikir',
    mengetik: 'sedang mengetik',
    'membuat-gambar': 'sedang membuat gambar',
    'membuat-video': 'sedang membuat video',
    'memeriksa-berkas': 'sedang memeriksa berkas',
    'mencari-balasan': 'sedang mencari balasan',
    'menjawab-api': 'sedang menjawab lewat API',
    bekerja: 'sedang bekerja',
    gagal: 'gagal menjawab'
  };

  function teksKeadaan(nama, keadaan) {
    const label = LABEL[keadaan] || LABEL.bekerja;
    return String(nama || 'Agent') + ' ' + label + '…';
  }

  /* Terjemahkan kode relay dan teks status lama menjadi
   * keadaan indikator. Urutan pemeriksaan penting: media
   * dan berkas lebih khusus daripada kata sedang umum. */
  function keadaanDariStatus(status) {
    const s = String(status || '').trim().toLowerCase();
    if (!s) return '';
    if (s === 'mencari-balasan' || /mencari balasan|mengambil balasan/.test(s)) {
      return 'mencari-balasan';
    }
    if (/sedang-bekerja-video|membuat video|creating[^.]*video|generating[^.]*video/.test(s)) {
      return 'membuat-video';
    }
    if (/sedang-bekerja-gambar|membuat gambar|creating[^.]*(image|picture|photo)|generating[^.]*(image|picture|photo)/.test(s)) {
      return 'membuat-gambar';
    }
    if (/memeriksa berkas|membaca berkas|checking[^.]*(file|document)|reviewing[^.]*(file|document)|reading[^.]*(file|document)/.test(s)) {
      return 'memeriksa-berkas';
    }
    if (/sedang memikir|sedang berpikir|thinking|reasoning/.test(s)) return 'memikir';
    if (/sedang mengetik|sedang menulis|typing|writing/.test(s)) return 'mengetik';
    if (/menjawab lewat api/.test(s)) return 'menjawab-api';
    if (/menunggu giliran/.test(s)) return 'antre';
    if (/mengirim|still sending/.test(s)) return 'mengirim';
    if (/menyiapkan|menghubungi sesi|membaca balasan teman/.test(s)) return 'menyiapkan';
    if (/menunggu balasan|sedang menjawab|sedang menanggapi|sedang bekerja|sedang membuat/.test(s)) {
      return 'memikir';
    }
    if (/sedang|menunggu|mencari/.test(s)) return 'bekerja';
    return '';
  }

  function kunciKonteks(konteks, memberId) {
    return String(konteks || 'umum') + ':' + String(memberId);
  }

  function buatPengelola() {
    const entri = new Map();
    let urutanBerikut = 1;

    function salin(x) {
      return {
        konteks: x.konteks,
        groupId: x.groupId,
        memberId: x.memberId,
        nama: x.nama,
        keadaan: x.keadaan,
        teks: x.teks,
        mulaiAt: x.mulaiAt,
        diubahAt: x.diubahAt,
        urutan: x.urutan
      };
    }

    function tetapkan(input) {
      const data = input || {};
      const memberId = Number(data.memberId);
      if (!Number.isFinite(memberId)) return null;
      const konteks = String(data.konteks || 'umum');
      const kunci = kunciKonteks(konteks, memberId);
      const keadaan = LABEL[data.keadaan] ? data.keadaan : 'bekerja';
      const sekarang = Number(data.sekarang) || Date.now();
      const lama = entri.get(kunci);
      const berikut = {
        konteks,
        groupId: data.groupId == null ? null : Number(data.groupId),
        memberId,
        nama: String(data.nama || (lama && lama.nama) || 'Agent'),
        keadaan,
        teks: String(data.teks || teksKeadaan(data.nama || (lama && lama.nama), keadaan)),
        mulaiAt: lama && lama.keadaan !== 'gagal' ? lama.mulaiAt : sekarang,
        diubahAt: sekarang,
        urutan: lama && lama.keadaan !== 'gagal' ? lama.urutan : urutanBerikut++
      };
      entri.set(kunci, berikut);
      return salin(berikut);
    }

    function hapus(konteks, memberId) {
      return entri.delete(kunciKonteks(konteks, memberId));
    }

    function gagal(input) {
      const data = Object.assign({}, input || {}, { keadaan: 'gagal' });
      if (!data.teks) {
        data.teks = String(data.nama || 'Agent') +
          ' gagal menjawab sampai batas waktu. Rinciannya ada di catatan chat.';
      }
      return tetapkan(data);
    }

    function daftar(saring) {
      let hasil = Array.from(entri.values());
      if (saring && saring.konteks) {
        hasil = hasil.filter((x) => x.konteks === saring.konteks);
      }
      if (saring && saring.groupId != null) {
        hasil = hasil.filter((x) => x.groupId === Number(saring.groupId));
      }
      if (saring && saring.memberId != null) {
        hasil = hasil.filter((x) => x.memberId === Number(saring.memberId));
      }
      return hasil.sort((a, b) => a.urutan - b.urutan).map(salin);
    }

    /* Keadaan utama satu agent untuk sidebar dan Beranda:
     * pekerjaan aktif paling awal menang atas catatan gagal,
     * supaya agent yang masih bekerja tidak tertutup gagal
     * dari konteks lain. */
    function utama(memberId) {
      const daftarAgent = daftar({ memberId });
      return daftarAgent.find((x) => x.keadaan !== 'gagal') || daftarAgent[0] || null;
    }

    function hapusAgent(memberId, kecualiGagal) {
      let terhapus = 0;
      Array.from(entri.entries()).forEach(([kunci, x]) => {
        if (x.memberId !== Number(memberId)) return;
        if (kecualiGagal && x.keadaan === 'gagal') return;
        entri.delete(kunci);
        terhapus += 1;
      });
      return terhapus;
    }

    return { tetapkan, hapus, gagal, daftar, utama, hapusAgent };
  }

  return { LABEL, teksKeadaan, keadaanDariStatus, buatPengelola };
});
