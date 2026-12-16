'use strict';
/* Uji avatar robot geometris 1.0.39, headless tanpa Electron. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Avatar = require('../src/renderer/avatar.js');
const { defaultData } = require('../src/store.js');

assert.strictEqual(Avatar.WAJAH.length, 16, 'pustaka harus 16 wajah');
assert.strictEqual(new Set(Avatar.WAJAH.map((w) => w.id)).size, 16, 'id wajah unik');
assert.ok(Avatar.WARNA.length >= 8, 'palet warna cukup');
['kotak', 'lingkaran', 'kubah', 'segienam', 'kapsul', 'berlian', 'segitiga', 'persegi']
  .forEach((b) => assert.ok(Avatar.WAJAH.some((w) => w.bentuk === b), 'bentuk ' + b));
['titik', 'garis', 'visor', 'bintang', 'kedip']
  .forEach((m) => assert.ok(Avatar.WAJAH.some((w) => w.mata === m), 'mata ' + m));
['senyum', 'zigzag', 'datar']
  .forEach((m) => assert.ok(Avatar.WAJAH.some((w) => w.mulut === m), 'mulut ' + m));
['antena', 'telinga', 'cincin', 'zigzag-antena']
  .forEach((a) => assert.ok(Avatar.WAJAH.some((w) => w.aksesori === a), 'aksesori ' + a));

Avatar.WAJAH.forEach((w) => {
  const svg = Avatar.svg(w.id, '#0e7c86');
  assert.ok(svg.startsWith('<svg'), w.id + ' svg');
  assert.ok(svg.includes('viewBox="0 0 64 64"'), w.id + ' viewBox');
  assert.ok(svg.includes('#0e7c86'), w.id + ' warna kepala');
  assert.ok(!svg.includes('undefined') && !svg.includes('NaN'), w.id + ' bersih');
});
assert.ok(Avatar.svg('tidak-ada', 'bukan-warna').includes(Avatar.WARNA[0].hex),
  'wajah dan warna tidak dikenal jatuh ke bawaan aman');

const data = defaultData();
const harap = {
  Mate: ['kotak-antena', '#0e7c86'],
  Nexa: ['lingkaran-visor', '#e4572e'],
  Pepper: ['kubah-senyum', '#7c4d9e'],
  Ziggy: ['segienam-zigzag', '#2e9e4f'],
  Elsa: ['kapsul-cincin', '#e56b9f']
};
data.members.forEach((m) => {
  assert.deepStrictEqual([m.avatar.wajah, m.avatar.warna], harap[m.name], 'bawaan ' + m.name);
  assert.strictEqual(m.color, m.avatar.warna, 'warna sejalan ' + m.name);
});

/* Data lama tanpa avatar mendapat wajah bawaan, pilihan
 * pengguna yang valid tidak ditimpa. */
const lama = { id: 9, name: 'Baru', color: '#123456' };
Avatar.normalisasi(lama);
assert.ok(Avatar.WAJAH.some((w) => w.id === lama.avatar.wajah), 'agent baru dapat wajah');
assert.strictEqual(lama.avatar.warna, '#123456', 'warna lama dipertahankan');
const pilihan = { id: 3, name: 'Pepper', color: '#000000', avatar: { wajah: 'berlian-bintang', warna: '#c73e3a' } };
Avatar.normalisasi(pilihan);
assert.deepStrictEqual(pilihan.avatar, { wajah: 'berlian-bintang', warna: '#c73e3a' });
assert.strictEqual(pilihan.color, '#c73e3a');

/* Sambungan aplikasi: pemilih di modal, snapshot membawa
 * avatar, Android menggambar wajah yang sama. */
const appJs = fs.readFileSync(path.join(__dirname, '..', 'src/renderer/app.js'), 'utf8');
assert.ok(appJs.includes('pemilihAvatarHtml(m)'), 'pemilih avatar di modal edit agent');
assert.ok(appJs.includes('avatar: m.avatar'), 'snapshot sinkron membawa avatar');
assert.ok(appJs.includes('AvatarRobot.svgAnggota'), 'avatarInner memakai robot');
const android = fs.readFileSync(
  path.join(__dirname, '..', 'android/app/src/main/java/id/kumpulmuse/app/AvatarRobot.kt'), 'utf8');
Avatar.WAJAH.forEach((w) => {
  if (w.id !== 'kotak-antena') assert.ok(android.includes('"' + w.id + '"'), 'Android kenal ' + w.id);
});

console.log('SEMUA TES AVATAR LOLOS: 16 wajah robot geometris, palet warna, bawaan Mate Nexa Pepper Ziggy Elsa, normalisasi data lama, pemilih modal, snapshot sinkron, dan wajah Android sejalan.');
