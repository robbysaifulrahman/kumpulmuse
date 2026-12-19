'use strict';
/* Uji analitik murni dari state: proyek, sesi, laporan, persetujuan, per agent. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Sesi = require('../src/renderer/sesi');

const state = {
  members: [
    { id: 1, name: 'Mate', role: 'Koordinator', kind: 'muse', skillIds: [] },
    { id: 2, name: 'Nexa', role: 'Riset dan angka', kind: 'muse', skillIds: [] },
    { id: 3, name: 'Gateway', role: 'OpenRouter', kind: 'api', providerId: 10, skillIds: [] },
    { id: 4, name: 'Cadangan', role: 'Ollama', kind: 'api', providerId: 11, skillIds: [] }
  ],
  providers: [
    { id: 10, name: 'OpenRouter', enabled: true },
    { id: 11, name: 'Ollama', enabled: false }
  ],
  projects: [
    { id: 1, nama: 'A', memberId: 1, status: 'berjalan', keputusan: 'Disetujui' },
    { id: 2, nama: 'B', memberId: 1, status: 'terhambat', keputusan: '' },
    { id: 3, nama: 'C', memberId: 2, status: 'menunggu', keputusan: '' },
    { id: 4, nama: 'D', memberId: 2, status: 'selesai', keputusan: 'Minta revisi' },
    { id: 5, nama: 'E', memberId: 3, status: 'berjalan', keputusan: 'Disetujui' },
    { id: 6, nama: 'F', memberId: null, status: 'berjalan', keputusan: '' }
  ],
  reports: [
    { id: 1, memberId: 1, nama: 'Mate', peran: 'Koordinator', isi: 'Satu', ts: 1 },
    { id: 2, memberId: 1, nama: 'Mate', peran: 'Koordinator', isi: 'Dua', ts: 2 },
    { id: 3, memberId: 2, nama: 'Nexa', peran: 'Riset dan angka', isi: 'Tiga', ts: 3 },
    { id: 4, memberId: 99, nama: 'Lama', peran: 'Sudah keluar', isi: 'Empat', ts: 4 }
  ],
  sessions: [
    { id: 1, judul: 'Satu', tanggal: '2026-12-16', jam: '09:00', memberId: 1, status: 'terjadwal' },
    { id: 2, judul: 'Dua', tanggal: '2026-12-16', jam: '13:00', memberId: 2, status: 'berjalan' },
    { id: 3, judul: 'Tiga', tanggal: '2026-12-15', jam: '09:00', memberId: 1, status: 'selesai' }
  ]
};

const a = Sesi.analitikDari(state);
assert.deepStrictEqual(a.proyekPerStatus.map((x) => [x.id, x.jumlah]),
  [['berjalan', 3], ['terhambat', 1], ['menunggu', 1], ['selesai', 1]], 'proyek per status');
assert.deepStrictEqual(a.sesiPerStatus.map((x) => [x.id, x.jumlah]),
  [['terjadwal', 1], ['berjalan', 1], ['selesai', 1]], 'sesi per status');
assert.deepStrictEqual(a.persetujuan, { disetujui: 2, mintaRevisi: 1, menunggu: 1 },
  'keputusan persetujuan terhitung dari catatan proyek');
assert.deepStrictEqual(a.laporanPerAgent.map((x) => [x.nama, x.jumlah]),
  [['Mate', 2], ['Nexa', 1], ['Cadangan', 0], ['Gateway', 0]],
  'laporan per agent urut terbanyak, agent tanpa laporan tetap tampil nol');
assert.deepStrictEqual(a.perAgent[0],
  { memberId: 1, nama: 'Mate', peran: 'Koordinator', proyekAktif: 2, laporan: 2, sesi: 2, tugasAktif: 0, tugasSelesai: 0 },
  'baris per agent membawa nama dan peran');
assert.deepStrictEqual(a.perAgent[1],
  { memberId: 2, nama: 'Nexa', peran: 'Riset dan angka', proyekAktif: 1, laporan: 1, sesi: 1, tugasAktif: 0, tugasSelesai: 0 },
  'proyek selesai tidak masuk proyek aktif agent');
assert.strictEqual(a.ringkasan.totalProyek, 6);
assert.strictEqual(a.ringkasan.proyekAktif, 5);
assert.strictEqual(a.ringkasan.hambatan, 1);
assert.strictEqual(a.ringkasan.menunggu, 1);
assert.strictEqual(a.ringkasan.laporan, 4, 'laporan agent lama tetap terhitung di total');
assert.strictEqual(a.ringkasan.sesiBelumSelesai, 2);
assert.strictEqual(a.ringkasan.agentAktif, 3,
  'agent aktif: dua akun Muse dan satu API aktif, API nonaktif tidak dihitung');
assert.strictEqual(Sesi.agentAktif(state.members, state.providers), 3);

const kosong = Sesi.analitikDari({});
assert.deepStrictEqual(kosong.proyekPerStatus.map((x) => x.jumlah), [0, 0, 0, 0], 'state kosong angka nol');
assert.deepStrictEqual(kosong.perAgent, [], 'state kosong tanpa baris agent palsu');
assert.deepStrictEqual(kosong.laporanPerAgent, []);
assert.strictEqual(kosong.ringkasan.agentAktif, 0);
assert.deepStrictEqual(Sesi.analitikDari(null).ringkasan.totalSesi, 0, 'state null aman');

const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
['grafik-proyek', 'grafik-sesi', 'grafik-laporan', 'analitik-tabel', 'analitik-cards']
  .forEach((t) => assert.ok(html.includes(t), 'index.html memuat ' + t));
assert.ok(appJs.includes('analitikDari(state)'), 'halaman memakai analitik murni');
assert.ok(appJs.includes('Belum ada proyek'), 'keadaan kosong grafik proyek jelas');
assert.ok(appJs.includes('Belum ada sesi'), 'keadaan kosong grafik sesi jelas');
assert.ok(css.includes('.tabel-geser') && css.includes('overflow-x: auto'),
  'tabel per agent bisa digeser mendatar');
assert.ok(css.includes('#view-analitik > *') && css.includes('flex: 0 0 auto') &&
  css.includes('overflow-y: visible') && css.includes('max-height: none'),
  'tabel Per agent tampil penuh tanpa scroll vertikal sendiri');
assert.ok(css.includes('padding-right: 44px') && css.includes('background-position: right 14px center'),
  'dropdown punya ruang teks dan panah berjarak dari tepi');
assert.ok(css.includes('.check-list { gap: 10px; margin: 14px 0 16px; }') &&
  css.includes('#modal-fields .check {') && css.includes('min-height: 44px'),
  'checkbox form berjarak dan target klik label penuh');
assert.ok(appJs.includes('provider-tes-row') && appJs.includes('provider-check-list'),
  'form Provider API mengelompokkan tes koneksi dan checkbox');
assert.ok(css.includes('@media (max-width: 640px)') && css.includes('#bottom-nav'),
  'navigasi bawah di lebar kecil');
assert.ok(css.includes('@media (max-width: 860px)'), 'rel ikon di lebar 768');
assert.ok(css.includes('min-height: 44px'), 'target sentuh minimal 44px');

console.log('SEMUA TES ANALITIK LOLOS: proyek dan sesi per status, laporan per agent, keputusan Disetujui dan Minta revisi, baris per agent dengan peran, agent aktif Muse dan API, state kosong tanpa data palsu, grafik dan tabel geser terpasang.');
