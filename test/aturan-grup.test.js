'use strict';
/* Uji aturan jawab grup, hemat kuota, dan panggilan
 * berantai koordinator (1.0.78, 1.0.80). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Aturan = require('../src/renderer/aturan-grup');

const members = [
  { id: 1, name: 'Mate', role: 'Koordinator' },
  { id: 2, name: 'Pepper', role: 'Riset dan strategi' },
  { id: 3, name: 'Ciora', role: 'Penulis dan konten' },
  { id: 4, name: 'Nexa', role: 'Visual dan produksi' },
  { id: 5, name: 'Elsa', role: 'QC / tukang cek' },
  { id: 6, name: 'Ziggy', role: 'Anggota' }
];

/* Bawaan hemat kuota. */
assert.deepStrictEqual(Aturan.normalisasi(null), {
  tanpaMention: 'koordinator', diskusi: 'manual', konteks: 'ringkas', peranKetat: true
});

/* @Nama hanya agent itu, agent lain diam total. */
let sasaran = Aturan.sasaranJawab('@Pepper riset produk ini', members, null);
assert.strictEqual(sasaran.jenis, 'mention');
assert.deepStrictEqual(sasaran.members.map((m) => m.name), ['Pepper']);
sasaran = Aturan.sasaranJawab('@Ciora @Elsa cek naskah ini', members, null);
assert.deepStrictEqual(sasaran.members.map((m) => m.name), ['Ciora', 'Elsa']);

/* Tanpa @ hanya koordinator Mate. */
sasaran = Aturan.sasaranJawab('halo semua, lanjutkan rencana kemarin', members, null);
assert.strictEqual(sasaran.jenis, 'koordinator');
assert.deepStrictEqual(sasaran.members.map((m) => m.name), ['Mate']);
sasaran = Aturan.sasaranJawab('halo semua', members, { tanpaMention: 'semua' });
assert.strictEqual(sasaran.members.length, 6, 'pengaturan semua tetap bisa dipilih Bos');

/* Diskusi manual peserta pilihan Bos. */
sasaran = Aturan.sasaranJawab('Diskusi: produk mana yang dikunci @Pepper @Ciora', members, null);
assert.strictEqual(sasaran.jenis, 'diskusi');
assert.deepStrictEqual(sasaran.members.map((m) => m.name), ['Pepper', 'Ciora']);
assert.strictEqual(sasaran.topik, 'produk mana yang dikunci');
assert.strictEqual(Aturan.perintahDiskusi('ayo diskusi nanti', members), null,
  'kata diskusi di tengah kalimat bukan perintah diskusi');

/* Panggilan berantai (1.0.80): Bos @mate panggil elsa,
 * balasan Mate menyebut @Elsa memicu relay ke Elsa saja. */
let panggilan = Aturan.rencanaPanggilan({
  pengirim: members[0],
  teks: '@Elsa, dipanggil Bos. Silakan masuk, peranmu QA di tim ini.',
  members, terlibatIds: [1], jumlahDipanggil: 0, awal: true
});
assert.deepStrictEqual(panggilan.map((m) => m.name), ['Elsa'],
  'balasan koordinator memanggil Elsa, agent lain diam');
/* Agent bukan koordinator tidak melahirkan rantai awal. */
panggilan = Aturan.rencanaPanggilan({
  pengirim: members[4], teks: '@Pepper tolong riset ini',
  members, terlibatIds: [5], jumlahDipanggil: 0, awal: true
});
assert.deepStrictEqual(panggilan.map((m) => m.name), ['Pepper'],
  'agent mana pun bisa melahirkan rantai');
/* Agent yang dipanggil boleh memanggil satu berikutnya. */
panggilan = Aturan.rencanaPanggilan({
  pengirim: members[4], teks: 'Siap Bos. @Pepper, bahan risetnya kutunggu.',
  members, terlibatIds: [1, 5], jumlahDipanggil: 1, awal: false
});
assert.deepStrictEqual(panggilan.map((m) => m.name), ['Pepper']);
/* Batas dua agent yang dipanggil, rantai berhenti. */
panggilan = Aturan.rencanaPanggilan({
  pengirim: members[1], teks: '@Ziggy lanjutkan ya',
  members, terlibatIds: [1, 5, 2], jumlahDipanggil: 6, awal: false
});
assert.deepStrictEqual(panggilan, [], 'batas enam panggilan');
/* Agent yang sudah terlibat tidak dipanggil lagi. */
panggilan = Aturan.rencanaPanggilan({
  pengirim: members[4], teks: '@Mate sudah kujawab Bos',
  members, terlibatIds: [1, 5], jumlahDipanggil: 1, awal: false
});
assert.deepStrictEqual(panggilan.map((m) => m.name), ['Mate'],
  'lempar balik ke koordinator jalan');
