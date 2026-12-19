'use strict';
/* Uji jarak dropdown dan form (1.0.73). Label Tampil dan
 * dropdown kategori tidak mepet, kolom desktop minimal 44px,
 * Android memakai standar kolom yang sama. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const akar = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(akar, 'src/renderer/styles.css'), 'utf8');
const html = fs.readFileSync(path.join(akar, 'src/renderer/index.html'), 'utf8');
const android = fs.readFileSync(path.join(akar,
  'android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt'), 'utf8');
const blok = css.slice(css.indexOf('Jarak dropdown dan form (1.0.73)'));
assert.ok(blok.length > 1000, 'blok jarak form ada');
assert.ok(html.includes('<label class="kepala-menu-label">Tampil'), 'label Tampil ada');
assert.ok(blok.includes('.kepala-menu-label {\n  gap: 10px;'), 'jarak label Tampil 10px');
assert.ok(blok.includes('.kepala-menu-label select {\n  min-height: 44px;'), 'dropdown kategori 44px');
assert.ok(blok.includes('padding: 11px 48px 11px 14px;'), 'padding dropdown lega');
assert.ok(blok.includes('background-position: right 16px center;'), 'panah berjarak dari tepi');
assert.ok(blok.includes('#modal-fields label:not(.check) {'), 'label modal diaudit');
assert.ok(blok.includes('gap: 9px;\n  margin-bottom: 18px;'), 'jarak label dan antar kolom modal');
assert.ok(blok.includes('.side-filter-kategori {\n  gap: 10px;'), 'filter kategori sidebar lega');
assert.ok(blok.includes('.form-sesi { gap: 16px; }'), 'jarak antar kolom sesi');
assert.ok(blok.includes('.update-token-label {'), 'label Pengaturan diaudit');
assert.ok(blok.includes('min-height: 48px;\n  padding: 12px 14px;'), 'kolom Pengaturan 48px');
assert.ok(android.includes('private fun rapikanKolomForm'), 'standar kolom Android');
assert.ok(android.includes('e.minHeight = dp(52)'), 'kolom Android 52dp');
assert.ok(android.includes('e.setPadding(dp(16), dp(12), dp(16), dp(12))'), 'padding Android lega');
assert.ok((android.match(/rapikanKolomForm\(/g) || []).length >= 6, 'kolom Android memakai standar');
assert.ok(!android.includes('Spinner'), 'Android tanpa dropdown Spinner');
console.log('jarak-form.test.js lulus');
