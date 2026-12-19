'use strict';
/*
 * Sesi terjadwal dan analitik KumpulMuse (1.0.38). Modul murni
 * supaya bisa diuji headless, pola sama dengan proyek.js.
 * Sesi tersimpan lokal di state.sessions dan ikut snapshot
 * sinkron versi 2 ke HP Android. Analitik dihitung dari data
 * yang ada di state, tanpa angka contoh.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.Sesi = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const STATUS = [
    { id: 'terjadwal', label: 'Terjadwal' },
    { id: 'berjalan', label: 'Berjalan' },
    { id: 'selesai', label: 'Selesai' }
  ];
  const STATUS_IDS = STATUS.map((s) => s.id);

  /* Status proyek sama dengan proyek.js, ditulis di sini supaya
   * analitik tetap murni dan tidak bergantung urutan muat skrip. */
  const STATUS_PROYEK = [
    { id: 'berjalan', label: 'Berjalan' },
    { id: 'terhambat', label: 'Terhambat' },
    { id: 'menunggu', label: 'Menunggu persetujuan' },
    { id: 'selesai', label: 'Selesai' }
  ];

  function labelStatus(id) {
    const s = STATUS.find((x) => x.id === id);
    return s ? s.label : 'Terjadwal';
  }
  function teks(v, maks) {
    return String(v == null ? '' : v).trim().slice(0, maks || 500);
  }

  /* Tanggal sah bentuk YYYY-MM-DD dan tanggal kalender sungguhan,
   * jadi 2026-02-30 tertolak. */
  function tanggalSah(tanggal) {
    const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(tanggal || ''));
    if (!cocok) return false;
    const tahun = Number(cocok[1]);
    const bulan = Number(cocok[2]);
    const hari = Number(cocok[3]);
    if (bulan < 1 || bulan > 12 || hari < 1 || hari > 31) return false;
    const d = new Date(Date.UTC(tahun, bulan - 1, hari));
    return d.getUTCFullYear() === tahun && d.getUTCMonth() === bulan - 1 && d.getUTCDate() === hari;
  }
  /* Jam boleh kosong. Bila terisi, bentuknya HH:MM 24 jam. */
  function jamSah(jam) {
    if (jam == null || jam === '') return true;
    const cocok = /^(\d{2}):(\d{2})$/.exec(String(jam));
    if (!cocok) return false;
    return Number(cocok[1]) <= 23 && Number(cocok[2]) <= 59;
  }

  function normalisasiSesi(s, members) {
    const status = STATUS_IDS.includes(s && s.status) ? s.status : 'terjadwal';
    const memberId = Number(s && s.memberId) || null;
    const ada = !members || members.some((m) => m.id === memberId);
    const tanggal = teks(s && s.tanggal, 10);
    const jam = teks(s && s.jam, 5);
    return {
      id: Number(s && s.id) || 0,
      judul: teks(s && s.judul, 160) || 'Sesi tanpa judul',
      tanggal: tanggalSah(tanggal) ? tanggal : '',
      jam: jamSah(jam) ? jam : '',
      jamSelesai: jamSah(teks(s && s.jamSelesai, 5)) ? teks(s && s.jamSelesai, 5) : '',
      ulangi: ['tidak', 'harian', 'mingguan', 'bulanan'].includes(s && s.ulangi) ? s.ulangi : 'tidak',
      tampilSebagai: ['sibuk', 'bebas', 'tentatif'].includes(s && s.tampilSebagai) ? s.tampilSebagai : 'sibuk',
      pesertaIds: Array.isArray(s && s.pesertaIds)
        ? s.pesertaIds.map(Number).filter((id) => id && (!members || members.some((m) => m.id === id)))
        : (ada && memberId ? [memberId] : []),
      memberId: ada ? memberId : null,
      status,
      catatan: teks(s && s.catatan, 500),
      persetujuan: ['menunggu', 'disetujui', 'ditolak'].includes(s && s.persetujuan)
        ? s.persetujuan : 'disetujui',
      sumber: teks(s && s.sumber, 40) || 'manual',
      tugasId: Number(s && s.tugasId) || null,
      pengingatAt: Number(s && s.pengingatAt) || null,
      dibuatAt: Number(s && s.dibuatAt) || Date.now(),
      diubahAt: Number(s && s.diubahAt) || Date.now()
    };
  }

  function validasiSesi(input) {
    const judul = teks(input && input.judul, 160);
    if (!judul) return { ok: false, pesan: 'Judul sesi perlu diisi.' };
    const tanggal = teks(input && input.tanggal, 10);
    if (!tanggal) return { ok: false, pesan: 'Tanggal sesi perlu diisi.' };
    if (!tanggalSah(tanggal)) return { ok: false, pesan: 'Tanggal sesi tidak sah. Pakai tanggal kalender yang ada.' };
    const jam = teks(input && input.jam, 5);
    if (!jamSah(jam)) return { ok: false, pesan: 'Jam sesi perlu bentuk HH:MM, contoh 19.30 ditulis 19:30.' };
    const jamSelesai = teks(input && input.jamSelesai, 5);
    if (!jamSah(jamSelesai)) return { ok: false, pesan: 'Jam selesai perlu bentuk HH:MM.' };
    if (jam && jamSelesai && jamSelesai <= jam) {
      return { ok: false, pesan: 'Jam selesai perlu sesudah jam mulai.' };
    }
    const status = STATUS_IDS.includes(input && input.status) ? input.status : 'terjadwal';
    return { ok: true, judul, tanggal, jam, status };
  }

  /* Urut tanggal lalu jam. Sesi tanpa jam ditaruh sesudah sesi
   * berjam pada tanggal yang sama. */
  function bandingSesi(a, b) {
    const tanggalA = a.tanggal || '9999-12-31';
    const tanggalB = b.tanggal || '9999-12-31';
    if (tanggalA !== tanggalB) return tanggalA < tanggalB ? -1 : 1;
    const jamA = a.jam || '99:99';
    const jamB = b.jam || '99:99';
    if (jamA !== jamB) return jamA < jamB ? -1 : 1;
    return (a.id || 0) - (b.id || 0);
  }
  function urutSesi(sessions) {
    return (sessions || []).slice().sort(bandingSesi);
  }
  /* Sesi yang belum selesai, paling dekat lebih dulu. */
  function sesiTerdekat(sessions, batas) {
    const daftar = urutSesi((sessions || []).filter((s) => s.status !== 'selesai'));
    return batas ? daftar.slice(0, batas) : daftar;
  }
  function grupPerTanggal(sessions) {
    const grup = [];
    urutSesi(sessions).forEach((s) => {
      const terakhir = grup[grup.length - 1];
      if (terakhir && terakhir.tanggal === s.tanggal) terakhir.sesi.push(s);
      else grup.push({ tanggal: s.tanggal, sesi: [s] });
    });
    return grup;
  }

  function hitungPerStatus(items, daftarStatus) {
    return daftarStatus.map((s) => ({
      id: s.id,
      label: s.label,
      jumlah: (items || []).filter((x) => x.status === s.id).length
    }));
  }

  /* Agent aktif: akun Muse selalu dihitung, anggota API hanya
   * bila providernya ada dan tidak dinonaktifkan. */
  function agentAktif(members, providers) {
    return (members || []).filter((m) => {
      if (!m || m.kind !== 'api') return !!m;
      const p = (providers || []).find((x) => x.id === m.providerId);
      return !!p && p.enabled !== false;
    }).length;
  }

  /*
   * Analitik dari state apa adanya. Proyek per status, sesi per
   * status, laporan per agent, keputusan persetujuan yang sudah
   * diambil Bos, dan baris ringkas per agent. Agent yang sudah
   * keluar dari daftar anggota tidak dibuatkan baris, laporan
   * lamanya tetap terhitung di total laporan.
   */
  function analitikDari(state) {
    const s = state || {};
    const members = Array.isArray(s.members) ? s.members : [];
    const projects = Array.isArray(s.projects) ? s.projects : [];
    const reports = Array.isArray(s.reports) ? s.reports : [];
    const sessions = Array.isArray(s.sessions) ? s.sessions : [];
    const providers = Array.isArray(s.providers) ? s.providers : [];
    const tasks = Array.isArray(s.tasks) ? s.tasks : [];

    const perAgent = members.map((m) => ({
      memberId: m.id,
      nama: teks(m.name, 80),
      peran: teks(m.role, 80),
      proyekAktif: projects.filter((p) => p.memberId === m.id && p.status !== 'selesai').length,
      laporan: reports.filter((r) => r.memberId === m.id).length,
      sesi: sessions.filter((x) => x.memberId === m.id).length,
      tugasAktif: tasks.filter((t) => t.memberId === m.id && t.kolom !== 'selesai').length,
      tugasSelesai: tasks.filter((t) => t.memberId === m.id && t.kolom === 'selesai').length
    }));
    const laporanPerAgent = perAgent
      .map((a) => ({ memberId: a.memberId, nama: a.nama, peran: a.peran, jumlah: a.laporan }))
      .sort((a, b) => (b.jumlah - a.jumlah) || a.nama.localeCompare(b.nama));

    return {
      tugasPerKolom: [
        { id: 'belum', label: 'Belum mulai' },
        { id: 'dikerjakan', label: 'Sedang dikerjakan' },
        { id: 'menunggu', label: 'Menunggu persetujuan' },
        { id: 'terhambat', label: 'Terhambat' },
        { id: 'selesai', label: 'Selesai' }
      ].map((k) => ({
        id: k.id, label: k.label,
        jumlah: tasks.filter((t) => t.kolom === k.id).length
      })),
      proyekPerStatus: hitungPerStatus(projects, STATUS_PROYEK),
      sesiPerStatus: hitungPerStatus(sessions, STATUS),
      laporanPerAgent,
      persetujuan: {
        disetujui: projects.filter((p) => p.keputusan === 'Disetujui').length,
        mintaRevisi: projects.filter((p) => p.keputusan === 'Minta revisi').length,
        menunggu: projects.filter((p) => p.status === 'menunggu').length
      },
      perAgent,
      ringkasan: {
        totalProyek: projects.length,
        proyekAktif: projects.filter((p) => p.status !== 'selesai').length,
        hambatan: projects.filter((p) => p.status === 'terhambat').length,
        menunggu: projects.filter((p) => p.status === 'menunggu').length,
        laporan: reports.length,
        totalTugas: tasks.length,
        tugasDikerjakan: tasks.filter((t) => t.kolom === 'dikerjakan').length,
        tugasMenunggu: tasks.filter((t) => t.kolom === 'menunggu').length,
        tugasTerhambat: tasks.filter((t) => t.kolom === 'terhambat').length,
        tugasSelesai: tasks.filter((t) => t.kolom === 'selesai').length,
        usulanSesiMenunggu: sessions.filter((x) => x.persetujuan === 'menunggu').length,
        totalSesi: sessions.length,
        sesiBelumSelesai: sessions.filter((x) => x.status !== 'selesai').length,
        agentAktif: agentAktif(members, providers),
        totalAgent: members.length
      }
    };
  }

  return {
    STATUS, STATUS_PROYEK, labelStatus,
    tanggalSah, jamSah, normalisasiSesi, validasiSesi,
    urutSesi, sesiTerdekat, grupPerTanggal,
    agentAktif, analitikDari
  };
});
