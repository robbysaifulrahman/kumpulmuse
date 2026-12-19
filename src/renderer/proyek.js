'use strict';
/*
 * Proyek, hambatan, persetujuan, laporan, dan chat pribadi
 * KumpulMuse (1.0.38). Modul murni supaya bisa diuji headless.
 * Semua data tersimpan lokal di berkas data aplikasi.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.Proyek = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  const OpsiPesanModul = root && root.OpsiPesan
    ? root.OpsiPesan
    : (typeof require === 'function' ? require('./opsi-pesan') : null);
  const STATUS = [
    { id: 'berjalan', label: 'Berjalan' },
    { id: 'terhambat', label: 'Terhambat' },
    { id: 'menunggu', label: 'Menunggu persetujuan' },
    { id: 'selesai', label: 'Selesai' }
  ];
  const STATUS_IDS = STATUS.map((s) => s.id);

  function labelStatus(id) {
    const s = STATUS.find((x) => x.id === id);
    return s ? s.label : 'Berjalan';
  }
  function teks(v, maks) {
    return String(v == null ? '' : v).trim().slice(0, maks || 500);
  }
  function idBerikut(items) {
    return (items || []).reduce((mx, x) => Math.max(mx, Number(x && x.id) || 0), 0) + 1;
  }

  function normalisasiProyek(p, members) {
    const status = STATUS_IDS.includes(p && p.status) ? p.status : 'berjalan';
    const memberId = Number(p && p.memberId) || null;
    const ada = !members || members.some((m) => m.id === memberId);
    return {
      id: Number(p && p.id) || 0,
      nama: teks(p && p.nama, 120) || 'Proyek tanpa nama',
      memberId: ada ? memberId : null,
      status,
      kemajuan: teks(p && p.kemajuan, 300),
      hambatan: teks(p && p.hambatan, 500),
      keputusan: teks(p && p.keputusan, 200),
      keputusanAt: Number(p && p.keputusanAt) || null,
      dibuatAt: Number(p && p.dibuatAt) || Date.now(),
      diubahAt: Number(p && p.diubahAt) || Date.now()
    };
  }

  function validasiProyek(input) {
    const nama = teks(input && input.nama, 120);
    if (!nama) return { ok: false, pesan: 'Nama proyek perlu diisi.' };
    const status = STATUS_IDS.includes(input && input.status) ? input.status : 'berjalan';
    const hambatan = teks(input && input.hambatan, 500);
    if (status === 'terhambat' && !hambatan) {
      return { ok: false, pesan: 'Catatan hambatan perlu diisi supaya jelas apa yang menahan proyek ini.' };
    }
    return { ok: true, status, hambatan };
  }

  function proyekAktif(projects) {
    return (projects || []).filter((p) => p.status !== 'selesai');
  }
  function proyekTerhambat(projects) {
    return (projects || []).filter((p) => p.status === 'terhambat');
  }
  function proyekMenunggu(projects) {
    return (projects || []).filter((p) => p.status === 'menunggu');
  }
  function ringkasan(projects, reports) {
    return {
      aktif: proyekAktif(projects).length,
      hambatan: proyekTerhambat(projects).length,
      menunggu: proyekMenunggu(projects).length,
      laporan: (reports || []).length
    };
  }

  /* Keputusan Bos atas proyek yang menunggu persetujuan.
   * Setujui: proyek jalan lagi. Minta revisi: proyek kembali
   * berjalan dengan catatan revisi sebagai kemajuan terakhir.
   * Keputusan dan waktunya tercatat di proyek. */
  function putuskan(p, keputusan, catatan, sekarang) {
    const revisi = keputusan === 'revisi';
    return Object.assign({}, p, {
      status: 'berjalan',
      keputusan: revisi ? 'Minta revisi' : 'Disetujui',
      keputusanAt: sekarang || Date.now(),
      kemajuan: teks(catatan, 300) || (revisi ? 'Bos meminta revisi.' : 'Disetujui Bos, proyek jalan lagi.'),
      diubahAt: sekarang || Date.now()
    });
  }

  function normalisasiLaporan(r) {
    return {
      id: Number(r && r.id) || 0,
      memberId: Number(r && r.memberId) || null,
      nama: teks(r && r.nama, 80),
      peran: teks(r && r.peran, 80),
      isi: teks(r && r.isi, 2000),
      sumber: teks(r && r.sumber, 40) || 'manual',
      ts: Number(r && r.ts) || Date.now()
    };
  }
  function laporanTerbaru(reports, batas) {
    return (reports || []).slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, batas || 10);
  }

  /* Lampiran pesan (1.0.53): gambar lokal data URL, video
   * tautan Google Drive. Data URL video besar tidak disimpan
   * di riwayat, hanya tautan dan metadata. */
  function normalisasiLampiran(att) {
    if (!att || typeof att !== 'object') return null;
    const dataUrl = typeof att.dataUrl === 'string' && att.dataUrl.length <= 8 * 1024 * 1024
      ? att.dataUrl : '';
    const url = typeof att.url === 'string' ? att.url.slice(0, 2000) : '';
    const poster = typeof att.poster === 'string' && att.poster.length <= 2 * 1024 * 1024
      ? att.poster : '';
    if (!dataUrl && !url && att.perluDrive !== true) return null;
    return {
      name: teks(att.name, 160) || 'lampiran',
      mime: teks(att.mime, 80),
      size: Number(att.size) || 0,
      dataUrl,
      url,
      jenis: teks(att.jenis, 20),
      sumber: teks(att.sumber, 20),
      driveId: teks(att.driveId, 120),
      perluDrive: att.perluDrive === true,
      poster,
      lebar: Math.max(0, Math.min(20000, Math.round(Number(att.lebar) || 0))),
      tinggi: Math.max(0, Math.min(20000, Math.round(Number(att.tinggi) || 0))),
      cuplikan: teks(att.cuplikan, 4000),
      isiTeks: teks(att.isiTeks, 120000)
    };
  }

  /* Chat pribadi per agent: { memberId: [pesan] }, pesan
   * { id, dari: 'bos'|'agent'|'sistem', isi, ts, attachment }. */
  function normalisasiChatPribadi(chat) {
    const hasil = {};
    if (!chat || typeof chat !== 'object') return hasil;
    Object.keys(chat).forEach((k) => {
      if (!Array.isArray(chat[k])) return;
      hasil[k] = chat[k].map((m) => {
        const pesan = {
          id: Number(m && m.id) || 0,
          dari: ['bos', 'agent', 'sistem'].includes(m && m.dari) ? m.dari : 'sistem',
          isi: teks(m && m.isi, 8000),
          ts: Number(m && m.ts) || Date.now()
        };
        /* Pilihan opsi balasan agent (1.0.82): bidang opsi dan
         * pilihan terpilih dipertahankan, pesan lama berblok
         * Pilihan diurai sekali saat dimuat. */
        if (pesan.dari === 'agent' && OpsiPesanModul) {
          const tampil = OpsiPesanModul.untukPesan(
            { isi: pesan.isi, opsi: m && m.opsi, opsiTerpilih: m && m.opsiTerpilih });
          if (tampil.opsi.length) {
            pesan.isi = teks(tampil.teks, 8000);
            pesan.opsi = tampil.opsi;
            if (tampil.terpilih >= 0) pesan.opsiTerpilih = tampil.terpilih;
          }
        }
        const att = normalisasiLampiran(m && m.attachment);
        if (att) pesan.attachment = att;
        const atts = (Array.isArray(m && m.attachments) ? m.attachments : [])
          .map(normalisasiLampiran).filter(Boolean);
        if (atts.length) pesan.attachments = atts;
        return pesan;
      }).filter((m) => m.isi || m.attachment);
    });
    return hasil;
  }
  function tambahPesanPribadi(chat, memberId, dari, isi, sekarang, lampiran) {
    const kunci = String(memberId);
    if (!Array.isArray(chat[kunci])) chat[kunci] = [];
    const pesan = { id: idBerikut(chat[kunci]), dari, isi: teks(isi, 8000), ts: sekarang || Date.now() };
    if (dari === 'agent' && OpsiPesanModul) {
      const urai = OpsiPesanModul.urai(pesan.isi);
      if (urai.opsi.length) {
        pesan.isi = teks(urai.teks, 8000);
        pesan.opsi = urai.opsi;
      }
    }
    const daftar = (Array.isArray(lampiran) ? lampiran : [lampiran])
      .map(normalisasiLampiran).filter(Boolean);
    if (daftar.length) {
      pesan.attachment = daftar[0];
      if (daftar.length > 1) pesan.attachments = daftar.slice(1);
    }
    chat[kunci].push(pesan);
    return pesan;
  }

  /* Data contoh awal supaya Beranda langsung terbaca gunanya.
   * Semua bisa diubah atau dihapus pengguna. */
  function contohAwal(members, sekarang) {
    const t = sekarang || Date.now();
    const id = (i) => (members && members[i] ? members[i].id : null);
    const nama = (i) => (members && members[i] ? members[i].name : '');
    const peran = (i) => (members && members[i] ? members[i].role : '');
    return {
      projects: [
        { id: 1, nama: 'Redesign KumpulMuse', memberId: id(0), status: 'berjalan', kemajuan: 'Tema Terang, Gelap, dan Sistem sudah jalan di uji lokal.', hambatan: '', keputusan: '', keputusanAt: null, dibuatAt: t, diubahAt: t },
        { id: 2, nama: 'Tes Provider API', memberId: id(1), status: 'terhambat', kemajuan: 'Menunggu provider sungguhan untuk tes koneksi.', hambatan: 'Belum ada API key provider untuk tes lapangan.', keputusan: '', keputusanAt: null, dibuatAt: t, diubahAt: t },
        { id: 3, nama: 'Rilis KumpulMuse 1.0.38', memberId: id(2), status: 'menunggu', kemajuan: 'Hasil uji lokal siap ditampilkan.', hambatan: '', keputusan: '', keputusanAt: null, dibuatAt: t, diubahAt: t }
      ],
      reports: [
        { id: 1, memberId: id(0), nama: nama(0), peran: peran(0), isi: 'Uji lokal 1.0.38 lulus. Tampilan baru siap dilihat Bos.', sumber: 'manual', ts: t },
        { id: 2, memberId: id(1), nama: nama(1), peran: peran(1), isi: 'Tes provider masih menunggu API key untuk bukti lapangan.', sumber: 'manual', ts: t - 3600000 }
      ]
    };
  }

  return {
    STATUS, labelStatus, normalisasiProyek, validasiProyek,
    proyekAktif, proyekTerhambat, proyekMenunggu, ringkasan,
    putuskan, normalisasiLaporan, laporanTerbaru,
    normalisasiChatPribadi, tambahPesanPribadi, normalisasiLampiran, contohAwal, idBerikut
  };
});
