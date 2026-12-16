'use strict';
/*
 * Uji ganti tema tetap di layar yang sama (1.0.43).
 *
 * Robby melaporkan ganti tema Android dari Gelap ke Terang
 * selalu kembali ke menu Monitor. Penyebabnya tombol tema
 * memanggil recreate(), activity dibuat ulang, dan tabAktif
 * kembali ke nilai bawaan Monitor. Perbaikannya keadaan layar
 * disimpan di onSaveInstanceState dan dipulihkan di onCreate.
 * Uji ini mengunci:
 * 1. Android menyimpan tab aktif, chat grup, chat pribadi,
 *    draf, dan posisi gulir, lalu memulihkannya.
 * 2. Desktop temaPilih hanya mengganti dataset tema, tanpa
 *    navigasi atau render ulang halaman.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const mainKt = fs.readFileSync(
  path.join(__dirname, '../android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt'),
  'utf8'
);
const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');

/* ---------- Android: keadaan layar disimpan dan dipulihkan ---------- */
assert.ok(
  mainKt.includes('override fun onSaveInstanceState'),
  'MainActivity harus menyimpan keadaan layar sebelum dibuat ulang'
);
for (const kunci of ['tabAktif', 'grupTerbuka', 'grupId', 'chatMemberId', 'drafGrup', 'drafPribadi', 'gulirY']) {
  assert.ok(
    mainKt.includes(`outState.put`) && mainKt.includes(`"${kunci}"`),
    `onSaveInstanceState harus menyimpan ${kunci}`
  );
}
assert.ok(
  mainKt.includes('savedInstanceState.getString("tabAktif")'),
  'onCreate harus memulihkan tab aktif, bukan kembali ke Monitor'
);
assert.ok(
  mainKt.includes('savedInstanceState.getBoolean("grupTerbuka")'),
  'onCreate harus memulihkan chat grup yang terbuka'
);
assert.ok(
  mainKt.includes('savedInstanceState.getInt("chatMemberId"'),
  'onCreate harus memulihkan chat pribadi yang terbuka'
);
assert.ok(
  mainKt.includes('gulir.scrollTo(0, gulirPulih)'),
  'posisi gulir harus dipulihkan sesudah layar dibangun'
);
const iTema = mainKt.indexOf('private fun bagianTema()');
const blokTema = mainKt.slice(iTema, mainKt.indexOf('\n    private fun ', iTema + 10));
assert.ok(blokTema.includes('recreate()'), 'tombol tema tetap membuat ulang activity supaya warna berubah');
assert.ok(
  !blokTema.includes('tabAktif ='),
  'tombol tema tidak boleh mengutak atik tab aktif'
);

/* ---------- Desktop: ganti tema tanpa navigasi ---------- */
const iPilih = appJs.indexOf('function temaPilih(mode)');
const blokPilih = appJs.slice(iPilih, appJs.indexOf('\n}', iPilih));
assert.ok(blokPilih.includes('temaTerapkan()'), 'temaPilih menerapkan tema');
for (const terlarang of ['showView', 'renderAll', 'location', 'tabAktif']) {
  assert.ok(
    !blokPilih.includes(terlarang),
    `temaPilih desktop tidak boleh memanggil ${terlarang}, halaman harus tetap`
  );
}

console.log('tema.test.js lulus');
