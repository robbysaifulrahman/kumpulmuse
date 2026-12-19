'use strict';
/* Uji sidik jari pesan, dropdown satu panah, dan mode
 * gelap hitam KumpulMuse 1.0.65. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Sidik = require('../src/renderer/sidik-pesan.js');
const root = path.join(__dirname, '..');
const baca = (p) => fs.readFileSync(path.join(root, p), 'utf8');

/* Balasan awal Pepper plus ronde diskusi: konfirmasi yang
 * sama terpanen ulang sesudah diskusi hanya masuk satu
 * kali, tanggapan diskusi yang baru tetap masuk. */
const awal = { senderType: 'member', memberId: 1, groupId: 1, round: 2,
  body: 'Siap, peran saya Visual dan Produksi.', ts: 1000 };
const panenUlang = { ...awal, discussion: true, ts: 2000 };
const tanggapan = { senderType: 'member', memberId: 1, groupId: 1, round: 2,
  discussion: true, body: 'Setuju dengan Elsa, tambahkan cek berkas dulu.', ts: 3000 };
let feed = [awal];
if (!Sidik.cariDobel(feed, panenUlang)) feed.push(panenUlang);
if (!Sidik.cariDobel(feed, tanggapan)) feed.push(tanggapan);
assert.strictEqual(feed.length, 2, 'satu konfirmasi dan satu tanggapan per agent');
assert.strictEqual(feed[0].body, awal.body);
assert.strictEqual(feed[1].body, tanggapan.body);

/* Normalisasi: tanda baca dan huruf besar tidak membuat
 * salinan baru. */
assert.ok(Sidik.adalahDobel(awal, { ...awal, body: 'SIAP peran saya Visual dan Produksi' }));

/* Kunci node dan waktu halaman yang sama dikenali. */
assert.ok(Sidik.adalahDobel(
  { ...awal, kunciHalaman: 'node-7', waktuHalaman: '21.07' },
  { ...awal, round: 9, kunciHalaman: 'node-7', waktuHalaman: '21.07' }));

/* Pengulangan sah pada ronde berbeda tetap masuk. */
assert.ok(!Sidik.cariDobel([awal], { ...awal, round: 3, ts: 999999 }));

/* Agent lain dengan kalimat sama bukan dobel. */
assert.ok(!Sidik.adalahDobel(awal, { ...awal, memberId: 2 }));

/* Riwayat lama dobel dibersihkan, salinan pertama tinggal. */
const bersih = Sidik.bersihkanDobel([awal, panenUlang, tanggapan, { ...awal, round: 3 }]);
assert.strictEqual(bersih.length, 3);
assert.strictEqual(bersih[0], awal);

/* Chat pribadi dobel berdekatan dibersihkan. */
const pribadi = Sidik.bersihkanDobelPribadi([
  { dari: 'agent', isi: 'Halo Bos.', ts: 1000 },
  { dari: 'agent', isi: 'Halo Bos.', ts: 2000 },
  { dari: 'agent', isi: 'Halo Bos.', ts: 1000 + 60 * 60 * 1000 }
], 1);
assert.strictEqual(pribadi.length, 2);

/* Sidik stabil dan beda per agent. */
assert.strictEqual(Sidik.sidik(awal), Sidik.sidik({ ...awal }));
assert.notStrictEqual(Sidik.sidik(awal), Sidik.sidik({ ...awal, memberId: 2 }));

/* Integrasi aplikasi. */
const app = baca('src/renderer/app.js');
assert.ok(app.includes('SidikPesan.cariDobel(state.messages, full)'));
assert.ok(app.includes('SidikPesan.bersihkanDobel(state.messages)'));
assert.ok(app.includes('bersihkanDobelPribadi'));
assert.ok(app.includes('kunciHalaman: hasilOlah.kunciHalaman'));
assert.ok(baca('src/renderer/index.html').includes('sidik-pesan.js'));
const relay = baca('src/renderer/relay.js');
assert.ok(relay.includes('waktuHalaman: waktuDari(n)'));
assert.ok(relay.includes("querySelector('time[datetime], time')"));

/* Dropdown: satu panah kanan, latar polos, tanpa shorthand
 * yang mengatur ulang gambar pada dropdown kategori. */
const css = baca('src/renderer/styles.css');
assert.ok(css.includes('Dropdown satu panah (1.0.65)'));
const blokAkhir = css.slice(css.indexOf('Dropdown satu panah'));
assert.ok(blokAkhir.includes('background-repeat: no-repeat'));
assert.ok(blokAkhir.includes('background-position: right 14px center'));
assert.ok(blokAkhir.includes('.side-filter-kategori select'));
assert.ok(blokAkhir.includes('.grup-filter-label select'));
assert.ok(!/\.side-filter-kategori select,\s*\.grup-filter-label select \{\s*min-height: 38px;[^}]*background: var/.test(css),
  'dropdown kategori tidak memakai shorthand background');

/* Android tidak punya Spinner, jadi tidak ada pola panah
 * berulang di sana. Pilihan memakai pil dan dialog. */
const android = baca('android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt');
assert.ok(!android.includes('Spinner'), 'Android tanpa Spinner');

/* Mode gelap hitam pekat desktop dan Android. */
assert.ok(css.includes('--bg: #000000; --sidebar: #050505; --surface: #111111;'));
assert.ok(css.includes('--surface-2: #1a1a1a; --border: #2a2a2a; --text: #f2f2f2;'));
assert.ok(android.includes('if (gelap) Color.parseColor("#000000")'));
assert.ok(android.includes('if (gelap) Color.parseColor("#111111")'));

console.log('sidik-pesan.test.js lulus');
