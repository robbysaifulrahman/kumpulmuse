'use strict';
/*
 * Kanban board dan sesi otomatis agent KumpulMuse (1.0.78).
 * Modul murni supaya bisa diuji headless, pola sama dengan
 * proyek.js dan sesi.js. Tugas tersimpan di state.tasks,
 * usulan sesi tersimpan di state.sessions dengan penanda
 * persetujuan menunggu.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.Kanban = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const KOLOM = [
    { id: 'belum', label: 'Belum mulai' },
    { id: 'dikerjakan', label: 'Sedang dikerjakan' },
    { id: 'menunggu', label: 'Menunggu persetujuan' },
    { id: 'terhambat', label: 'Terhambat' },
    { id: 'selesai', label: 'Selesai' }
  ];
  const KOLOM_IDS = KOLOM.map((k) => k.id);

  function labelKolom(id) {
    const k = KOLOM.find((x) => x.id === id);
    return k ? k.label : 'Belum mulai';
  }
  function teks(v, maks) {
    return String(v == null ? '' : v).trim().slice(0, maks || 500);
  }
  function idBerikut(items) {
    return (items || []).reduce((mx, x) => Math.max(mx, Number(x && x.id) || 0), 0) + 1;
  }
  function tanggalSah(tanggal) {
    const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(tanggal || ''));
    if (!cocok) return false;
    const d = new Date(Date.UTC(Number(cocok[1]), Number(cocok[2]) - 1, Number(cocok[3])));
    return d.getUTCFullYear() === Number(cocok[1]) &&
      d.getUTCMonth() === Number(cocok[2]) - 1 &&
      d.getUTCDate() === Number(cocok[3]);
  }
  function persen(v, bawaan) {
    const n = Number(String(v == null ? '' : v).replace(',', '.').replace('%', ''));
    if (!Number.isFinite(n)) return bawaan || 0;
    return Math.max(0, Math.min(100, Math.round(n)));
  }

  function normalisasiTugas(t, members, categories, projects) {
    const kolom = KOLOM_IDS.includes(t && t.kolom) ? t.kolom : 'belum';
    const memberId = Number(t && t.memberId) || null;
    const kategoriId = Number(t && t.kategoriId) || null;
    const projectId = Number(t && t.projectId) || null;
    const tenggat = teks(t && t.tenggat, 10);
    return {
      id: Number(t && t.id) || 0,
      judul: teks(t && t.judul, 160) || 'Tugas tanpa judul',
      memberId: !members || members.some((m) => m.id === memberId) ? memberId : null,
      tenggat: tanggalSah(tenggat) ? tenggat : '',
      kemajuan: kolom === 'selesai' ? 100 : persen(t && t.kemajuan, 0),
      kemajuanTeks: teks(t && t.kemajuanTeks, 500),
      kategoriId: !categories || categories.some((k) => k.id === kategoriId) ? kategoriId : null,
      projectId: !projects || projects.some((p) => p.id === projectId) ? projectId : null,
      kolom,
      hambatan: teks(t && t.hambatan, 500),
      keputusan: teks(t && t.keputusan, 200),
      keputusanAt: Number(t && t.keputusanAt) || null,
      sumber: teks(t && t.sumber, 40) || 'manual',
      pluginApprovalId: Number(t && t.pluginApprovalId) || null,
      deskripsi: teks(t && t.deskripsi, 2000),
      folderRelatif: teks(t && t.folderRelatif, 200),
      berkasHasil: (Array.isArray(t && t.berkasHasil) ? t.berkasHasil : [])
        .filter((b) => b && typeof b === 'object')
        .slice(0, 50)
        .map((b) => ({
          nama: teks(b.nama || b.name, 200),
          relatif: teks(b.relatif, 300),
          ukuran: Math.max(0, Number(b.ukuran || b.size) || 0),
          mime: teks(b.mime, 100),
          diubahAt: Number(b.diubahAt) || null
        }))
        .filter((b) => b.nama),
      logEksekusi: (Array.isArray(t && t.logEksekusi) ? t.logEksekusi : [])
        .filter((x) => x && typeof x === 'object')
        .slice(-50)
        .map((x) => ({ ts: Number(x.ts) || Date.now(), teks: teks(x.teks, 500) }))
        .filter((x) => x.teks),
      hambatanJenis: teks(t && t.hambatanJenis, 40),
      pemeriksaId: !members || members.some((m) => m.id === (Number(t && t.pemeriksaId) || null))
        ? (Number(t && t.pemeriksaId) || null) : null,
      groupId: Number(t && t.groupId) || null,
      pemeriksaan: teks(t && t.pemeriksaan, 40),
      eksekusiAt: Number(t && t.eksekusiAt) || null,
      berkasAwal: (Array.isArray(t && t.berkasAwal) ? t.berkasAwal : [])
        .filter((b) => b && typeof b === 'object')
        .slice(0, 100)
        .map((b) => ({
          nama: teks(b.nama || b.name, 200),
          relatif: teks(b.relatif, 300),
          relRelatif: teks(b.relRelatif, 300),
          ukuran: Math.max(0, Number(b.ukuran || b.size) || 0),
          diubahAt: Number(b.diubahAt) || null
        })),
      rencanaId: Number(t && t.rencanaId) || null,
      rencanaJudul: teks(t && t.rencanaJudul, 160),
      rencanaUrutan: Math.max(0, Number(t && t.rencanaUrutan) || 0),
      bahanDariTugasId: Number(t && t.bahanDariTugasId) || null,
      bahanRantai: teks(t && t.bahanRantai, 1000),
      rantaiDiteruskanKe: Number(t && t.rantaiDiteruskanKe) || null,
      antreanUrutan: Math.max(0, Number(t && t.antreanUrutan) || 0),
      diarsipkan: !!(t && t.diarsipkan),
      perluDibersihkan: !!(t && t.perluDibersihkan),
      dibatalkan: !!(t && t.dibatalkan),
      dibuatAt: Number(t && t.dibuatAt) || Date.now(),
      diubahAt: Number(t && t.diubahAt) || Date.now(),
      selesaiAt: Number(t && t.selesaiAt) || null
    };
  }

  function validasiTugas(input) {
    const judul = teks(input && input.judul, 160);
    if (!judul) return { ok: false, pesan: 'Judul tugas perlu diisi.' };
    const kolom = KOLOM_IDS.includes(input && input.kolom) ? input.kolom : 'belum';
    const hambatan = teks(input && input.hambatan, 500);
    if (kolom === 'terhambat' && !hambatan) {
      return { ok: false, pesan: 'Catatan hambatan perlu diisi supaya jelas apa yang menahan tugas ini.' };
    }
    const tenggat = teks(input && input.tenggat, 10);
    if (tenggat && !tanggalSah(tenggat)) {
      return { ok: false, pesan: 'Tenggat tidak sah. Pakai tanggal kalender yang ada.' };
    }
    return { ok: true, judul, kolom, hambatan, tenggat };
  }

  /* Pindah kolom dari seret kartu, tombol Android, atau laporan
   * agent. Terhambat wajib catatan. Selesai mengunci kemajuan
   * 100 dan mencatat waktu selesai. */
  function pindahKolom(tugas, kolom, catatan, sekarang) {
    if (!tugas || !KOLOM_IDS.includes(kolom)) {
      return { ok: false, pesan: 'Kolom tujuan tidak dikenal.' };
    }
    const hambatan = teks(catatan, 500) || tugas.hambatan || '';
    if (kolom === 'terhambat' && !hambatan) {
      return { ok: false, pesan: 'Catatan hambatan perlu diisi supaya jelas apa yang menahan tugas ini.' };
    }
    const t = sekarang || Date.now();
    const hasil = Object.assign({}, tugas, {
      kolom,
      hambatan: kolom === 'terhambat' ? hambatan : (teks(catatan, 500) || tugas.hambatan || ''),
      diubahAt: t
    });
    if (kolom === 'selesai') {
      hasil.kemajuan = 100;
      hasil.selesaiAt = t;
    } else {
      hasil.selesaiAt = null;
      if (kolom === 'belum' && hasil.kemajuan >= 100) hasil.kemajuan = 0;
    }
    return { ok: true, tugas: hasil };
  }

  /* Keputusan Bos atau Mate atas tugas menunggu persetujuan.
   * Setujui: tugas selesai. Minta revisi: tugas kembali
   * dikerjakan dengan catatan revisi. */
  function putuskanTugas(tugas, keputusan, catatan, sekarang) {
    const revisi = keputusan === 'revisi';
    const t = sekarang || Date.now();
    return Object.assign({}, tugas, {
      kolom: revisi ? 'dikerjakan' : 'selesai',
      kemajuan: revisi ? Math.min(persen(tugas.kemajuan, 0), 90) : 100,
      kemajuanTeks: teks(catatan, 500) ||
        (revisi ? 'Diminta revisi, tugas dikerjakan lagi.' : 'Disetujui, tugas selesai.'),
      keputusan: revisi ? 'Minta revisi' : 'Disetujui',
      keputusanAt: t,
      selesaiAt: revisi ? null : t,
      diubahAt: t
    });
  }

  function tugasPerKolom(tasks) {
    return KOLOM.map((k) => ({
      id: k.id,
      label: k.label,
      tugas: (tasks || []).filter((t) => t.kolom === k.id)
        .slice()
        .sort((a, b) => {
          const ta = a.tenggat || '9999-12-31';
          const tb = b.tenggat || '9999-12-31';
          if (ta !== tb) return ta < tb ? -1 : 1;
          return (a.id || 0) - (b.id || 0);
        })
    }));
  }
  function ringkasanTugas(tasks) {
    const daftar = tasks || [];
    return {
      total: daftar.length,
      belum: daftar.filter((t) => t.kolom === 'belum').length,
      dikerjakan: daftar.filter((t) => t.kolom === 'dikerjakan').length,
      menunggu: daftar.filter((t) => t.kolom === 'menunggu').length,
      terhambat: daftar.filter((t) => t.kolom === 'terhambat').length,
      selesai: daftar.filter((t) => t.kolom === 'selesai').length
    };
  }

  /* ---------- Laporan agent ----------
   * Format yang dibaca dari chat grup dan chat pribadi:
   * Tugas: ... Hasil: ... Hambatan: ... Langkah berikutnya: ...
   * Label boleh tebal markdown, boleh sebaris dipisah titik. */
  const LABEL_LAPORAN = [
    ['tugas', /tugas/i],
    ['hasil', /hasil/i],
    ['hambatan', /hambatan/i],
    ['langkah', /langkah berikutnya|langkah selanjutnya|next step/i],
    ['kemajuan', /kemajuan|progres|progress/i],
    ['usulanSesi', /usulan sesi|sesi usulan/i]
  ];
  function bersihkanNilai(v) {
    return teks(String(v || '').replace(/\*\*/g, '').replace(/^[-•\s]+/, ''), 800)
      .replace(/[.\s]+$/, '');
  }
  function parseLaporan(isi) {
    const teksPenuh = String(isi || '');
    const pola = /(?:^|[\n.;])\s*(?:[-•]\s*)?\*{0,2}(Tugas|Hasil|Hambatan|Langkah berikutnya|Langkah selanjutnya|Next step|Kemajuan|Progres|Progress|Usulan sesi)\*{0,2}\s*:\s*/gi;
    const temuan = [];
    let m;
    while ((m = pola.exec(teksPenuh)) !== null) {
      temuan.push({ label: m[1], mulai: pola.lastIndex, awal: m.index });
    }
    if (!temuan.length) return null;
    const hasil = {};
    temuan.forEach((t, i) => {
      const akhir = i + 1 < temuan.length ? temuan[i + 1].awal : teksPenuh.length;
      const nilai = bersihkanNilai(teksPenuh.slice(t.mulai, akhir));
      const kunci = LABEL_LAPORAN.find(([, re]) => re.test(t.label));
      if (kunci && nilai && !hasil[kunci[0]]) hasil[kunci[0]] = nilai;
    });
    if (!hasil.tugas && !hasil.hasil && !hasil.hambatan) return null;
    return hasil;
  }
  function hambatanNyata(hambatan) {
    const h = String(hambatan || '').trim().toLowerCase();
    return !!h && !/^(tidak ada|tak ada|nihil|-|—|none|aman)\b/.test(h);
  }
  function kolomDariLaporan(laporan) {
    if (hambatanNyata(laporan.hambatan)) return 'terhambat';
    const gabungan = ((laporan.hasil || '') + ' ' + (laporan.langkah || '')).toLowerCase();
    if (/menunggu persetujuan|minta persetujuan|perlu disetujui|siap diperiksa|siap direview/.test(gabungan)) {
      return 'menunggu';
    }
    if (/\b(selesai|tuntas|rampung|beres)\b/.test(String(laporan.hasil || '').toLowerCase())) {
      return 'menunggu';
    }
    return 'dikerjakan';
  }
  function persenDariLaporan(laporan, kolom) {
    const sumber = (laporan.kemajuan || '') + ' ' + (laporan.hasil || '');
    const cocok = /(\d{1,3})\s*%/.exec(sumber);
    if (cocok) return persen(cocok[1], 0);
    if (kolom === 'menunggu') return 90;
    if (kolom === 'dikerjakan') return 50;
    return null;
  }
  function kunciJudul(judul) {
    return String(judul || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function judulMirip(a, b) {
    const ka = kunciJudul(a);
    const kb = kunciJudul(b);
    if (!ka || !kb) return false;
    if (ka === kb || ka.includes(kb) || kb.includes(ka)) return true;
    const kataA = new Set(ka.split(' ').filter((w) => w.length > 3));
    const kataB = kb.split(' ').filter((w) => w.length > 3);
    if (!kataA.size || !kataB.length) return false;
    const sama = kataB.filter((w) => kataA.has(w)).length;
    return sama / Math.max(kataA.size, kataB.length) >= 0.6;
  }

  /* Terapkan laporan agent ke daftar tugas. Kartu penanggung
   * jawab yang judulnya mirip diperbarui, belum ada dibuatkan
   * kartu baru. Mengembalikan tugas hasil dan penanda baru. */
  /* Laporan hanya memperbarui kartu yang sudah lahir dari
   * perintah Bos atau rencana yang disetujui. Laporan tanpa
   * kartu yang cocok tidak membuat kartu apa pun (1.0.78). */
  function terapkanLaporan(tasks, memberId, laporan, sekarang) {
    if (!laporan) return null;
    const t = sekarang || Date.now();
    const judul = laporan.tugas || '';
    let tugas = (tasks || []).find((x) =>
      x.memberId === memberId && x.kolom !== 'selesai' && !x.dibatalkan &&
      !x.perluDibersihkan && judul && judulMirip(x.judul, judul));
    if (!tugas) return null;
    const baru = false;
    const kolom = kolomDariLaporan(laporan);
    const pindah = pindahKolom(tugas, kolom,
      kolom === 'terhambat' ? laporan.hambatan : '', t);
    if (pindah.ok) Object.assign(tugas, pindah.tugas);
    const persenBaru = persenDariLaporan(laporan, kolom);
    if (persenBaru != null) tugas.kemajuan = persenBaru;
    tugas.kemajuanTeks = teks(
      [laporan.hasil, laporan.langkah ? 'Langkah berikutnya: ' + laporan.langkah : '']
        .filter(Boolean).join('. '), 500) || tugas.kemajuanTeks;
    if (kolom === 'terhambat') tugas.hambatan = teks(laporan.hambatan, 500);
    tugas.diubahAt = t;
    return { tugas, baru, kolom };
  }

  /* ---------- Rencana tugas koordinator ----------
   * Koordinator mengusulkan rencana, Bos menyetujui sebagai
   * satu paket, baru kartu anak terbentuk dan berjalan.
   * Bentuk yang dibaca hanya daftar eksplisit sesudah baris
   * "Rencana tugas:" atau "Pembagian tugas:" dari koordinator:
   * Rencana tugas: Konten produk TikTok
   * - Pepper: riset bahan
   * - Ciora: tulis naskah
   * Potongan kalimat diskusi tidak pernah jadi rencana. */
  function parsePembagian(isi, members, pengirim) {
    const teksPenuh = String(isi || '');
    const koordinator = pengirim &&
      (/koordinator|coordinator/i.test(pengirim.role || '') ||
       /^mate$/i.test(pengirim.name || ''));
    if (!koordinator) return [];
    const kepala = /(?:^|\n)\s*\*{0,2}(?:rencana tugas|pembagian tugas)\*{0,2}[ \t]*:[ \t]*([^\n]*)/i
      .exec(teksPenuh);
    if (!kepala) return [];
    const sesudah = teksPenuh.slice(kepala.index + kepala[0].length);
    const hasil = [];
    const sudah = new Set();
    sesudah.split('\n').forEach((baris) => {
      const cocok = /^\s*[-•*]\s*\*{0,2}([^:*\n]{2,40})\*{0,2}\s*:\s*(.+)$/.exec(baris);
      if (!cocok) return;
      const member = (members || []).find((m) =>
        String(m.name || '').toLowerCase() === cocok[1].trim().toLowerCase());
      const judul = bersihkanNilai(cocok[2]);
      if (!member || judul.length < 3 || sudah.has(member.id)) return;
      sudah.add(member.id);
      hasil.push({ memberId: member.id, judul: teks(judul, 160) });
    });
    if (!hasil.length) return [];
    hasil.judulRencana = teks(bersihkanNilai(kepala[1]), 160) || 'Rencana tugas tim';
    return hasil;
  }
  function normalisasiRencana(r, members) {
    if (!r || typeof r !== 'object') return null;
    const status = ['menunggu', 'disetujui', 'ditolak'].includes(r.status) ? r.status : 'menunggu';
    return {
      id: Number(r.id) || 0,
      judul: teks(r.judul, 160) || 'Rencana tugas tim',
      status,
      groupId: Number(r.groupId) || null,
      projectId: Number(r.projectId) || null,
      koordinatorId: Number(r.koordinatorId) || null,
      items: (Array.isArray(r.items) ? r.items : [])
        .filter((x) => x && typeof x === 'object')
        .map((x) => ({
          memberId: Number(x.memberId) || null,
          judul: teks(x.judul, 160)
        }))
        .filter((x) => x.judul && (!members || members.some((m) => m.id === x.memberId))),
      dibuatAt: Number(r.dibuatAt) || Date.now(),
      diputuskanAt: Number(r.diputuskanAt) || null
    };
  }
  function buatRencana(rencanaDaftar, pembagian, pilihan) {
    const o = pilihan || {};
    if (!pembagian || !pembagian.length) return null;
    const sidik = pembagian.map((p) => p.memberId + ':' + kunciJudul(p.judul)).join('|');
    const ada = (rencanaDaftar || []).find((r) => r.status === 'menunggu' &&
      r.items.map((p) => p.memberId + ':' + kunciJudul(p.judul)).join('|') === sidik);
    if (ada) return ada;
    const rencana = normalisasiRencana({
      id: idBerikut(rencanaDaftar),
      judul: o.judul || pembagian.judulRencana || 'Rencana tugas tim',
      status: 'menunggu',
      groupId: o.groupId || null,
      projectId: o.projectId || null,
      koordinatorId: o.koordinatorId || null,
      items: pembagian,
      dibuatAt: o.sekarang || Date.now()
    });
    rencanaDaftar.push(rencana);
    return rencana;
  }
  /* Bos menyetujui rencana: kartu anak terbentuk sekali.
   * Bos menolak: tidak ada kartu yang terbentuk. */
  function putuskanRencana(tasks, rencana, keputusan, sekarang) {
    if (!rencana || rencana.status !== 'menunggu') return [];
    const t = sekarang || Date.now();
    rencana.status = keputusan === 'tolak' ? 'ditolak' : 'disetujui';
    rencana.diputuskanAt = t;
    if (rencana.status === 'ditolak') return [];
    const dibuat = [];
    rencana.items.forEach((item, indeks) => {
      const tugas = normalisasiTugas({
        id: idBerikut(tasks), judul: item.judul, memberId: item.memberId,
        kolom: 'belum', sumber: 'rencana disetujui',
        rencanaId: rencana.id, rencanaJudul: rencana.judul, rencanaUrutan: indeks + 1,
        projectId: rencana.projectId, groupId: rencana.groupId,
        deskripsi: 'Bagian dari rencana "' + rencana.judul + '" yang disetujui Bos.',
        dibuatAt: t, diubahAt: t
      });
      tasks.push(tugas);
      dibuat.push(tugas);
    });
    return dibuat;
  }
  /* Rantai rencana (1.0.84): tugas selesai atau laporan
   * sementara agent pertama meneruskan tugas berikutnya ke
   * agent sasaran sesuai urutan rencana. Berkas hasil agent
   * pertama menjadi bahan agent berikutnya. */
  function tugasBerikutRantai(tasks, tugasSelesai) {
    if (!tugasSelesai || !tugasSelesai.rencanaId) return null;
    const urutan = Number(tugasSelesai.rencanaUrutan) || 0;
    const calon = (tasks || []).filter((t) => t &&
      t.rencanaId === tugasSelesai.rencanaId &&
      t.id !== tugasSelesai.id && !t.dibatalkan && !t.diarsipkan &&
      !t.perluDibersihkan && t.kolom !== 'selesai' &&
      (urutan ? (Number(t.rencanaUrutan) || 0) > urutan : true))
      .sort((a, b) => ((Number(a.rencanaUrutan) || 0) - (Number(b.rencanaUrutan) || 0)) ||
        (a.id - b.id));
    return calon[0] || null;
  }
  function bahanRantaiDari(tugasSelesai, namaAgent, laporan) {
    const berkas = (tugasSelesai.berkasHasil || [])
      .map((b) => b.relatif || ((tugasSelesai.folderRelatif || '') + '/' + b.nama))
      .filter(Boolean);
    const baris = [
      'Bahan dari tugas sebelumnya: "' + tugasSelesai.judul + '"' +
        (namaAgent ? ' oleh ' + namaAgent : '') + '.'
    ];
    if (berkas.length) {
      baris.push('Berkas hasil bahan: ' + berkas.join(', ') +
        '. Baca lewat tool baca_berkas dari plugin "Berkas lokal" dengan path persis itu.');
    } else if (tugasSelesai.folderRelatif) {
      baris.push('Folder hasil bahan: ' + tugasSelesai.folderRelatif +
        '. Periksa isinya lewat tool daftar_folder.');
    }
    const hasil = laporan && (laporan.hasil || laporan.isi);
    if (hasil) baris.push('Laporan agent sebelumnya: ' + teks(hasil, 500));
    return baris.join('\n');
  }

  /* Jalur lama dipertahankan sebagai pembuat rencana, bukan
   * kartu langsung, supaya pemanggil lama tidak menghidupkan
   * kartu acak lagi. */
  function terapkanPembagian(tasks, pembagian, sekarang) {
    return [];
  }

  /* ---------- Kerapian papan (1.0.78) ---------- */
  const SUMBER_SAH = ['manual', 'tugas bos grup', 'rencana disetujui', 'contoh'];
  function kartuTool(t) {
    return !!t && (/^tool\s/i.test(t.judul || '') ||
      /^persetujuan tool\s/i.test(t.judul || '') || t.sumber === 'plugin');
  }
  function kartuFragmen(t) {
    return !!t && !kartuTool(t) && !SUMBER_SAH.includes(t.sumber || 'manual');
  }
  /* Migrasi data lama: kartu tool dihapus dari papan, kartu
   * fragmen tanpa perintah Bos ditandai perlu dibersihkan
   * dan tidak dijalankan otomatis. */
  function migrasiKartuLama(tasks) {
    let toolDihapus = 0;
    let ditandai = 0;
    const bersih = (tasks || []).filter((t) => {
      if (kartuTool(t)) { toolDihapus += 1; return false; }
      return true;
    });
    bersih.forEach((t) => {
      if (kartuFragmen(t) && !t.perluDibersihkan) {
        t.perluDibersihkan = true;
        ditandai += 1;
      }
    });
    return { tasks: bersih, toolDihapus, ditandai };
  }
  function bersihkanKartuAcak(tasks) {
    const sebelum = (tasks || []).length;
    const bersih = (tasks || []).filter((t) => !t.perluDibersihkan && !kartuTool(t));
    return { tasks: bersih, dihapus: sebelum - bersih.length };
  }
  /* Bersihkan kanban (1.0.82): tiga pilihan dari kepala
   * papan. Selesai saja menghapus kartu selesai, semua
   * menghapus seluruh kartu, arsip semua menyembunyikan
   * seluruh kartu ke arsip. Tugas berjalan yang ikut
   * dibersihkan dikembalikan sebagai daftar dihentikan
   * supaya aplikasi menghentikannya dan memberi tahu
   * agent. Riwayat laporan di luar papan tidak disentuh. */
  function hitungBersihkanKanban(tasks) {
    const daftar = tasks || [];
    return {
      selesai: daftar.filter((t) => t.kolom === 'selesai').length,
      semua: daftar.length,
      arsipSemua: daftar.filter((t) => !t.diarsipkan).length,
      berjalan: daftar.filter((t) => t.kolom === 'dikerjakan' && !t.dibatalkan).length
    };
  }
  function bersihkanKanban(tasks, pilihan, sekarang) {
    const daftar = tasks || [];
    const waktu = sekarang || Date.now();
    if (pilihan === 'selesai') {
      const sisa = daftar.filter((t) => t.kolom !== 'selesai');
      return { tasks: sisa, dihapus: daftar.length - sisa.length, diarsipkan: 0, dihentikan: [] };
    }
    if (pilihan === 'arsip-semua') {
      let diarsipkan = 0;
      const dihentikan = [];
      daftar.forEach((t) => {
        if (!t.diarsipkan) {
          t.diarsipkan = true;
          t.diubahAt = waktu;
          diarsipkan += 1;
          if (t.kolom === 'dikerjakan' && !t.dibatalkan) {
            t.dibatalkan = true;
            t.antreanUrutan = 0;
            t.kemajuanTeks = 'Dihentikan Bos lewat Bersihkan kanban.';
            dihentikan.push(t);
          }
        }
      });
      return { tasks: daftar, dihapus: 0, diarsipkan, dihentikan };
    }
    const dihentikan = daftar.filter((t) =>
      t.kolom === 'dikerjakan' && !t.dibatalkan);
    return { tasks: [], dihapus: daftar.length, diarsipkan: 0, dihentikan };
  }
  function arsipkanSelesai(tasks, sekarang) {
    let jumlah = 0;
    (tasks || []).forEach((t) => {
      if (t.kolom === 'selesai' && !t.diarsipkan) {
        t.diarsipkan = true;
        t.diubahAt = sekarang || Date.now();
        jumlah += 1;
      }
    });
    return jumlah;
  }
  function tugasTampil(tasks, saringan) {
    const f = saringan || {};
    return (tasks || []).filter((t) => {
      if (!f.tampilArsip && t.diarsipkan) return false;
      if (f.memberId && t.memberId !== Number(f.memberId)) return false;
      if (f.projectId && t.projectId !== Number(f.projectId)) return false;
      if (f.rencanaId && t.rencanaId !== Number(f.rencanaId)) return false;
      return true;
    });
  }
  function namaKelompok(t, projects) {
    if (t.rencanaJudul) return t.rencanaJudul;
    const p = (projects || []).find((x) => x.id === t.projectId);
    if (p) return p.nama;
    return 'Tugas Bos';
  }
  /* Kelompok per rencana atau proyek di dalam tiap kolom,
   * urutan kelompok mengikuti kartu tertua. */
  function kelompokPerKolom(tasks, projects) {
    return tugasPerKolom(tasks).map((kolom) => {
      const kelompok = [];
      kolom.tugas.forEach((t) => {
        const nama = namaKelompok(t, projects);
        let g = kelompok.find((x) => x.nama === nama);
        if (!g) { g = { nama, tugas: [] }; kelompok.push(g); }
        g.tugas.push(t);
      });
      return { id: kolom.id, label: kolom.label, tugas: kolom.tugas, kelompok };
    });
  }
  /* Satu agent satu tugas berjalan. Urutan antre terlihat
   * dari antreanUrutan, tugas berikutnya yang belum mulai
   * dengan urutan terkecil. */
  function antreanAgent(tasks, memberId) {
    return (tasks || [])
      .filter((t) => t.memberId === memberId && t.antreanUrutan > 0 &&
        t.kolom === 'belum' && !t.dibatalkan && !t.perluDibersihkan)
      .sort((a, b) => a.antreanUrutan - b.antreanUrutan);
  }
  function urutanAntreanBerikut(tasks, memberId) {
    return antreanAgent(tasks, memberId)
      .reduce((mx, t) => Math.max(mx, t.antreanUrutan), 0) + 1;
  }

  /* ---------- Usulan sesi dari agent ----------
   * Bentuk yang dibaca:
   * Usulan sesi: Review hasil, 2026-12-18 jam 19.30
   * Usulan sesi: Review hasil besok jam 19:30
   * Sesi: Review hasil. Tanggal: 18/12/2026. Jam: 19.30 */
  const NAMA_HARI = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
  const NAMA_BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni',
    'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
  function bentukTanggal(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
      '-' + String(d.getDate()).padStart(2, '0');
  }
  function parseTanggalTeks(isi, sekarang) {
    const s = String(isi || '').toLowerCase();
    const kini = new Date(sekarang || Date.now());
    let cocok = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (cocok) return cocok[1] + '-' + cocok[2] + '-' + cocok[3];
    cocok = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
    if (cocok) {
      return cocok[3] + '-' + cocok[2].padStart(2, '0') + '-' + cocok[1].padStart(2, '0');
    }
    cocok = /(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)(?:\s+(\d{4}))?/.exec(s);
    if (cocok) {
      const bulan = NAMA_BULAN.indexOf(cocok[2]) + 1;
      return (cocok[3] || kini.getFullYear()) + '-' + String(bulan).padStart(2, '0') +
        '-' + cocok[1].padStart(2, '0');
    }
    if (/\bbesok\b/.test(s)) {
      const d = new Date(kini); d.setDate(d.getDate() + 1);
      return bentukTanggal(d);
    }
    if (/\blusa\b/.test(s)) {
      const d = new Date(kini); d.setDate(d.getDate() + 2);
      return bentukTanggal(d);
    }
    if (/\bhari ini\b/.test(s)) return bentukTanggal(kini);
    for (let i = 0; i < NAMA_HARI.length; i++) {
      if (new RegExp('\\b' + NAMA_HARI[i] + '\\b').test(s)) {
        const d = new Date(kini);
        let selisih = (i - d.getDay() + 7) % 7;
        if (selisih === 0) selisih = 7;
        d.setDate(d.getDate() + selisih);
        return bentukTanggal(d);
      }
    }
    return '';
  }
  function parseJamTeks(isi) {
    const cocok = /(?:jam|pukul)?\s*([01]?\d|2[0-3])[:.]([0-5]\d)\b/.exec(String(isi || ''));
    if (!cocok) return '';
    return cocok[1].padStart(2, '0') + ':' + cocok[2];
  }
  function parseUsulanSesi(isi, sekarang) {
    const teksPenuh = String(isi || '');
    const laporan = parseLaporan(teksPenuh);
    let mentah = laporan && laporan.usulanSesi ? laporan.usulanSesi : '';
    if (!mentah) {
      const cocok = /usulan sesi\s*:\s*([^\n]+)/i.exec(teksPenuh);
      if (cocok) mentah = cocok[1];
    }
    if (!mentah) return null;
    const tanggal = parseTanggalTeks(mentah + ' ' + teksPenuh, sekarang);
    const jam = parseJamTeks(mentah) || parseJamTeks(teksPenuh);
    let judul = mentah
      .replace(/\d{4}-\d{2}-\d{2}/g, '')
      .replace(/\d{1,2}\/\d{1,2}\/\d{4}/g, '')
      .replace(/\b(besok|lusa|hari ini)\b/gi, '')
      .replace(new RegExp('\\b(' + NAMA_HARI.join('|') + ')\\b', 'gi'), '')
      .replace(/(?:jam|pukul)?\s*(?:[01]?\d|2[0-3])[:.][0-5]\d\b/g, '')
      .replace(/\s*,\s*$/, '')
      .trim();
    judul = bersihkanNilai(judul) || 'Sesi usulan agent';
    if (!tanggalSah(tanggal)) return null;
    return { judul: teks(judul, 160), tanggal, jam };
  }

  /* Sesi yang waktunya tiba dan pengingatnya belum terkirim.
   * Usulan yang belum disetujui tidak diingatkan. Sesi tanpa
   * jam diingatkan pagi hari tanggalnya. */
  function waktuSesi(sesi) {
    if (!sesi || !tanggalSah(sesi.tanggal)) return null;
    const jam = /^\d{2}:\d{2}$/.test(sesi.jam || '') ? sesi.jam : '08:00';
    const d = new Date(sesi.tanggal + 'T' + jam + ':00');
    return Number.isNaN(d.getTime()) ? null : d.getTime();
  }
  function sesiPerluPengingat(sessions, sekarang) {
    const t = sekarang || Date.now();
    return (sessions || []).filter((s) => {
      if (s.status === 'selesai') return false;
      if (s.persetujuan === 'menunggu' || s.persetujuan === 'ditolak') return false;
      if (s.pengingatAt) return false;
      const waktu = waktuSesi(s);
      return waktu != null && waktu <= t;
    });
  }
  function usulanMenunggu(sessions) {
    return (sessions || []).filter((s) => s.persetujuan === 'menunggu');
  }

  return {
    KOLOM, labelKolom, normalisasiTugas, validasiTugas, pindahKolom,
    putuskanTugas, tugasPerKolom, ringkasanTugas,
    parseLaporan, kolomDariLaporan, terapkanLaporan, judulMirip,
    parsePembagian, terapkanPembagian, normalisasiRencana, buatRencana,
    putuskanRencana, tugasBerikutRantai, bahanRantaiDari, kartuTool, kartuFragmen, migrasiKartuLama,
    bersihkanKartuAcak, arsipkanSelesai, hitungBersihkanKanban, bersihkanKanban,
    tugasTampil, kelompokPerKolom,
    antreanAgent, urutanAntreanBerikut,
    parseUsulanSesi, parseTanggalTeks, parseJamTeks,
    waktuSesi, sesiPerluPengingat, usulanMenunggu,
    tanggalSah, idBerikut
  };
});