/* Koordinator menyebut dua agent, keduanya dipanggil. */
panggilan = Aturan.rencanaPanggilan({
  pengirim: members[0], teks: '@Elsa @Pepper, Bos memanggil kalian.',
  members, terlibatIds: [1], jumlahDipanggil: 0, awal: true
});
assert.deepStrictEqual(panggilan.map((m) => m.name), ['Pepper', 'Elsa']);
/* Rantai lempar tugas Mate ke Ciora ke Mate ke Ciora. */
{
  const riwayat = [];
  const langkah = [
    [members[0], '@Ciora, naskah RoyDaily itu tugasmu.'],
    [members[2], 'Siap. @Mate, bahan mokondo savage v2 ambil dulu ya.'],
    [members[0], 'Bahan siap. @Ciora, lanjut tulis naskahnya.']
  ];
  const urutan = [];
  langkah.forEach(([dari, teks], i) => {
    const sasaran = Aturan.rencanaPanggilan({
      pengirim: dari, teks, members, riwayatPanggilan: riwayat, jumlahDipanggil: i
    });
    assert.strictEqual(sasaran.length, 1, 'langkah rantai ' + i + ' satu sasaran');
    urutan.push(sasaran[0].name);
    riwayat.push(dari.id + '>' + sasaran[0].id + ':' + teks.toLowerCase());
  });
  assert.deepStrictEqual(urutan, ['Ciora', 'Mate', 'Ciora'],
    'lempar tugas bolak balik jalan, agent lain diam');
  /* Isi sama persis tidak diulang. */
  assert.deepStrictEqual(Aturan.rencanaPanggilan({
    pengirim: members[0], teks: langkah[2][1], members,
    riwayatPanggilan: riwayat, jumlahDipanggil: 3
  }), [], 'pasangan dan isi sama tidak berputar');
}
/* Konteks panggilan Bos ikut ke agent yang dipanggil. */
const teksPanggilan = Aturan.teksPanggilan({
  pesanBos: '@mate, panggil agent elsa dong',
  pengirim: members[0],
  teksBalasan: '@Elsa, dipanggil Bos. Silakan masuk.'
});
assert.ok(teksPanggilan.includes('Bos menulis di grup: @mate, panggil agent elsa dong'));
assert.ok(teksPanggilan.includes('Mate memanggilmu di grup'));
assert.ok(teksPanggilan.includes('Jawab panggilan ini langsung di grup'));
assert.ok(Aturan.instruksiPeran(members[0], null).includes('tulis @Nama di balasanmu'),
  'koordinator tahu cara memanggil agent lain');

/* Peran tetap tiap agent. */
assert.ok(Aturan.peranAgent(members[1]).includes('riset'));
assert.ok(Aturan.peranAgent(members[2]).includes('penulis'));
assert.ok(Aturan.peranAgent(members[3]).includes('visual'));
assert.ok(Aturan.peranAgent(members[4]).includes('pemeriksa'));
assert.ok(Aturan.peranAgent(members[0]).includes('koordinator'));
assert.ok(Aturan.peranAgent(members[5]).includes('cadangan'));
const instruksi = Aturan.instruksiPeran(members[1], null);
assert.ok(instruksi.includes('di luar peranmu'), 'pertanyaan luar peran diteruskan');
assert.ok(instruksi.includes('Tugas, Hasil, Hambatan, Langkah berikutnya'),
  'laporan format tetap');
assert.strictEqual(Aturan.instruksiPeran(members[1], { peranKetat: false }), '');

/* Konteks ringkas relevan saja, bukan seluruh riwayat. */
const teks = Aturan.teksUntukAgent('Pesan Bos', members[1], null, {
  topik: 'Konten produk TikTok',
  pesanBosTerakhir: 'x'.repeat(600),
  tugasAktif: 'Riset HONAGA'
});
assert.ok(teks.includes('[Konteks ringkas]'));
assert.ok(teks.includes('Tugas aktifmu: Riset HONAGA'));
assert.ok(teks.length < 1100, 'konteks ringkas memotong riwayat panjang');
const penuh = Aturan.teksUntukAgent('Pesan Bos', members[1],
  { konteks: 'penuh', peranKetat: false }, { topik: 'X' });
assert.strictEqual(penuh, 'Pesan Bos');

/* Sambungan UI terkunci di sumber. */
const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'app.js'), 'utf8');
assert.ok(app.includes('AturanGrup.sasaranJawab'), 'sasaran jawab memakai aturan grup');
assert.ok(app.includes('promptDiskusi'), 'tombol Diskusi membuka pilihan peserta');
assert.ok(app.includes('diskusiManual'), 'ronde diskusi hanya manual secara bawaan');
assert.ok(app.includes('teksUntukSasaran'), 'konteks ringkas per agent');
assert.ok(app.includes('jalankanPanggilanKoordinator'),
  'mention balasan koordinator memicu relay panggilan');
assert.ok(app.includes('AturanGrup.rencanaPanggilan'),
  'rencana panggilan memakai aturan grup');
assert.ok(app.includes('dua @Nama keduanya menjawab'),
  'petunjuk composer menyebut dua mention');
const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'index.html'), 'utf8');
assert.ok(html.includes('id="btn-diskusi"'), 'tombol Diskusi di composer grup');
assert.ok(html.includes('Aturan jawab grup'), 'pengaturan Aturan jawab grup');
assert.ok(html.includes('src="aturan-grup.js"'), 'modul aturan grup dimuat');

console.log('aturan-grup.test.js lulus');
