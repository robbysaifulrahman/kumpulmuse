'use strict';
/*
 * Tambah, ubah, dan hapus agent KumpulMuse (1.0.47).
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

  function teks(v) { return String(v == null ? '' : v).trim(); }
  function warnaValid(hex) { return /^#[0-9a-fA-F]{6}$/.test(teks(hex)); }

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
    const member = Object.assign({
      id: idBerikutAgent(data),
      kind: 'muse',
      skillIds: [],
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
    validasiAgent, idBerikutAgent, penuh, pesanPenuh,
    tambahAgent, ubahAgent, hapusAgent, anggotaRiwayat
  };
});
