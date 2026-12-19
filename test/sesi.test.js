'use strict';
/* Uji sesi terjadwal: normalisasi, validasi, urutan, grup tanggal. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Sesi = require('../src/renderer/sesi');

const members = [
  { id: 1, name: 'Mate', role: 'Koordinator' },
  { id: 2, name: 'Nexa', role: 'Riset dan angka' }
];

const sesi = Sesi.normalisasiSesi({
  id: 7, judul: '  Review mingguan  ', tanggal: '2026-12-18', jam: '19:30',
  memberId: 1, status: 'terjadwal', catatan: ' Bawa angka terbaru. ',
  dibuatAt: 100, diubahAt: 200
}, members);
assert.deepStrictEqual(sesi, {
  id: 7, judul: 'Review mingguan', tanggal: '2026-12-18', jam: '19:30',
  jamSelesai: '', ulangi: 'tidak', tampilSebagai: 'sibuk', pesertaIds: [1],
  memberId: 1, status: 'terjadwal', catatan: 'Bawa angka terbaru.',
  persetujuan: 'disetujui', sumber: 'manual', tugasId: null, pengingatAt: null,
  dibuatAt: 100, diubahAt: 200
}, 'normalisasi sesi memangkas teks dan menjaga skema');

const rusak = Sesi.normalisasiSesi({
  id: 8, judul: '', tanggal: '18-12-2026', jam: '25:99', memberId: 99, status: 'aneh'
}, members);
assert.strictEqual(rusak.judul, 'Sesi tanpa judul');
assert.strictEqual(rusak.tanggal, '', 'tanggal bentuk salah dikosongkan');
assert.strictEqual(rusak.jam, '', 'jam tidak sah dikosongkan');
assert.strictEqual(rusak.memberId, null, 'penanggung jawab tak dikenal jadi null');
assert.strictEqual(rusak.status, 'terjadwal', 'status tak dikenal kembali terjadwal');
assert.ok(rusak.dibuatAt > 0 && rusak.diubahAt > 0, 'waktu buat dan ubah terisi');

assert.strictEqual(Sesi.validasiSesi({ judul: '', tanggal: '2026-12-18', jam: '19:30' }).ok, false, 'judul wajib');
assert.strictEqual(Sesi.validasiSesi({ judul: 'Review', tanggal: '', jam: '19:30' }).ok, false, 'tanggal wajib');
assert.strictEqual(Sesi.validasiSesi({ judul: 'Review', tanggal: '2026-02-30', jam: '19:30' }).ok, false,
  'tanggal kalender yang tidak ada tertolak');
assert.strictEqual(Sesi.validasiSesi({ judul: 'Review', tanggal: '2026-12-18', jam: '19.30' }).ok, false,
  'jam titik tertolak, bentuknya HH:MM');
assert.strictEqual(Sesi.validasiSesi({ judul: 'Review', tanggal: '2026-12-18', jam: '24:00' }).ok, false, 'jam 24 tertolak');
assert.strictEqual(Sesi.validasiSesi({ judul: 'Review', tanggal: '2026-12-18', jam: '' }).ok, true, 'jam boleh kosong');
assert.strictEqual(Sesi.validasiSesi({ judul: 'Review', tanggal: '2026-12-18', jam: '09:00', jamSelesai: '08:00' }).ok, false,
  'jam selesai sebelum mulai tertolak');
assert.strictEqual(Sesi.validasiSesi({ judul: 'Review', tanggal: '2026-12-18', jam: '09:05', status: 'berjalan' }).ok, true);

const daftar = [
  { id: 1, judul: 'Besok pagi', tanggal: '2026-12-17', jam: '09:00', memberId: 1, status: 'terjadwal', catatan: '' },
  { id: 2, judul: 'Hari ini malam', tanggal: '2026-12-16', jam: '20:00', memberId: 2, status: 'berjalan', catatan: '' },
  { id: 3, judul: 'Hari ini tanpa jam', tanggal: '2026-12-16', jam: '', memberId: 1, status: 'terjadwal', catatan: '' },
  { id: 4, judul: 'Sudah lewat', tanggal: '2026-12-15', jam: '08:00', memberId: 1, status: 'selesai', catatan: '' },
  { id: 5, judul: 'Hari ini pagi', tanggal: '2026-12-16', jam: '07:30', memberId: 2, status: 'terjadwal', catatan: '' }
];
assert.deepStrictEqual(Sesi.urutSesi(daftar).map((s) => s.id), [4, 5, 2, 3, 1],
  'urut tanggal lalu jam, tanpa jam sesudah yang berjam');
assert.deepStrictEqual(Sesi.sesiTerdekat(daftar).map((s) => s.id), [5, 2, 3, 1],
  'sesi terdekat membuang yang selesai');
assert.deepStrictEqual(Sesi.sesiTerdekat(daftar, 2).map((s) => s.id), [5, 2], 'batas sesi terdekat');
assert.deepStrictEqual(Sesi.grupPerTanggal(daftar).map((g) => [g.tanggal, g.sesi.length]),
  [['2026-12-15', 1], ['2026-12-16', 3], ['2026-12-17', 1]], 'grup per tanggal');
assert.strictEqual(Sesi.labelStatus('berjalan'), 'Berjalan');
assert.strictEqual(Sesi.labelStatus('selesai'), 'Selesai');
assert.strictEqual(Sesi.labelStatus('aneh'), 'Terjadwal');

const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
['view-monitor', 'view-sesi', 'view-analitik', 'btn-sesi-tambah', 'bottom-nav',
  'data-nav="beranda"', 'data-nav="monitor"', 'data-nav="sesi"', 'data-nav="skill"',
  'data-nav="analitik"', 'data-nav="provider"', 'data-nav="pengaturan"', 'src="sesi.js"']
  .forEach((t) => assert.ok(html.includes(t), 'index.html memuat ' + t));
const relBlok = html.match(/<nav id="rail"[\s\S]*?<\/nav>/)[0];
const urutanNav = ['Beranda', 'Monitor', 'Sesi', 'Skill', 'Analitik', 'Provider API']
  .map((label) => relBlok.indexOf('title="' + label + '"'));
assert.ok(urutanNav.every((pos, i) => pos >= 0 && (i === 0 || pos > urutanNav[i - 1])),
  'urutan navigasi utama Beranda Monitor Sesi Skill Analitik Provider API');
assert.ok(html.indexOf('id="view-monitor"') < html.indexOf('id="view-beranda"'),
  'Monitor sebelum Beranda di area utama');
assert.ok(!html.includes('<section id="view-monitor" class="view hidden">'),
  'Monitor tampil lebih dulu, tidak tersembunyi');
assert.ok(appJs.includes("showView('monitor')"), 'Monitor tampilan awal aplikasi');
assert.ok(appJs.includes('state.sessions'), 'sesi tersimpan di state.sessions');
assert.ok(appJs.includes("type=\"date\"") && appJs.includes("type=\"time\""),
  'form sesi memakai input tanggal dan jam');
assert.ok(appJs.includes('versi: 3'), 'snapshot sinkron versi 3');
assert.ok(appJs.includes('sessions: state.sessions'), 'snapshot membawa sessions');
assert.ok(appJs.includes('memberIds: state.members.filter'),
  'snapshot skills membawa memberIds pemakai skill');
assert.ok(appJs.includes('window.api.sinkronStatus'), 'Monitor membaca perangkat terhubung');

console.log('SEMUA TES SESI LOLOS: normalisasi skema, judul dan tanggal wajib, format jam HH:MM, urut tanggal jam, sesi terdekat tanpa yang selesai, grup per tanggal, navigasi utama dan bawah, Monitor tampilan awal, snapshot versi 2 membawa sessions dan skills.');
