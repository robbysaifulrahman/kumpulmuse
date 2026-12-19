'use strict';
/* Uji filter kategori agent 1.0.64. Kategori bisa ditambah,
 * diganti nama, dan dihapus. Agent bisa masuk beberapa
 * kategori. Menghapus kategori tidak menghapus agent. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Agent = require('../src/renderer/agent.js');
const { defaultData } = require('../src/store.js');

const data = defaultData();
assert.deepStrictEqual(
  data.categories.map((k) => k.name),
  ['Media', 'Digital Marketing', 'Visual dan Produksi', 'QC', 'Koordinator'],
  'contoh kategori awal lengkap'
);
assert.deepStrictEqual(
  Agent.saringAgentKategori(data.members, 1).map((m) => m.name),
  ['Nexa', 'Pepper', 'Ziggy'],
  'filter Media menyaring kartu agent'
);
assert.deepStrictEqual(
  Agent.kategoriAgent(data, data.members[1]).map((k) => k.name),
  ['Media', 'Digital Marketing'],
  'satu agent bisa masuk beberapa kategori'
);
assert.strictEqual(Agent.jumlahAgentPerKategori(data)[1], 3, 'jumlah Media terbaca');

const tambah = Agent.tambahKategori(data, '  Komunitas  ');
assert.strictEqual(tambah.ok, true, 'tambah kategori berhasil');
assert.strictEqual(tambah.kategori.name, 'Komunitas', 'nama kategori dirapikan');
assert.strictEqual(Agent.tambahKategori(data, 'komunitas').ok, false, 'kategori dobel ditolak');
assert.strictEqual(Agent.tambahKategori(data, '').ok, false, 'nama kategori wajib');
assert.strictEqual(Agent.tambahKategori(data, 'x'.repeat(41)).ok, false, 'nama kategori maks 40');

const ubah = Agent.ubahKategori(data, tambah.kategori.id, 'Komunitas dan Event');
assert.strictEqual(ubah.ok, true, 'ubah nama kategori berhasil');
assert.strictEqual(Agent.kategoriById(data, tambah.kategori.id).name, 'Komunitas dan Event');
assert.strictEqual(Agent.ubahKategori(data, tambah.kategori.id, 'Media').ok, false, 'ubah ke nama yang sudah ada ditolak');

const agentBaru = Agent.tambahAgent(data, {
  name: 'Sari',
  role: 'Konten dan iklan',
  categoryIds: [1, 2],
  kategoriBaru: ['Affiliate', 'media']
});
assert.strictEqual(agentBaru.ok, true, 'tambah agent berkategori berhasil');
assert.deepStrictEqual(
  Agent.kategoriAgent(data, agentBaru.member).map((k) => k.name),
  ['Media', 'Digital Marketing', 'Affiliate'],
  'kategori baru dari form ikut terpasang tanpa dobel'
);

const ubahAgent = Agent.ubahAgent(data, agentBaru.member.id, {
  name: 'Sari',
  role: 'Konten dan iklan',
  categoryIds: [ubah.kategori.id],
  kategoriBaru: ['Live Shopping']
});
assert.strictEqual(ubahAgent.ok, true, 'ubah kategori agent berhasil');
assert.deepStrictEqual(
  Agent.kategoriAgent(data, ubahAgent.member).map((k) => k.name),
  ['Komunitas dan Event', 'Live Shopping'],
  'centang kategori agent berubah'
);

const jumlahAgent = data.members.length;
const hapus = Agent.hapusKategori(data, ubah.kategori.id);
assert.strictEqual(hapus.ok, true, 'hapus kategori berhasil');
assert.strictEqual(data.members.length, jumlahAgent, 'hapus kategori tidak menghapus agent');
assert.ok(data.members.some((m) => m.id === agentBaru.member.id), 'agent tetap ada sesudah kategori dihapus');
assert.deepStrictEqual(
  Agent.kategoriAgent(data, agentBaru.member).map((k) => k.name),
  ['Live Shopping'],
  'label kategori terhapus lepas dari agent'
);
assert.strictEqual(Agent.hapusKategori(data, ubah.kategori.id).ok, false, 'hapus kategori dua kali ditolak');

const dataLama = {
  members: [
    { id: 1, name: 'Mate', role: 'Koordinator' },
    { id: 2, name: 'Pepper', role: 'Visual & produksi' },
    { id: 3, name: 'Ciora', role: 'Custom · GPT-6 Luna', kind: 'api' }
  ],
  archivedMembers: [{ id: 4, name: 'Elsa', role: 'QC / tukang cek' }]
};
Agent.normalisasiKategori(dataLama);
assert.strictEqual(dataLama.categories.length, 5, 'data lama mendapat contoh kategori');
assert.deepStrictEqual(dataLama.members[0].categoryIds, [5], 'peran koordinator terlabel');
assert.deepStrictEqual(dataLama.members[1].categoryIds, [3], 'peran visual terlabel');
assert.deepStrictEqual(dataLama.members[2].categoryIds, [], 'peran provider tidak dikarang labelnya');
assert.deepStrictEqual(dataLama.archivedMembers[0].categoryIds, [4], 'arsip QC terlabel');

const dataKosong = { categories: [], members: [{ id: 1, name: 'Mate', role: 'Koordinator' }] };
Agent.normalisasiKategori(dataKosong);
assert.deepStrictEqual(dataKosong.categories, [], 'daftar kategori kosong dihormati');
assert.deepStrictEqual(dataKosong.members[0].categoryIds, [], 'label lama yang tidak ada dibersihkan');

const akar = path.join(__dirname, '..');
const appJs = fs.readFileSync(path.join(akar, 'src/renderer/app.js'), 'utf8');
const html = fs.readFileSync(path.join(akar, 'src/renderer/index.html'), 'utf8');
const css = fs.readFileSync(path.join(akar, 'src/renderer/styles.css'), 'utf8');
const mainKt = fs.readFileSync(
  path.join(akar, 'android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt'), 'utf8');
const dataKt = fs.readFileSync(
  path.join(akar, 'android/app/src/main/java/id/kumpulmuse/app/DataLokal.kt'), 'utf8');

assert.ok(html.includes('id="filter-kategori-pil"'), 'Beranda punya pil filter kategori');
assert.ok(html.includes('id="btn-kelola-kategori"'), 'Beranda punya tombol Atur kategori');
assert.ok(html.includes('id="sidebar-filter-kategori"'), 'sidebar punya pilihan filter');
assert.ok(html.includes('id="filter-grup-kategori"'), 'Grup Tim punya pilihan saring anggota tampil');
assert.ok(appJs.includes('agentTampilFilter(state.members)'), 'kartu dan sidebar memakai filter yang sama');
assert.ok(appJs.includes('providerLolosFilter'), 'Provider API ikut tersaring');
assert.ok(appJs.includes('segarkanAnggotaGrupTampil'), 'anggota Grup Tim yang tampil tersaring');
assert.ok(appJs.includes('pemilihKategoriHtml(null, kategoriIsi)'), 'Tambah agent punya pemilih kategori');
assert.ok(appJs.includes('pemilihKategoriHtml(m)'), 'Atur agent punya pemilih kategori');
assert.ok(appJs.includes('categories: kategoriDaftar()'), 'snapshot Android membawa kategori');
assert.ok(appJs.includes('categoryIds: AgentKumpul.idsKategoriValid'), 'snapshot Android membawa kategori agent');
assert.ok(appJs.includes("pesan.aksi === 'kategori-tambah'"), 'desktop menerima tambah kategori dari HP');
assert.ok(css.includes('.filter-kategori-pil'), 'gaya pil filter ada');
assert.ok(css.includes('.kategori-picker'), 'gaya pemilih kategori ada');
assert.ok(mainKt.includes('barisFilterKategori()'), 'Android punya pil filter kategori');
assert.ok(mainKt.includes('dialogKelolaKategori()'), 'Android bisa mengelola kategori');
assert.ok(mainKt.includes('Kategori agent'), 'form agent Android punya pemilih kategori');
assert.ok(mainKt.includes('Anggota tampil'), 'Grup Tim Android punya saring anggota tampil');
assert.ok(dataKt.includes('fun hapusKategori'), 'data lokal Android bisa menghapus kategori');

console.log('kategori.test.js lulus');
