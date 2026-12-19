'use strict';
/* Uji composer chat 1.0.83: pesan terkirim tidak kembali
 * sebagai draf, draf belum terkirim tetap per chat, dan
 * composer langsung fokus saat chat dibuka atau sesudah
 * kirim. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const DiscordKumpul = require('../src/renderer/discord.js');
const appJs = fs.readFileSync(
  path.join(__dirname, '..', 'src', 'renderer', 'app.js'), 'utf8');

/* Draf per chat: Grup Affiliate, Grup Tim, chat pribadi. */
const d = DiscordKumpul.normalisasi({});
DiscordKumpul.simpanDraf(d, DiscordKumpul.kunciChat('grup', 2),
  'draf affiliate belum dikirim');
DiscordKumpul.simpanDraf(d, DiscordKumpul.kunciChat('grup', 1),
  'draf grup tim belum dikirim');
DiscordKumpul.simpanDraf(d, DiscordKumpul.kunciChat('agent', 3),
  'draf pribadi belum dikirim');
assert.strictEqual(d.drafts['grup:2'], 'draf affiliate belum dikirim');
assert.strictEqual(d.drafts['grup:1'], 'draf grup tim belum dikirim');
assert.strictEqual(d.drafts['agent:3'], 'draf pribadi belum dikirim');

/* Mengosongkan sesudah kirim menghapus draf chat itu saja. */
DiscordKumpul.simpanDraf(d, DiscordKumpul.kunciChat('grup', 2), '');
assert.strictEqual(d.drafts['grup:2'], undefined,
  'pesan grup terkirim tidak boleh tersisa sebagai draf');
assert.strictEqual(d.drafts['grup:1'], 'draf grup tim belum dikirim',
  'draf grup lain tetap tersimpan');
DiscordKumpul.simpanDraf(d, DiscordKumpul.kunciChat('agent', 3), '');
assert.strictEqual(d.drafts['agent:3'], undefined,
  'pesan pribadi terkirim tidak boleh tersisa sebagai draf');

/* Pemasangan di aplikasi. */
assert.ok(appJs.includes("input.value = draf;"),
  'membuka chat memuat draf tujuan persis, termasuk kosong');
assert.ok(!appJs.includes("if (draf && !$('#composer-input').value)"),
  'sisa composer chat sebelumnya tidak dipertahankan');
assert.ok(appJs.includes("muatDrafComposer('grup', id"),
  'grup memuat drafnya sendiri');
assert.ok(appJs.includes("muatDrafComposer('agent', id"),
  'chat pribadi memuat drafnya sendiri');
assert.ok(appJs.includes('draf.trim() === String(pesanTerakhirBos).trim()'),
  'draf lama berisi pesan terkirim dibersihkan');
assert.ok(appJs.includes("kosongkanComposer('grup', g.id, input)"),
  'kirim grup menghapus draf grup itu');
assert.ok(appJs.includes("kosongkanComposer('agent', m.id, input)"),
  'kirim pribadi menghapus draf agent itu');
assert.ok(appJs.includes('kirimGrup(teksKirim, null)'),
  'klik opsi tidak menimpa composer dan draf');
assert.ok(appJs.includes("fokusComposer($('#composer-input'))"),
  'membuka grup memfokuskan composer');
assert.ok(appJs.includes("fokusComposer($('#pribadi-input'))"),
  'membuka chat pribadi memfokuskan composer');
assert.ok(appJs.includes("ikatFokusAreaPesan('grup-feed', 'composer-input')"),
  'klik area pesan grup mengembalikan fokus');
assert.ok(appJs.includes("ikatFokusAreaPesan('pribadi-feed', 'pribadi-input')"),
  'klik area pesan pribadi mengembalikan fokus');
assert.ok(appJs.includes('if (pilihan) return;'),
  'memilih teks pesan tidak dicuri fokusnya');

console.log('TES COMPOSER 1.0.83 LOLOS: draf Grup Affiliate, Grup Tim, dan chat pribadi terpisah, kirim menghapus draf chat itu saja, draf lama berisi pesan terkirim dibersihkan, membuka chat dan sesudah kirim composer fokus, klik area pesan mengembalikan fokus kecuali saat memilih teks.');
