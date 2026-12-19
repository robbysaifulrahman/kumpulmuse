'use strict';
/*
 * Uji jarak Pengaturan (1.0.64).
 *
 * Robby melaporkan teks di bawah tombol Simpan kredensial,
 * Tautkan akun Google, dan Hubungkan relay terasa mepet.
 * Penyebabnya teks keterangan hanya berjarak 2px dari tombol
 * dan tanpa tinggi baris. Uji ini mengunci jarak lega kartu
 * Pengaturan desktop dan jarak Pengaturan Android.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const akar = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(akar, 'src/renderer/styles.css'), 'utf8');
const html = fs.readFileSync(path.join(akar, 'src/renderer/index.html'), 'utf8');
const mainKt = fs.readFileSync(
  path.join(akar, 'android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt'),
  'utf8'
);

/* Desktop: kartu, keterangan, tombol, label, dan kolom lega. */
for (const potongan of [
  '#view-pengaturan .row-card {\n  padding: 24px 26px;\n  margin-bottom: 18px;',
  '#view-pengaturan .row-sub {\n  font-size: 13px;\n  line-height: 1.7;\n  margin-top: 10px;',
  '#view-pengaturan .update-actions + .row-sub',
  'margin-top: 20px;',
  '#view-pengaturan .update-actions .btn {\n  min-height: 42px;',
  '#view-pengaturan .update-token-label input {\n  margin-top: 9px;\n  min-height: 46px;',
  '#view-pengaturan .saklar-baris {',
  '#view-pengaturan .sinkron-perangkat { padding: 14px 16px; }',
]) {
  assert.ok(css.includes(potongan), 'styles.css Pengaturan harus memuat: ' + potongan);
}

/* Semua kartu Pengaturan yang diaudit tetap ada di halaman. */
for (const judul of [
  'Versi terpasang', 'Tema', 'Panel akun', 'Pembaruan',
  'Google Drive untuk video', 'Relay online',
  'Perangkat terhubung', 'Tentang',
  'Simpan kredensial', 'Tautkan akun Google', 'Hubungkan relay',
]) {
  assert.ok(html.includes(judul), 'Pengaturan harus memuat: ' + judul);
}

/* Android: padding kartu, margin tombol, dan jarak teks lega. */
for (const potongan of [
  't.setLineSpacing(0f, 1.38f)',
  'k.setPadding(dp(20), dp(20), dp(20), dp(20))',
  'params.bottomMargin = dp(18)',
  'jarakAtas(teks(statusTeks.text.toString(), 13f, false, warnaRedup), 14)',
  'rapikanKolomForm(kolomToken, 16)',
  'rapikanKolomForm(kolomUrl, 16)',
  'rapikanKolomForm(kolom, 14)',
]) {
  assert.ok(mainKt.includes(potongan), 'MainActivity Pengaturan harus memuat: ' + potongan);
}

console.log('pengaturan-jarak.test.js lulus');
