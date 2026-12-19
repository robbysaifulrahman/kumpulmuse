'use strict';
/*
 * Uji chat papan diskusi (1.0.45).
 *
 * Chat grup dan chat pribadi tampil sebagai kartu lebar
 * bergaris warna agent di kiri, avatar robot di luar kartu,
 * nama tampil dengan peran tepat di bawahnya, balasan kutip,
 * reaksi pil, lampiran di dalam kartu, mention berwarna, dan
 * tombol Setujui serta Minta revisi menyatu di kartu
 * permintaan persetujuan. Desktop dan Android memakai
 * tampilan yang sama.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
const mainKt = fs.readFileSync(
  path.join(__dirname, '../android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt'),
  'utf8'
);

/* Desktop: kartu lebar bergaris warna agent */
assert.ok(css.includes('border-left: 4px solid var(--warna-agent'),
  'kartu pesan desktop harus bergaris warna agent di kiri');
assert.ok(css.includes('.msg-card .msg-head .avatar') && css.includes('left: -54px'),
  'avatar robot desktop harus di luar kartu');
assert.ok(appJs.includes("setProperty('--warna-agent'"),
  'warna agent harus dipasang per kartu pesan');
assert.ok(appJs.includes('mention-sorot'),
  'mention di badan pesan desktop harus berwarna');
assert.ok(appJs.includes('kartuPersetujuanHtml') &&
  appJs.includes('data-chat-setujui') && appJs.includes('data-chat-revisi'),
  'kartu persetujuan desktop harus punya tombol Setujui dan Minta revisi');
assert.ok(appJs.includes('hubStripKutipanHtml') && appJs.includes('hubReaksiHtml'),
  'balasan kutip dan reaksi pil desktop tetap jalan');
assert.ok(appJs.includes('lampiranHtml(msg.attachment)'),
  'lampiran pratinjau desktop tetap di dalam kartu');

/* Android: kartu yang sama */
assert.ok(mainKt.includes('fun kartuPesanDiskusi'),
  'Android harus punya kartu pesan papan diskusi');
assert.ok(mainKt.includes('garis.setBackgroundColor(warnaDariHex(warnaHex))'),
  'kartu Android harus bergaris warna agent di kiri');
assert.ok(mainKt.includes('fun teksMention'),
  'mention Android harus berwarna');
assert.ok(mainKt.includes('fun tambahKartuPersetujuan') &&
  mainKt.includes('tombol("Setujui"') && mainKt.includes('tombol("Minta revisi")'),
  'kartu persetujuan Android harus punya tombol Setujui dan Minta revisi');
assert.ok(mainKt.includes('fun tambahKutipan') && mainKt.includes('fun tambahReaksi'),
  'kutipan dan reaksi pil Android harus tampil di kartu');
assert.ok(mainKt.includes('tambahLampiran(isiKolom'),
  'lampiran Android harus di dalam kartu pesan');
assert.ok(mainKt.includes('tambahKartuPersetujuan(null)') &&
  mainKt.includes('tambahKartuPersetujuan(memberId)'),
  'kartu persetujuan tampil di chat grup dan chat pribadi Android');

/* Jarak tampilan Android dan desktop (1.0.46) */
assert.ok(!mainKt.includes('tombolKembali') && mainKt.includes('OnBackPressedCallback'),
  'tombol Kembali Android dihapus, back sistem yang menangani');
assert.ok(mainKt.includes('grupDaftar.size > 1'),
  'pemilih grup Android hanya tampil bila grup lebih dari satu');
assert.ok(!mainKt.includes('tombol("Kembali")') && !mainKt.includes('tombol("Kembali ke Anggota")'),
  'tombol kembali teks kecil lama harus hilang');
assert.ok(mainKt.includes('fun barisComposer') && mainKt.includes('Tulis pesan untuk '),
  'composer Android membulat dengan placeholder nama tujuan');
assert.ok(mainKt.includes('ikonComposer("lampiran"') && mainKt.includes('teks("Lampirkan"') &&
  mainKt.includes('tombolIkonComposer("kirim"'),
  'composer Android tombol Lampirkan berikon dan berteks sejajar, Kirim berikon (1.0.64)');
assert.ok(mainKt.includes('lampiran.orientation = LinearLayout.HORIZONTAL') &&
  mainKt.includes('teksLampiran.setSingleLine(true)'),
  'ikon dan teks Lampirkan Android sejajar satu baris (1.0.64)');
assert.ok(css.includes('.composer-actions .btn {\n  min-height: 44px;') &&
  css.includes('white-space: nowrap;'),
  'tombol Lampirkan dan Kirim desktop satu baris sama tinggi (1.0.64)');
assert.ok(css.includes('#grup-feed, #pribadi-feed { gap: 16px;'),
  'jarak kartu pesan desktop harus 16px');

/* Pesan Bos di kanan (1.0.55) */
assert.ok(css.includes('.msg-card.owner') && css.includes('align-self: flex-end') &&
  css.includes('max-width: min(78%, 760px)') &&
  css.includes('border-right: 4px solid var(--warna-agent') &&
  css.includes('.msg-card.owner .msg-head .avatar { left: auto; right: -54px; }'),
  'kartu Bos desktop rata kanan, avatar kanan, garis tepi kanan');
assert.ok(css.includes('.msg-card.owner { max-width: 78%;'),
  'kartu Bos desktop lebar sempit tetap 78 persen');
assert.ok(mainKt.includes('dariBos: Boolean = false') &&
  mainKt.includes('if (dariBos) kartuLuar.addView(garis)') &&
  mainKt.includes('if (dariBos) baris.addView(avatarDari(pengirim))'),
  'kartu Bos Android rata kanan, avatar kanan, garis tepi kanan');

console.log('chat.test.js LOLOS');
