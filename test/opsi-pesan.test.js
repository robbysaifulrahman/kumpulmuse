'use strict';
/* Uji pilihan opsi balasan agent (1.0.82): penguraian blok
 * Pilihan, tombol di grup dan chat pribadi, klik mengirim
 * pesan Bos, konteks format ke agent, snapshot Android. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Opsi = require('../src/renderer/opsi-pesan');
const Proyek = require('../src/renderer/proyek');
const Aturan = require('../src/renderer/aturan-grup');
const Eksekusi = require('../src/renderer/eksekusi');
const baca = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/* Contoh persis tangkapan layar Robby. */
let hasil = Opsi.urai(
  'Cover-nya juga kubuat ulang dari visual yang sama. Belum diposting ke mana pun.\n\n' +
  'Pilihan:\n' +
  '- Pakai visual3, ganti cover paket postingnya\n' +
  '- Tetap visual2 saja');
assert.strictEqual(hasil.teks,
  'Cover-nya juga kubuat ulang dari visual yang sama. Belum diposting ke mana pun.');
assert.deepStrictEqual(hasil.opsi, [
  'Pakai visual3, ganti cover paket postingnya',
  'Tetap visual2 saja'
]);

/* Daftar bernomor dan bentuk sebaris. */
hasil = Opsi.urai('Mau jalan yang mana?\nPilihan:\n1. Riset dulu\n2. Langsung produksi');
assert.deepStrictEqual(hasil.opsi, ['Riset dulu', 'Langsung produksi']);
assert.strictEqual(hasil.teks, 'Mau jalan yang mana?');
hasil = Opsi.urai('Pilih satu.\nPilihan: Pakai visual3; Tetap visual2 saja');
assert.deepStrictEqual(hasil.opsi, ['Pakai visual3', 'Tetap visual2 saja']);

/* Kurang dari dua pilihan bukan blok opsi, teks utuh. */
hasil = Opsi.urai('Catatan.\nPilihan:\n- Hanya satu');
assert.deepStrictEqual(hasil.opsi, []);
assert.ok(hasil.teks.includes('Hanya satu'));
hasil = Opsi.urai('Balasan biasa tanpa pilihan.');
assert.deepStrictEqual(hasil, { teks: 'Balasan biasa tanpa pilihan.', opsi: [] });

/* Maksimal enam, dobel dibuang. */
hasil = Opsi.urai('Pilihan:\n' +
  ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'A'].map((x) => '- ' + x).join('\n'));
assert.strictEqual(hasil.opsi.length, 6);

/* Pesan tersimpan: terpilih dihormati, indeks rusak aman. */
let tampil = Opsi.untukPesan({ body: 'Siap.', opsi: ['Satu', 'Dua'], opsiTerpilih: 1 });
assert.strictEqual(tampil.terpilih, 1);
tampil = Opsi.untukPesan({ isi: 'Siap.\nPilihan:\n- Satu\n- Dua', opsiTerpilih: 9 });
assert.strictEqual(tampil.teks, 'Siap.');
assert.strictEqual(tampil.terpilih, -1);

/* Chat pribadi: balasan agent diurai saat masuk dan saat
 * dimuat ulang, pilihan terpilih bertahan. */
const chat = {};
const pesan = Proyek.tambahPesanPribadi(chat, 2, 'agent',
  'Cover selesai.\nPilihan:\n- Pakai visual3\n- Tetap visual2 saja');
assert.strictEqual(pesan.isi, 'Cover selesai.');
assert.deepStrictEqual(pesan.opsi, ['Pakai visual3', 'Tetap visual2 saja']);
pesan.opsiTerpilih = 0;
const dimuat = Proyek.normalisasiChatPribadi(chat);
assert.deepStrictEqual(dimuat['2'][0].opsi, ['Pakai visual3', 'Tetap visual2 saja']);
assert.strictEqual(dimuat['2'][0].opsiTerpilih, 0);
const lama = Proyek.normalisasiChatPribadi({
  2: [{ id: 1, dari: 'agent', isi: 'Siap.\nPilihan:\n- Satu\n- Dua', ts: 1 }]
});
assert.strictEqual(lama['2'][0].isi, 'Siap.');
assert.deepStrictEqual(lama['2'][0].opsi, ['Satu', 'Dua']);

