'use strict';
/*
 * Tambah, ubah, dan hapus agent serta kategori filter KumpulMuse.
 * Modul murni tanpa DOM supaya aturan yang sama bisa diuji
 * headless dan dipakai renderer desktop. Android punya
 * padanannya di DataLokal.kt dengan aturan yang sama:
 * paling banyak 10 anggota, nama wajib 1 sampai 40 karakter,
 * peran paling banyak 60 karakter, avatar dari pustaka
 * wajah robot dan warna tema.
 *
 * Agent yang dihapus pindah ke archivedMembers. Riwayat
 * pesan, proyek, sesi, dan laporan lama tetap menyebut
 * namanya, sedangkan daftar agent aktif, grup, dan chat
 * pribadi tidak lagi memuatnya.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.AgentKumpul = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const MAKS_ANGGOTA = 10;
  const NAMA_MAKS = 40;
  const PERAN_MAKS = 60;
  const PERAN_BAWAAN = 'Anggota';
  const KATEGORI_NAMA_MAKS = 40;
  const KATEGORI_MAKS = 30;
  const KATEGORI_AWAL = [
    'Media',
    'Digital Marketing',
    'Visual dan Produksi',
    'QC',
    'Koordinator'
  ];

  function teks(v) { return String(v == null ? '' : v).trim(); }
  function warnaValid(hex) { return /^#[0-9a-fA-F]{6}$/.test(teks(hex)); }

  function kunciNamaKategori(nama) {
    return teks(nama).toLocaleLowerCase('id-ID');
  }

  function kategoriAwal() {
    return KATEGORI_AWAL.map((name, i) => ({ id: i + 1, name }));
  }

  function idBerikutKategori(data) {
    return (data.categories || []).reduce(
      (terbesar, k) => Math.max(terbesar, Number(k && k.id) || 0), 0) + 1;
  }

  function kategoriById(data, id) {
    return (data.categories || []).find((k) => k.id === Number(id)) || null;
  }

  function kategoriByNama(data, nama) {
    const kunci = kunciNamaKategori(nama);
    return (data.categories || []).find(
      (k) => kunciNamaKategori(k.name) === kunci) || null;
  }

  function validasiNamaKategori(data, nama, kecualiId) {
    const bersih = teks(nama);
    if (!bersih) return { ok: false, galat: 'Nama kategori wajib diisi.' };
    if (bersih.length > KATEGORI_NAMA_MAKS) {
      return {
        ok: false,
        galat: 'Nama kategori paling banyak ' + KATEGORI_NAMA_MAKS + ' karakter.'
      };
    }
    const sama = kategoriByNama(data, bersih);
    if (sama && sama.id !== Number(kecualiId)) {
      return { ok: false, galat: 'Kategori "' + sama.name + '" sudah ada.' };
    }
    return { ok: true, name: bersih };
  }

  function tambahKategori(data, nama) {
    if (!Array.isArray(data.categories)) data.categories = [];
    const v = validasiNamaKategori(data, nama);
    if (!v.ok) return v;
    if (data.categories.length >= KATEGORI_MAKS) {
      return {
        ok: false,
        galat: 'Kategori sudah penuh, ' + KATEGORI_MAKS + ' dari ' + KATEGORI_MAKS +
          '. Hapus kategori yang tidak dipakai dulu bila mau menambah.'
      };
    }
    const kategori = { id: idBerikutKategori(data), name: v.name };
    data.categories.push(kategori);
    return { ok: true, kategori };
  }

  function ubahKategori(data, id, nama) {
    const kategori = kategoriById(data, id);
    if (!kategori) return { ok: false, galat: 'Kategori tidak ditemukan. Daftar mungkin sudah berubah.' };
    const v = validasiNamaKategori(data, nama, kategori.id);
    if (!v.ok) return v;
    kategori.name = v.name;
    return { ok: true, kategori };
  }

  /* Menghapus kategori hanya melepas label dari agent. Agent,
   * grup, chat, dan riwayatnya tetap utuh. */
  function hapusKategori(data, id) {
    const kategoriId = Number(id);
    const kategori = kategoriById(data, kategoriId);
    if (!kategori) return { ok: false, galat: 'Kategori tidak ditemukan. Daftar mungkin sudah berubah.' };
    data.categories = data.categories.filter((k) => k.id !== kategoriId);
    [data.members, data.archivedMembers].forEach((daftarAgent) => {
      (daftarAgent || []).forEach((m) => {
        if (Array.isArray(m.categoryIds)) {
          m.categoryIds = m.categoryIds.filter((x) => Number(x) !== kategoriId);
        }
      });
    });
    return { ok: true, kategori };
  }

  function idsKategoriValid(data, ids) {
    const ada = new Set((data.categories || []).map((k) => k.id));
    const hasil = [];
    (Array.isArray(ids) ? ids : []).forEach((id) => {
      const nomor = Number(id);
      if (ada.has(nomor) && !hasil.includes(nomor)) hasil.push(nomor);
    });
    return hasil;
  }

  /* Nama kategori baru dari form dibuat saat form disimpan.
   * Nama yang sudah ada dipakai ulang, jadi pilihan centang dan
   * ketikan baru tidak membuat kategori dobel. */
  function siapkanKategoriPilihan(data, ids, namaBaru) {
    if (!Array.isArray(data.categories)) data.categories = [];
    const hasilIds = idsKategoriValid(data, ids);
    const namaDaftar = Array.isArray(namaBaru) ? namaBaru : [];
    const namaBaruBersih = [];
    for (const nama of namaDaftar) {
      if (!teks(nama)) continue;
      if (kategoriByNama(data, nama)) continue;
      if (namaBaruBersih.some((x) => kunciNamaKategori(x) === kunciNamaKategori(nama))) continue;
      const v = validasiNamaKategori(data, nama);
      if (!v.ok) return v;
      namaBaruBersih.push(v.name);
    }
    if (data.categories.length + namaBaruBersih.length > KATEGORI_MAKS) {
      return {
        ok: false,
        galat: 'Kategori sudah penuh, ' + KATEGORI_MAKS + ' dari ' + KATEGORI_MAKS +
          '. Hapus kategori yang tidak dipakai dulu bila mau menambah.'
      };
    }
    for (const nama of namaBaruBersih) {
      if (!teks(nama)) continue;
      let kategori = kategoriByNama(data, nama);
      if (!kategori) {
        const tambah = tambahKategori(data, nama);
        if (!tambah.ok) return tambah;
        kategori = tambah.kategori;
      }
      if (!hasilIds.includes(kategori.id)) hasilIds.push(kategori.id);
    }
    return { ok: true, categoryIds: hasilIds };
  }

  function kategoriAgent(data, member) {
    const ids = new Set(idsKategoriValid(data, member && member.categoryIds));
    return (data.categories || []).filter((k) => ids.has(k.id));
  }

  function agentDalamKategori(member, kategoriId) {
    if (kategoriId == null || kategoriId === '' || Number(kategoriId) === 0) return true;
    return Array.isArray(member && member.categoryIds) &&
      member.categoryIds.map(Number).includes(Number(kategoriId));
  }

  function saringAgentKategori(members, kategoriId) {
    return (members || []).filter((m) => agentDalamKategori(m, kategoriId));
  }

  function jumlahAgentPerKategori(data) {
    const jumlah = {};
    (data.categories || []).forEach((k) => {
      jumlah[k.id] = (data.members || [])
        .filter((m) => agentDalamKategori(m, k.id)).length;
    });
    return jumlah;
  }

  function kategoriDariPeran(member) {
    const peran = teks(member && member.role).toLocaleLowerCase('id-ID');
    const nama = teks(member && member.name).toLocaleLowerCase('id-ID');
    const hasil = [];
    const tambah = (id) => { if (!hasil.includes(id)) hasil.push(id); };
    if (/koordinator|coordinator|pemimpin|lead/.test(peran)) tambah(5);
    if (/qc|quality|tukang cek|pemeriksa|review/.test(peran)) tambah(4);
    if (/visual|produksi|desain|design|video|gambar/.test(peran)) tambah(3);
    if (/marketing|pemasaran|iklan|ads|promosi|seo|affiliate|afiliat/.test(peran)) tambah(2);
    if (/media|konten|naskah|ide|riset|data|angka|editor|penulis/.test(peran)) tambah(1);
    if (!hasil.length && nama === 'pepper') tambah(3);
    if (!hasil.length && nama === 'elsa') tambah(4);
    if (!hasil.length && nama === 'mate') tambah(5);
    return hasil;
  }

  /* Data lama belum punya bidang categories. Contoh awal dibuat
   * sekali dan agent lama diberi label dari perannya. Sesudah
   * itu daftar kosong dihormati, kategori yang dihapus Robby
   * tidak muncul lagi sendiri. */
  function normalisasiKategori(data) {
    if (!data || typeof data !== 'object') return data;
    const pertamaKali = !Array.isArray(data.categories);
    if (pertamaKali) {
      data.categories = kategoriAwal();
    } else {
      const idTerpakai = new Set();
      const namaTerpakai = new Set();
      data.categories = data.categories.filter((k) => {
        if (!k || typeof k !== 'object') return false;
        const id = Number(k.id);
        const name = teks(k.name).slice(0, KATEGORI_NAMA_MAKS);
        const kunci = kunciNamaKategori(name);
        if (!Number.isInteger(id) || id <= 0 || !name ||
            idTerpakai.has(id) || namaTerpakai.has(kunci)) return false;
        k.id = id;
        k.name = name;
        idTerpakai.add(id);
        namaTerpakai.add(kunci);
        return true;
      }).slice(0, KATEGORI_MAKS);
    }
    [data.members, data.archivedMembers].forEach((daftarAgent) => {
      (daftarAgent || []).forEach((m) => {
        if (!m || typeof m !== 'object') return;
        if (!Array.isArray(m.categoryIds)) {
          m.categoryIds = pertamaKali ? kategoriDariPeran(m) : [];
        }
        m.categoryIds = idsKategoriValid(data, m.categoryIds);
      });
    });
    return data;
  }

  function validasiAgent(masukan) {
    const nama = teks(masukan && masukan.name);
    const peran = teks(masukan && masukan.role);
    if (!nama) return { ok: false, galat: 'Nama agent wajib diisi.' };
    if (nama.length > NAMA_MAKS) {
      return { ok: false, galat: 'Nama agent paling banyak ' + NAMA_MAKS + ' karakter.' };
    }
    if (peran.length > PERAN_MAKS) {
      return { ok: false, galat: 'Peran agent paling banyak ' + PERAN_MAKS + ' karakter.' };
    }
    const avatarMasukan = (masukan && masukan.avatar) || {};
    const wajah = teks(avatarMasukan.wajah) || 'kotak-antena';
    const warna = warnaValid(avatarMasukan.warna) ? avatarMasukan.warna : '#0e7c86';
    return {
      ok: true,
      agent: {
        name: nama,
        role: peran || PERAN_BAWAAN,
        color: warna,
        avatar: { wajah, warna }
      }
    };
  }

  function daftar(data, kunci) {
    if (!Array.isArray(data[kunci])) data[kunci] = [];
    return data[kunci];
  }

  /* Id agent tidak pernah dipakai ulang. Agent terarsip ikut
   * dihitung supaya riwayat lama tidak tertukar dengan agent
   * baru dan partisi sesi login tidak diwarisi. */
  function idBerikutAgent(data) {
    let terbesar = 0;
    [data.members, data.archivedMembers].forEach((items) => {
      (items || []).forEach((m) => {
        const id = Number(m && m.id) || 0;
        if (id > terbesar) terbesar = id;
      });
    });
    return terbesar + 1;
  }

  function penuh(data) {
    return (data.members || []).length >= MAKS_ANGGOTA;
  }
  function pesanPenuh() {
    return 'Agent sudah penuh, ' + MAKS_ANGGOTA + ' dari ' + MAKS_ANGGOTA +
      '. Hapus agent yang tidak dipakai dulu bila mau menambah.';
  }

  function tambahAgent(data, masukan, opsi) {
    const v = validasiAgent(masukan);
    if (!v.ok) return v;
    if (penuh(data)) return { ok: false, galat: pesanPenuh() };
    const o = opsi || {};
    if (!Array.isArray(data.categories)) normalisasiKategori(data);
    const pilihanKategori = siapkanKategoriPilihan(
      data, masukan && masukan.categoryIds, masukan && masukan.kategoriBaru);
    if (!pilihanKategori.ok) return pilihanKategori;
    const member = Object.assign({
      id: idBerikutAgent(data),
      kind: 'muse',
      skillIds: ['humanizer'],
      categoryIds: pilihanKategori.categoryIds,
      photo: null,
      personaSent: false
    }, v.agent);
    if (o.slot != null) member.slot = o.slot;
    if (o.hubSlug) member.hubSlug = o.hubSlug;
    daftar(data, 'members').push(member);
    daftar(data, 'groups').forEach((g) => {
      if (!Array.isArray(g.memberIds)) g.memberIds = [];
      if (!g.memberIds.includes(member.id)) g.memberIds.push(member.id);
    });
    return { ok: true, member };
  }

  function ubahAgent(data, id, masukan) {
    const member = (data.members || []).find((m) => m.id === Number(id));
    if (!member) return { ok: false, galat: 'Agent tidak ditemukan. Daftar mungkin sudah berubah di desktop.' };
    const v = validasiAgent(masukan);
    if (!v.ok) return v;
    if (!Array.isArray(data.categories)) normalisasiKategori(data);
    const pilihanKategori = siapkanKategoriPilihan(
      data,
      masukan && Object.prototype.hasOwnProperty.call(masukan, 'categoryIds')
        ? masukan.categoryIds : member.categoryIds,
      masukan && masukan.kategoriBaru);
    if (!pilihanKategori.ok) return pilihanKategori;
    member.categoryIds = pilihanKategori.categoryIds;
    member.name = v.agent.name;
    member.role = v.agent.role;
    member.color = v.agent.color;
    member.avatar = v.agent.avatar;
    if (masukan && masukan.hapusFoto) member.photo = null;
    return { ok: true, member };
  }

  function capRiwayat(items, member) {
    (items || []).forEach((x) => {
      if (!x || Number(x.memberId) !== member.id) return;
      if (!x.namaAgent) x.namaAgent = member.name;
      if (!x.peranAgent) x.peranAgent = member.role;
      if (!x.nama) x.nama = member.name;
      if (!x.peran) x.peran = member.role;
    });
  }

  function hapusAgent(data, id, sekarang) {
    const memberId = Number(id);
    const member = (data.members || []).find((m) => m.id === memberId);
    if (!member) return { ok: false, galat: 'Agent tidak ditemukan. Daftar mungkin sudah berubah di desktop.' };
    const arsip = {
      id: member.id,
      name: member.name,
      role: member.role,
      color: member.color,
      avatar: member.avatar || null,
      categoryIds: Array.isArray(member.categoryIds) ? member.categoryIds.slice() : [],
      kind: member.kind || 'muse',
      dihapusAt: sekarang || Date.now()
    };
    const archived = daftar(data, 'archivedMembers')
      .filter((m) => m.id !== memberId);
    archived.push(arsip);
    data.archivedMembers = archived;
    data.members = data.members.filter((m) => m.id !== memberId);
    daftar(data, 'groups').forEach((g) => {
      g.memberIds = (g.memberIds || []).filter((x) => x !== memberId);
    });
    if (data.privateChats && typeof data.privateChats === 'object') {
      delete data.privateChats[String(memberId)];
    }
    if (data.calibrations && typeof data.calibrations === 'object') {
      delete data.calibrations[String(memberId)];
    }
    (data.skills || []).forEach((sk) => {
      if (Array.isArray(sk.memberIds)) {
        sk.memberIds = sk.memberIds.filter((x) => x !== memberId);
      }
    });
    capRiwayat(data.projects, member);
    capRiwayat(data.sessions, member);
    capRiwayat(data.reports, member);
    return { ok: true, member, arsip };
  }

  function anggotaRiwayat(data, id) {
    const memberId = Number(id);
    return (data.members || []).find((m) => m.id === memberId) ||
      (data.archivedMembers || []).find((m) => m.id === memberId) ||
      null;
  }

  return {
    MAKS_ANGGOTA, NAMA_MAKS, PERAN_MAKS, PERAN_BAWAAN,
    KATEGORI_NAMA_MAKS, KATEGORI_MAKS, KATEGORI_AWAL,
    validasiAgent, idBerikutAgent, penuh, pesanPenuh,
    tambahAgent, ubahAgent, hapusAgent, anggotaRiwayat,
    kategoriAwal, normalisasiKategori, tambahKategori, ubahKategori,
    hapusKategori, kategoriById, kategoriByNama, idsKategoriValid,
    siapkanKategoriPilihan, kategoriAgent, agentDalamKategori,
    saringAgentKategori, jumlahAgentPerKategori
  };
});
