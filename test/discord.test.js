'use strict';
/* Uji tampilan Discord (1.0.71): pin, belum dibaca, draf,
 * tersimpan, mention, pencarian global, sambungan UI. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Discord = require('../src/renderer/discord');

const state = {
  owner: { name: 'Bos' },
  members: [
    { id: 1, name: 'Mate', role: 'Koordinator' },
    { id: 2, name: 'Pepper', role: 'Riset dan strategi' }
  ],
  groups: [{ id: 1, name: 'Grup Tim', topic: 'Koordinasi', memberIds: [1, 2] }],
  messages: [
    { id: 1, groupId: 1, senderType: 'member', memberId: 2, body: 'Bahan riset siap', ts: 10,
      attachment: { name: 'riset-bahan.md' } },
    { id: 2, groupId: 1, senderType: 'owner', body: 'Lanjut ke naskah', ts: 11 }
  ],
  privateChats: { 2: [{ id: 1, dari: 'agent', isi: 'Cover riset selesai', ts: 12 }] },
  tasks: [{ id: 7, judul: 'Riset topik konten', memberId: 2, kolom: 'dikerjakan' }]
};

const d = Discord.pastikan(state);
assert.deepStrictEqual(d.pins, []);
assert.strictEqual(Discord.togglePin(d, 'grup:1'), true);
assert.strictEqual(Discord.togglePin(d, 'grup:1'), false);
Discord.togglePin(d, 'agent:2');
Discord.tandaiBelumDibaca(d, 'grup:1', 2);
Discord.tandaiBelumDibaca(d, 'agent:2');
assert.strictEqual(Discord.totalBelumDibaca(d), 3);
Discord.tandaiDibaca(d, 'grup:1');
assert.strictEqual(Discord.totalBelumDibaca(d), 1);
Discord.simpanDraf(d, 'grup:1', 'Tulis untuk grup');
assert.strictEqual(d.drafts['grup:1'], 'Tulis untuk grup');
Discord.simpanDraf(d, 'grup:1', '   ');
assert.strictEqual(d.drafts['grup:1'], undefined, 'draf kosong terhapus');
assert.strictEqual(Discord.toggleSimpanPesan(d, {
  kunci: 'grup:1', pesanId: 1, dari: 'Pepper', isi: 'Bahan riset siap', ts: 10
}), true);
assert.strictEqual(Discord.pesanTersimpan(d, 'grup:1', 1), true);
assert.strictEqual(Discord.toggleSimpanPesan(d, {
  kunci: 'grup:1', pesanId: 1, dari: 'Pepper', isi: 'Bahan riset siap', ts: 10
}), false);
assert.strictEqual(Discord.catatMention(d, {
  kunci: 'grup:1', pesanId: 3, dari: 'Pepper', isi: '@Bos bahan siap', ts: 13
}), true);
assert.strictEqual(Discord.catatMention(d, {
  kunci: 'grup:1', pesanId: 3, dari: 'Pepper', isi: '@Bos bahan siap', ts: 13
}), false, 'mention sama tidak dobel');
assert.strictEqual(Discord.mentionBelumDibaca(d), 1);
Discord.tandaiDibaca(d, 'grup:1');
assert.strictEqual(Discord.mentionBelumDibaca(d), 0);

const rusak = Discord.normalisasi({
  pins: ['grup:1', 'aneh', 'grup:1'], unread: { 'agent:2': 5000, x: 3 },
  drafts: { 'grup:1': 'halo', y: 'z' }, saved: 'bukan', panelAnggota: false
});
assert.deepStrictEqual(rusak.pins, ['grup:1']);
assert.strictEqual(rusak.unread['agent:2'], 999);
assert.strictEqual(rusak.drafts['grup:1'], 'halo');
assert.deepStrictEqual(rusak.saved, []);
assert.strictEqual(rusak.panelAnggota, false);

const hasil = Discord.cari(state, 'riset');
const label = hasil.map((g) => g.label);
assert.ok(label.includes('Agent'), 'agent Pepper ketemu dari peran');
assert.ok(label.includes('Pesan'), 'pesan riset ketemu');
assert.ok(label.includes('Tugas kanban'), 'tugas riset ketemu');
assert.ok(label.includes('Berkas'), 'berkas riset ketemu');
const grupHasil = Discord.cari(state, 'grup tim');
assert.strictEqual(grupHasil[0].items[0].aksi.jenis, 'grup');
assert.deepStrictEqual(Discord.cari(state, ''), []);
assert.deepStrictEqual(Discord.cari(state, 'tidakada'), []);

/* Sambungan UI desktop. */
const akar = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(akar, 'src/renderer/index.html'), 'utf8');
const app = fs.readFileSync(path.join(akar, 'src/renderer/app.js'), 'utf8');
const css = fs.readFileSync(path.join(akar, 'src/renderer/styles.css'), 'utf8');
['id="rail"', 'id="discord-daftar"', 'id="cari-overlay"', 'id="panel-anggota"',
 'data-tab-grup="kanban"', 'data-tab-pribadi="laporan"', 'discord.js'].forEach((teks) => {
  assert.ok(html.includes(teks), 'index.html memuat ' + teks);
});
['renderDiscordDaftar', 'renderPanelAnggota', 'bukaPencarianGlobal',
 'catatPesanMasukDiscord', 'DiscordKumpul.cari'].forEach((teks) => {
  assert.ok(app.includes(teks), 'app.js memuat ' + teks);
});
['#rail', '#panel-anggota', '#cari-overlay', '.msg-card.owner'].forEach((teks) => {
  assert.ok(css.includes(teks), 'styles.css memuat ' + teks);
});


/* Bilah atas, kalender Sesi, modal Sesi baru (acuan Rusty Teams). */
for (const potongan of ['id="bilah-atas"', 'id="bilah-cari"', 'id="btn-titik-tiga"',
  'data-menu="pengaturan"', 'data-menu="daftar-chat"', 'data-menu="notifikasi"',
  'id="zoom-persen"', 'data-menu="akun-bos"', 'data-sesi-tab="kalender"',
  'data-sesi-tab="daftar"', 'id="sesi-kalender"']) {
  assert.ok(html.includes(potongan), 'index memuat ' + potongan);
}
for (const potongan of ['function ikatBilahAtas', 'function renderKalenderSesi',
  'kal-garis-sekarang', 'Hari ini', 'Sesi baru', 'function formSesiHtml',
  'Peserta', 'Ulangi', 'Tampil sebagai', 'Rincian', "'Kirim'"]) {
  assert.ok(app.includes(potongan), 'app memuat ' + potongan);
}
assert.ok(css.includes('#bilah-atas') && css.includes('.kal-blok') &&
  css.includes('.form-sesi input:focus'), 'css bilah atas kalender modal sesi');
console.log('discord.test.js lulus');
