'use strict';
/* Tombol Tambah tugas Kanban (1.0.86). Panel akun tersembunyi
 * yang dibangunkan relay menempel di tepi kanan, webview di
 * dalamnya memakai pointer-events auto dan menelan klik tombol
 * di bawahnya. Aturan penutup memastikan seluruh isi panel
 * tidak menerima klik saat panel tidak terbuka. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const css = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
assert.ok(html.includes('id="btn-tugas-tambah"'), 'tombol Tambah tugas ada di Kanban');
assert.ok(appJs.includes("tombolTugasTambah.addEventListener('click', () => promptTugas(null))"),
  'klik Tambah tugas membuka form promptTugas');
assert.ok(/body:not\(\.panel-agen\) #view-akun\.hidden,\s*body:not\(\.panel-agen\) #view-akun\.hidden \* \{\s*pointer-events: none !important;/.test(css),
  'panel akun tersembunyi dan seluruh isinya tidak menelan klik');
const iAturan = css.indexOf('body:not(.panel-agen) #view-akun.hidden,');
const iWebviewAuto = css.indexOf('#view-akun.hidden #webview-stack .wv-ubin webview {');
assert.ok(iAturan > iWebviewAuto, 'aturan penutup sesudah aturan webview auto supaya menang');
console.log('kanban-tambah ok');
