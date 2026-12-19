'use strict';
/* Uji kerapian tugas (1.0.78): kartu hanya lahir dari perintah
 * Bos, tombol Tambah tugas, atau rencana yang disetujui.
 * Migrasi kartu lama, saringan, kelompok, arsip, antrean. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Kanban = require('../src/renderer/kanban');

const members = [
  { id: 1, name: 'Mate', role: 'Koordinator' },
  { id: 2, name: 'Pepper', role: 'Riset' },
  { id: 3, name: 'Ciora', role: 'Penulis' }
];
const projects = [{ id: 9, nama: 'Konten TikTok' }];

/* Migrasi: kartu tool dihapus, fragmen ditandai, tugas sah utuh. */
const lama = [
  Kanban.normalisasiTugas({ id: 1, judul: 'Tool daftar_folder oleh Ciora', memberId: 3, kolom: 'selesai', sumber: 'plugin' }, members, [], projects),
  Kanban.normalisasiTugas({ id: 2, judul: 'Persetujuan tool tulis_berkas oleh Pepper', memberId: 2, kolom: 'menunggu', sumber: 'plugin' }, members, [], projects),
  Kanban.normalisasiTugas({ id: 3, judul: 'tulis naskahnya', memberId: 3, kolom: 'belum', sumber: 'pembagian koordinator' }, members, [], projects),
  Kanban.normalisasiTugas({ id: 4, judul: 'cek fakta dan angkanya', memberId: 3, kolom: 'belum', sumber: 'laporan agent' }, members, [], projects),
  Kanban.normalisasiTugas({ id: 5, judul: 'Riset produk', memberId: 2, kolom: 'dikerjakan', sumber: 'tugas bos grup', projectId: 9 }, members, [], projects),
  Kanban.normalisasiTugas({ id: 6, judul: 'Tugas manual', memberId: 2, kolom: 'selesai', sumber: 'manual' }, members, [], projects)
];
const migrasi = Kanban.migrasiKartuLama(lama);
assert.strictEqual(migrasi.toolDihapus, 2, 'kartu tool lama dihapus dari papan');
assert.strictEqual(migrasi.ditandai, 2, 'kartu fragmen ditandai perlu dibersihkan');
assert.strictEqual(migrasi.tasks.length, 4);
assert.ok(migrasi.tasks.filter((t) => t.perluDibersihkan).every((t) => t.id === 3 || t.id === 4));
assert.strictEqual(migrasi.tasks.find((t) => t.id === 5).perluDibersihkan, false);

/* Bersihkan kartu acak hanya menyentuh yang ditandai. */
const bersih = Kanban.bersihkanKartuAcak(migrasi.tasks);
assert.strictEqual(bersih.dihapus, 2);
assert.deepStrictEqual(bersih.tasks.map((t) => t.id), [5, 6]);

/* Arsip selesai dan saringan agent proyek. */
const papan = bersih.tasks.concat([
  Kanban.normalisasiTugas({ id: 7, judul: 'Naskah', memberId: 3, kolom: 'belum', sumber: 'rencana disetujui', rencanaId: 1, rencanaJudul: 'Konten TikTok' }, members, [], projects)
]);
assert.strictEqual(Kanban.arsipkanSelesai(papan, 5000), 1);
assert.deepStrictEqual(Kanban.tugasTampil(papan, {}).map((t) => t.id), [5, 7],
  'arsip disembunyikan secara bawaan');
assert.strictEqual(Kanban.tugasTampil(papan, { tampilArsip: true }).length, 3);
assert.deepStrictEqual(Kanban.tugasTampil(papan, { memberId: 3 }).map((t) => t.id), [7],
  'saringan agent');
assert.deepStrictEqual(Kanban.tugasTampil(papan, { projectId: 9 }).map((t) => t.id), [5],
  'saringan proyek');

/* Kelompok per rencana dan proyek di dalam kolom. */
const kelompok = Kanban.kelompokPerKolom(Kanban.tugasTampil(papan, {}), projects);
assert.strictEqual(kelompok.length, 5, 'kolom tetap lima');
const belum = kelompok.find((k) => k.id === 'belum');
assert.strictEqual(belum.kelompok[0].nama, 'Konten TikTok');
const dikerjakan = kelompok.find((k) => k.id === 'dikerjakan');
assert.strictEqual(dikerjakan.kelompok[0].nama, 'Konten TikTok');

/* Antrean satu agent terlihat urutannya. */
const antre = [
  Kanban.normalisasiTugas({ id: 10, judul: 'A', memberId: 2, kolom: 'belum', sumber: 'manual', antreanUrutan: 2 }, members, [], []),
  Kanban.normalisasiTugas({ id: 11, judul: 'B', memberId: 2, kolom: 'belum', sumber: 'manual', antreanUrutan: 1 }, members, [], []),
  Kanban.normalisasiTugas({ id: 12, judul: 'C', memberId: 3, kolom: 'belum', sumber: 'manual', antreanUrutan: 1 }, members, [], [])
];
assert.deepStrictEqual(Kanban.antreanAgent(antre, 2).map((t) => t.judul), ['B', 'A']);
assert.strictEqual(Kanban.urutanAntreanBerikut(antre, 2), 3);

/* Sambungan UI terkunci di sumber. */
const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'app.js'), 'utf8');
assert.ok(app.includes('kartuRencanaHtml'), 'kartu rencana persetujuan tampil');
assert.ok(app.includes('Setujui rencana'), 'tombol Setujui rencana');
assert.ok(app.includes('migrasiKartuLama'), 'migrasi kartu lama jalan saat aplikasi dibuka');
assert.ok(app.includes('bersihkanKartuAcak'), 'tombol bersihkan kartu acak lama');
assert.ok(app.includes('arsipkanSelesai'), 'arsipkan selesai');
assert.ok(app.includes('batalkanTugasUi'), 'tombol batalkan tugas');
assert.ok(app.includes('antreanEksekusi'), 'antrean eksekusi per agent');
assert.ok(!app.includes("judul: 'Tool ' + tool.name"), 'tool tidak jadi kartu');
assert.ok(!app.includes("judul: 'Persetujuan tool '"), 'persetujuan tool tidak jadi kartu kanban');
const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'index.html'), 'utf8');
assert.ok(html.includes('id="kanban-alat"'), 'alat saringan kanban');
assert.ok(html.includes('id="kanban-rencana"'), 'wadah kartu rencana di kanban');

console.log('rencana-tugas.test.js lulus');
