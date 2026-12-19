'use strict';
/*
 * Tampilan presisi ala Discord (1.0.69): logika murni pin
 * chat, belum dibaca, draf composer, pesan tersimpan,
 * mention, dan pencarian global Ctrl K. Keadaan tersimpan di
 * state.discord supaya selamat dari mulai ulang dan ikut
 * snapshot Android.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.DiscordKumpul = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function teks(v, maks) {
    return String(v == null ? '' : v).slice(0, maks || 4000);
  }
  function kunciChat(jenis, id) {
    return (jenis === 'grup' ? 'grup:' : 'agent:') + Number(id || 0);
  }
  function normalisasi(d) {
    const x = d && typeof d === 'object' ? d : {};
    const daftarKunci = (v) => Array.isArray(v)
      ? [...new Set(v.map((k) => teks(k, 80)).filter((k) => /^(grup|agent):\d+$/.test(k)))]
      : [];
    const unread = {};
    if (x.unread && typeof x.unread === 'object') {
      Object.keys(x.unread).forEach((k) => {
        const n = Math.max(0, Math.min(999, Math.round(Number(x.unread[k]) || 0)));
        if (/^(grup|agent):\d+$/.test(k) && n > 0) unread[k] = n;
      });
    }
    const drafts = {};
    if (x.drafts && typeof x.drafts === 'object') {
      Object.keys(x.drafts).forEach((k) => {
        const isi = teks(x.drafts[k], 8000);
        if (/^(grup|agent):\d+$/.test(k) && isi.trim()) drafts[k] = isi;
      });
    }
    const saved = Array.isArray(x.saved) ? x.saved
      .filter((s) => s && typeof s === 'object')
      .map((s) => ({
        kunci: teks(s.kunci, 80), pesanId: Number(s.pesanId) || 0,
        dari: teks(s.dari, 120), isi: teks(s.isi, 2000), ts: Number(s.ts) || 0
      }))
      .filter((s) => s.isi || s.pesanId)
      .slice(-200) : [];
    const mentions = Array.isArray(x.mentions) ? x.mentions
      .filter((s) => s && typeof s === 'object')
      .map((s) => ({
        kunci: teks(s.kunci, 80), pesanId: Number(s.pesanId) || 0,
        dari: teks(s.dari, 120), isi: teks(s.isi, 2000), ts: Number(s.ts) || 0,
        dibaca: s.dibaca === true
      }))
      .filter((s) => s.isi)
      .slice(-200) : [];
    return {
      pins: daftarKunci(x.pins),
      unread,
      drafts,
      saved,
      mentions,
      panelAnggota: x.panelAnggota !== false
    };
  }
  function pastikan(state) {
    state.discord = normalisasi(state.discord);
    return state.discord;
  }
  function togglePin(d, kunci) {
    const i = d.pins.indexOf(kunci);
    if (i >= 0) d.pins.splice(i, 1); else d.pins.unshift(kunci);
    return i < 0;
  }
  function tandaiBelumDibaca(d, kunci, jumlah) {
    d.unread[kunci] = Math.max(0, Math.min(999, (d.unread[kunci] || 0) + (jumlah || 1)));
    return d.unread[kunci];
  }
  function tandaiDibaca(d, kunci) {
    delete d.unread[kunci];
    d.mentions.forEach((m) => { if (m.kunci === kunci) m.dibaca = true; });
  }
  function totalBelumDibaca(d) {
    return Object.values(d.unread).reduce((a, b) => a + b, 0);
  }
  function simpanDraf(d, kunci, isi) {
    if (teks(isi).trim()) d.drafts[kunci] = teks(isi, 8000);
    else delete d.drafts[kunci];
    return d.drafts[kunci] || '';
  }
  function toggleSimpanPesan(d, entri) {
    const i = d.saved.findIndex((s) =>
      s.kunci === entri.kunci && s.pesanId && s.pesanId === entri.pesanId);
    if (i >= 0) { d.saved.splice(i, 1); return false; }
    d.saved.unshift({
      kunci: entri.kunci, pesanId: Number(entri.pesanId) || 0,
      dari: teks(entri.dari, 120), isi: teks(entri.isi, 2000),
      ts: Number(entri.ts) || Date.now()
    });
    d.saved = d.saved.slice(0, 200);
    return true;
  }
  function pesanTersimpan(d, kunci, pesanId) {
    return d.saved.some((s) => s.kunci === kunci && s.pesanId === pesanId);
  }
  function catatMention(d, entri) {
    if (d.mentions.some((m) => m.kunci === entri.kunci &&
        m.pesanId && m.pesanId === entri.pesanId)) return false;
    d.mentions.unshift({
      kunci: entri.kunci, pesanId: Number(entri.pesanId) || 0,
      dari: teks(entri.dari, 120), isi: teks(entri.isi, 2000),
      ts: Number(entri.ts) || Date.now(), dibaca: false
    });
    d.mentions = d.mentions.slice(0, 200);
    return true;
  }
  function mentionBelumDibaca(d) {
    return d.mentions.filter((m) => !m.dibaca).length;
  }
  function cocok(hay, jarum) {
    return String(hay || '').toLowerCase().includes(jarum);
  }
  /* Pencarian global: hasil terkelompok agent, grup, pesan,
   * tugas, berkas. Tiap hasil membawa aksi pembuka. */
  function cari(state, kata, batas) {
    const jarum = teks(kata, 200).trim().toLowerCase();
    const maks = batas || 6;
    const grupHasil = [
      { id: 'agent', label: 'Agent', items: [] },
      { id: 'grup', label: 'Grup', items: [] },
      { id: 'pesan', label: 'Pesan', items: [] },
      { id: 'tugas', label: 'Tugas kanban', items: [] },
      { id: 'berkas', label: 'Berkas', items: [] }
    ];
    const ambil = (id) => grupHasil.find((g) => g.id === id).items;
    if (!jarum) return [];
    (state.members || []).forEach((m) => {
      if (cocok(m.name, jarum) || cocok(m.role, jarum)) {
        ambil('agent').push({
          judul: m.name, sub: m.role || 'Agent',
          aksi: { jenis: 'agent', id: m.id }
        });
      }
    });
    (state.groups || []).forEach((g) => {
      if (cocok(g.name, jarum) || cocok(g.topic, jarum)) {
        ambil('grup').push({
          judul: g.name, sub: (g.memberIds || []).length + ' anggota',
          aksi: { jenis: 'grup', id: g.id }
        });
      }
    });
    const namaAgent = (id) => {
      const m = (state.members || []).find((x) => x.id === id);
      return m ? m.name : 'Agent';
    };
    (state.messages || []).slice().reverse().forEach((msg) => {
      if (ambil('pesan').length >= maks && ambil('berkas').length >= maks) return;
      const atts = [msg.attachment].concat(msg.attachments || []).filter(Boolean);
      atts.forEach((att) => {
        if (cocok(att.name, jarum) && ambil('berkas').length < maks) {
          ambil('berkas').push({
            judul: att.name, sub: 'di grup · ' + namaAgent(msg.memberId),
            aksi: { jenis: 'grup', id: msg.groupId }
          });
        }
      });
      if (cocok(msg.body, jarum) && ambil('pesan').length < maks) {
        ambil('pesan').push({
          judul: teks(msg.body, 120),
          sub: (msg.senderType === 'owner' ? 'Bos' : namaAgent(msg.memberId)) + ' · grup',
          aksi: { jenis: 'grup', id: msg.groupId }
        });
      }
    });
    Object.entries(state.privateChats || {}).forEach(([mid, daftar]) => {
      (daftar || []).slice().reverse().forEach((msg) => {
        const atts = [msg.attachment].concat(msg.attachments || []).filter(Boolean);
        atts.forEach((att) => {
          if (cocok(att.name, jarum) && ambil('berkas').length < maks) {
            ambil('berkas').push({
              judul: att.name, sub: 'chat pribadi ' + namaAgent(Number(mid)),
              aksi: { jenis: 'agent', id: Number(mid) }
            });
          }
        });
        if (cocok(msg.isi, jarum) && ambil('pesan').length < maks) {
          ambil('pesan').push({
            judul: teks(msg.isi, 120),
            sub: 'chat pribadi ' + namaAgent(Number(mid)),
            aksi: { jenis: 'agent', id: Number(mid) }
          });
        }
      });
    });
    (state.tasks || []).forEach((t) => {
      if (cocok(t.judul, jarum) || cocok(t.kemajuanTeks, jarum)) {
        ambil('tugas').push({
          judul: t.judul, sub: namaAgent(t.memberId) + ' · ' + (t.kolom || ''),
          aksi: { jenis: 'kanban', id: t.id }
        });
      }
    });
    grupHasil.forEach((g) => { g.items = g.items.slice(0, maks); });
    return grupHasil.filter((g) => g.items.length);
  }
  return {
    kunciChat, normalisasi, pastikan, togglePin,
    tandaiBelumDibaca, tandaiDibaca, totalBelumDibaca,
    simpanDraf, toggleSimpanPesan, pesanTersimpan,
    catatMention, mentionBelumDibaca, cari
  };
});