/* Format diajarkan ke konteks grup, tugas, dan instruksi. */
assert.ok(Opsi.instruksi().includes('Pilihan:'));
assert.ok(Aturan.instruksiPeran({ name: 'Pepper', role: 'Riset' }, null).includes('Pilihan:'));
assert.ok(Eksekusi.perintahKerja({
  tugas: { id: 1, judul: 'Riset' }, member: { name: 'Pepper', role: 'Riset' }
}).includes('Pilihan:'));

/* Sambungan UI desktop dan Android. */
const app = baca('src/renderer/app.js');
const html = baca('src/renderer/index.html');
const css = baca('src/renderer/styles.css');
const android = baca('android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt');
assert.ok(html.includes('<script src="opsi-pesan.js"></script>'));
assert.ok(app.includes("opsiPesanHtml(msg, 'grup')"), 'tombol opsi grup');
assert.ok(app.includes("opsiPesanHtml(x, 'pribadi')"), 'tombol opsi pribadi');
assert.ok(app.includes('function pilihOpsiPesan'), 'klik opsi mengirim pesan Bos');
assert.ok(app.includes("'@' + m.name.split"), 'grup diarahkan @ agent pemberi opsi');
assert.ok(app.includes("pesan.aksi === 'pilih-opsi'"), 'aksi HP diteruskan desktop');
assert.ok(app.includes('OpsiPesan.instruksi()'), 'konteks format ke agent');
assert.ok(css.includes('.opsi-pesan-tombol'));
assert.ok(css.includes('border: 1.5px dashed'), 'garis putus putus seperti acuan');
assert.ok(android.includes('tambahOpsiPesan(isiKolom, pesan, "grup", null)'));
assert.ok(android.includes('tambahOpsiPesan(isiKolom, pesan, "pribadi", memberId)'));
assert.ok(android.includes('.put("aksi", "pilih-opsi")'));

/* Bersihkan kanban (1.0.82): tiga pilihan, jumlah kartu,
 * tugas berjalan dihentikan, laporan tidak disentuh. */
const Kanban = require('../src/renderer/kanban');
const papan = () => ([
  { id: 1, judul: 'Selesai satu', kolom: 'selesai', memberId: 2 },
  { id: 2, judul: 'Selesai dua', kolom: 'selesai', memberId: 2, diarsipkan: true },
  { id: 3, judul: 'Sedang jalan', kolom: 'dikerjakan', memberId: 2 },
  { id: 4, judul: 'Belum mulai', kolom: 'belum', memberId: 3 }
]);
assert.deepStrictEqual(Kanban.hitungBersihkanKanban(papan()),
  { selesai: 2, semua: 4, arsipSemua: 3, berjalan: 1 });
let bersih = Kanban.bersihkanKanban(papan(), 'selesai');
assert.strictEqual(bersih.dihapus, 2);
assert.deepStrictEqual(bersih.tasks.map((t) => t.id), [3, 4]);
assert.deepStrictEqual(bersih.dihentikan, []);
bersih = Kanban.bersihkanKanban(papan(), 'semua');
assert.strictEqual(bersih.dihapus, 4);
assert.deepStrictEqual(bersih.tasks, []);
assert.deepStrictEqual(bersih.dihentikan.map((t) => t.id), [3]);
const papanArsip = papan();
bersih = Kanban.bersihkanKanban(papanArsip, 'arsip-semua', 123);
assert.strictEqual(bersih.diarsipkan, 3);
assert.strictEqual(bersih.tasks.length, 4);
assert.ok(bersih.tasks.every((t) => t.diarsipkan));
assert.deepStrictEqual(bersih.dihentikan.map((t) => t.id), [3]);
assert.strictEqual(papanArsip[2].dibatalkan, true);
assert.ok(html.includes('id="btn-kanban-bersihkan">Bersihkan kanban</button>'),
  'tombol di kepala papan');
assert.ok(app.includes('function promptBersihkanKanban'));
assert.ok(app.includes('Riwayat laporan tetap tersimpan'));
assert.ok(app.includes('hentikanTugasBerjalan(t,'));

console.log('opsi-pesan.test.js lulus');

/* Saringan kanban: panah dropdown lega, centang sejajar. */
assert.ok(css.includes('.kanban-saring select,\n.grup-filter-label select'));
assert.ok(css.includes('padding: 10px 52px 10px 14px'));
assert.ok(css.includes('background-position: right 18px center'));
assert.ok(css.includes('.kanban-arsip-cek {\n  display: inline-flex;\n  align-items: center;'));
