// Lebar halaman penuh (1.0.77): katalog Aplikasi mengisi lebar
// area utama, halaman daftar sempit dipusatkan.
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'styles.css'), 'utf8');
const blok = css.slice(css.indexOf('Lebar halaman penuh (1.0.77)'));
assert.ok(blok.length > 100, 'blok lebar halaman ada');
assert.ok(/#view-plugin \.page-body \{ max-width: none; width: 100%; \}/.test(blok), 'katalog mengisi lebar');
assert.ok(/@media \(min-width: 1600px\) \{\s*\.aplikasi-grid \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/.test(blok), 'tiga kolom lebar 1600 ke atas');
assert.ok(/\.aplikasi-grid \{\s*display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/.test(css), 'dua kolom di bawahnya');
assert.ok(/@media \(max-width: 900px\) \{ \.aplikasi-grid \{ grid-template-columns: 1fr; \} \}/.test(css), 'satu kolom sempit');
assert.ok(/#view-provider \.page-body, #view-skill \.page-body,\s*#view-pengaturan \.page-body \{\s*width: 100%; margin-left: auto; margin-right: auto;/.test(blok), 'daftar sempit dipusatkan');
assert.ok(/relay-bangun \* \{\s*box-shadow: none !important;/.test(blok), 'bayangan panel tersembunyi hilang');
console.log('lebar-halaman.test.js lulus');
