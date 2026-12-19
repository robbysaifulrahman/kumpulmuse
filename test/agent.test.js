'use strict';
/* Uji tambah, ubah, hapus agent 1.0.47, headless tanpa Electron.
 * Fokus Windows dulu: aturan ini yang dipakai desktop Windows,
 * Linux mengikuti kode yang sama, Android punya padanannya. */
const assert = require('assert');
const Agent = require('../src/renderer/agent.js');

function dataAwal() {
  return {
    members: [
      { id: 1, name: 'Mate', role: 'Koordinator', color: '#0e7c86', kind: 'muse', avatar: { wajah: 'kotak-antena', warna: '#0e7c86' } },
      { id: 2, name: 'Nexa', role: 'Riset', color: '#e4572e', kind: 'muse', avatar: { wajah: 'lingkaran-visor', warna: '#e4572e' } }
    ],
    archivedMembers: [],
    groups: [{ id: 1, name: 'Grup Tim', memberIds: [1, 2] }],
    privateChats: { 2: [{ dari: 'bos', isi: 'halo' }] },
    calibrations: { 2: { ok: true } },
    skills: [{ id: 1, nama: 'Riset', memberIds: [1, 2] }],
    projects: [{ id: 1, nama: 'Proyek lama', memberId: 2 }],
    sessions: [{ id: 1, memberId: 2 }],
    reports: [{ id: 1, memberId: 2, isi: 'Laporan lama' }]
  };
}

const data = dataAwal();
const tambah = Agent.tambahAgent(data, {
  name: '  Bima  ', role: 'Data', avatar: { wajah: 'berlian-bintang', warna: '#3e7cb1' }
}, { slot: 3, hubSlug: 'bima' });
assert.strictEqual(tambah.ok, true, 'tambah agent berhasil');
assert.strictEqual(tambah.member.name, 'Bima', 'nama dirapikan');
assert.strictEqual(tambah.member.id, 3, 'id berikutnya');
assert.strictEqual(tambah.member.slot, 3, 'slot tersimpan');
assert.ok(data.groups[0].memberIds.includes(3), 'agent baru masuk Grup Tim');

assert.strictEqual(Agent.tambahAgent(data, { name: '' }).ok, false, 'nama wajib');
assert.strictEqual(Agent.tambahAgent(data, { name: 'x'.repeat(41) }).ok, false, 'nama maks 40');
assert.strictEqual(Agent.tambahAgent(data, { name: 'Sari', role: 'y'.repeat(61) }).ok, false, 'peran maks 60');

const ubah = Agent.ubahAgent(data, 3, {
  name: 'Bima Baru', role: 'Analisis', avatar: { wajah: 'kapsul-bintang', warna: '#c73e3a' }
});
assert.strictEqual(ubah.ok, true, 'ubah agent berhasil');
assert.strictEqual(ubah.member.avatar.wajah, 'kapsul-bintang', 'avatar berubah');
assert.strictEqual(Agent.ubahAgent(data, 99, { name: 'X' }).ok, false, 'agent tidak ditemukan ditolak');

const hapus = Agent.hapusAgent(data, 2, 1700000000000);
assert.strictEqual(hapus.ok, true, 'hapus agent berhasil');
assert.ok(!data.members.some((m) => m.id === 2), 'agent hilang dari daftar aktif');
assert.ok(!data.groups[0].memberIds.includes(2), 'agent hilang dari grup');
assert.strictEqual(data.privateChats['2'], undefined, 'chat pribadi ikut hilang');
assert.strictEqual(data.calibrations['2'], undefined, 'kalibrasi ikut hilang');
assert.ok(!data.skills[0].memberIds.includes(2), 'agent hilang dari pemakai skill');
assert.strictEqual(Agent.anggotaRiwayat(data, 2).name, 'Nexa', 'riwayat tetap menyebut nama lama');
assert.strictEqual(data.projects[0].namaAgent, 'Nexa', 'proyek lama dicap nama agent');
assert.strictEqual(data.reports[0].nama, 'Nexa', 'laporan lama dicap nama agent');
assert.strictEqual(Agent.hapusAgent(data, 2).ok, false, 'hapus dua kali ditolak');

const sesudahHapus = Agent.tambahAgent(data, { name: 'Tania', role: 'Desain' });
assert.strictEqual(sesudahHapus.member.id, 4, 'id agent terhapus tidak dipakai ulang');

const penuhData = dataAwal();
for (let i = penuhData.members.length; i < Agent.MAKS_ANGGOTA; i += 1) {
  const r = Agent.tambahAgent(penuhData, { name: 'Agent ' + i });
  assert.strictEqual(r.ok, true, 'isi sampai batas ' + i);
}
assert.strictEqual(Agent.penuh(penuhData), true, 'penuh pada 10 agent');
const tolak = Agent.tambahAgent(penuhData, { name: 'Satu Lagi' });
assert.strictEqual(tolak.ok, false, 'agent ke-11 ditolak');
assert.ok(tolak.galat.includes('10 dari 10'), 'pesan penuh menyebut 10 dari 10');

console.log('agent.test.js lulus');
