'use strict';
/* Uji proyek, hambatan, persetujuan, laporan, chat pribadi. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Proyek = require('../src/renderer/proyek');

const members = [
  { id: 1, name: 'Mate', role: 'Koordinator' },
  { id: 2, name: 'Nexa', role: 'Riset dan angka' }
];
const contoh = Proyek.contohAwal(members, 1000);
assert.strictEqual(contoh.projects.length, 3, 'contoh awal tiga proyek');
assert.deepStrictEqual(Proyek.ringkasan(contoh.projects, contoh.reports),
  { aktif: 3, hambatan: 1, menunggu: 1, laporan: 2 }, 'ringkasan angka Beranda');
assert.strictEqual(Proyek.proyekTerhambat(contoh.projects)[0].nama, 'Tes Provider API');
assert.strictEqual(Proyek.validasiProyek({ nama: 'X', status: 'terhambat', hambatan: '' }).ok, false,
  'status terhambat wajib catatan hambatan');
assert.strictEqual(Proyek.validasiProyek({ nama: 'X', status: 'terhambat', hambatan: 'Menunggu key.' }).ok, true);
assert.strictEqual(Proyek.validasiProyek({ nama: '', status: 'berjalan' }).ok, false, 'nama wajib');

const menunggu = contoh.projects.find((p) => p.status === 'menunggu');
const disetujui = Proyek.putuskan(menunggu, 'setujui', '', 2000);
assert.strictEqual(disetujui.status, 'berjalan');
assert.strictEqual(disetujui.keputusan, 'Disetujui');
assert.strictEqual(disetujui.keputusanAt, 2000);
const revisi = Proyek.putuskan(menunggu, 'revisi', 'Perbaiki kaki sidebar dulu.', 3000);
assert.strictEqual(revisi.keputusan, 'Minta revisi');
assert.strictEqual(revisi.kemajuan, 'Perbaiki kaki sidebar dulu.');

const laporan = Proyek.laporanTerbaru(contoh.reports, 10);
assert.ok(laporan[0].ts >= laporan[1].ts, 'laporan urut terbaru');
assert.strictEqual(laporan[0].peran, 'Koordinator', 'peran ikut laporan');

const chat = {};
Proyek.tambahPesanPribadi(chat, 1, 'bos', 'Halo Mate', 100);
Proyek.tambahPesanPribadi(chat, 1, 'agent', 'Siap Bos', 200);
Proyek.tambahPesanPribadi(chat, 2, 'bos', 'Halo Nexa', 300);
assert.strictEqual(chat['1'].length, 2, 'riwayat pribadi per agent terpisah');
assert.strictEqual(chat['2'].length, 1);
const normal = Proyek.normalisasiChatPribadi(JSON.parse(JSON.stringify(chat)));
assert.strictEqual(normal['1'][1].isi, 'Siap Bos', 'chat pribadi selamat dari simpan muat');
assert.deepStrictEqual(Proyek.normalisasiChatPribadi(null), {});

const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
['Proyek aktif', 'Hambatan', 'Menunggu persetujuan', 'Laporan', 'view-pribadi', 'btn-pribadi-kirim']
  .forEach((t) => assert.ok(html.includes(t), 'index.html memuat ' + t));
assert.ok(appJs.includes('openPribadi(m.id)'), 'klik agent membuka chat pribadi');
assert.ok(appJs.includes('kirimPribadi'), 'kirim pesan pribadi terpasang');
assert.ok(appJs.includes('panel-agen'), 'panel agen tampil di chat pribadi akun Muse');
assert.ok(html.includes('id="rail-pengaturan"'), 'Pengaturan satu tempat di kaki rel');
assert.ok(html.includes('versi-pill'), 'pil versi kaki sidebar');
const kaki = html.slice(html.indexOf('class="side-foot"'), html.indexOf('</aside>'));
assert.ok(!kaki.includes('bukan produk Meta'), 'catatan independen pindah dari kaki sidebar');
assert.ok(html.includes('aplikasi independen, bukan produk Meta'), 'catatan independen di Pengaturan bagian Tentang');
assert.ok(html.includes('KumpulMuse adalah aplikasi independen, bukan produk Meta. Data dan sesi login tersimpan di perangkat ini.'), 'teks Tentang persis perintah Robby 1.0.62');
assert.ok(!html.includes('Uicons by'), 'atribusi ikon tidak tampil di Tentang');

console.log('SEMUA TES PROYEK LOLOS: ringkasan, hambatan wajib catatan, keputusan setujui dan revisi tercatat, laporan urut terbaru dengan peran, chat pribadi per agent terpisah dan selamat simpan muat, kaki sidebar rapi.');
