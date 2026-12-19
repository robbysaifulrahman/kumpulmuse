'use strict';
/*
 * Uji pengiriman paralel per agent (1.0.64).
 *
 * Robby melaporkan tombol Kirim chat pribadi Elsa tidak
 * bisa dipencet selagi agent lain menjawab, padahal beda
 * mesin. Uji ini membuktikan dua agent menjawab bersamaan,
 * kirim ke agent ketiga tetap jalan, agent yang sama antre
 * berurutan, dan pesan yang sama tidak diterima dua kali.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const AntreanAgent = require('../src/renderer/antrean-agent');

const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const antrean = AntreanAgent.buatAntrean();
  const urutan = [];

  /* Dua agent menjawab bersamaan, agent ketiga tetap jalan
   * tanpa menunggu keduanya selesai. */
  const pepper = antrean.jalan(1, async () => {
    urutan.push('pepper mulai');
    await tunggu(150);
    urutan.push('pepper selesai');
    return 'pepper';
  }, { sidik: 'pribadi:halo pepper' });
  const mate = antrean.jalan(2, async () => {
    urutan.push('mate mulai');
    await tunggu(150);
    urutan.push('mate selesai');
    return 'mate';
  }, { sidik: 'pribadi:halo mate' });
  await tunggu(10);
  assert.ok(antrean.sibuk(1) && antrean.sibuk(2), 'dua agent sibuk bersamaan');
  assert.ok(!antrean.sibuk(3), 'agent ketiga tidak ikut terkunci');
  const elsa = antrean.jalan(3, async () => {
    urutan.push('elsa mulai');
    await tunggu(5);
    urutan.push('elsa selesai');
    return 'elsa';
  }, { sidik: 'pribadi:halo elsa' });
  assert.strictEqual(await elsa, 'elsa', 'kirim ke agent ketiga jalan selagi dua agent menjawab');
  assert.ok(
    urutan.includes('elsa selesai') && !urutan.includes('pepper selesai'),
    'Elsa selesai sebelum Pepper, tidak menunggu giliran global'
  );

  /* Pesan yang sama untuk agent yang sama ditolak selama
   * pesan pertama masih berjalan. Pesan berbeda diterima
   * dan antre berurutan di belakangnya. */
  assert.strictEqual(
    antrean.jalan(1, async () => 'dobel', { sidik: 'pribadi:halo pepper' }),
    null,
    'pesan yang sama ke agent yang sama tidak diterima dua kali'
  );
  let antreTerlihat = 0;
  const pepperKedua = antrean.jalan(1, async () => {
    urutan.push('pepper kedua mulai');
    return 'pepper kedua';
  }, {
    sidik: 'pribadi:pesan berikutnya',
    onAntre: () => { antreTerlihat += 1; }
  });
  assert.ok(pepperKedua, 'pesan berbeda ke agent yang sama tetap diterima');
  assert.strictEqual(antreTerlihat, 1, 'status antre agent yang sama terlihat');
  assert.strictEqual(await pepper, 'pepper');
  assert.strictEqual(await mate, 'mate');
  assert.strictEqual(await pepperKedua, 'pepper kedua');
  assert.ok(
    urutan.indexOf('pepper kedua mulai') > urutan.indexOf('pepper selesai'),
    'agent yang sama berjalan berurutan, urutan pesan terjaga'
  );
  assert.ok(!antrean.sibuk(1) && !antrean.sibuk(2) && !antrean.sibuk(3),
    'semua agent bebas sesudah tugas selesai');

  /* Kegagalan satu agent tidak mengunci agent lain dan
   * tidak merusak antrean agent itu sendiri. */
  const gagal = antrean.jalan(1, async () => { throw new Error('gagal'); });
  const sesudahGagal = antrean.jalan(1, async () => 'jalan lagi');
  const agentLain = antrean.jalan(2, async () => 'tetap jalan');
  await assert.rejects(gagal, /gagal/);
  assert.strictEqual(await sesudahGagal, 'jalan lagi');
  assert.strictEqual(await agentLain, 'tetap jalan');

  /* Pemasangan di renderer: pengunci global lama hilang,
   * chat pribadi dan grup berjalan lewat antrean per agent,
   * tombol Kirim hanya mati bila kolom kosong atau pesan
   * yang sama sedang dikirim ke agent tujuan yang sama. */
  const akar = path.join(__dirname, '..');
  const appJs = fs.readFileSync(path.join(akar, 'src/renderer/app.js'), 'utf8');
  const html = fs.readFileSync(path.join(akar, 'src/renderer/index.html'), 'utf8');
  assert.ok(html.includes('<script src="antrean-agent.js"></script>'),
    'index.html memuat modul antrean per agent');
  assert.ok(!appJs.includes('let relayBusy') && !appJs.includes('let privateBusy'),
    'pengunci global relayBusy dan privateBusy sudah hilang');
  assert.ok(appJs.includes('AntreanAgent.buatAntrean()'),
    'renderer memakai antrean per agent');
  assert.ok(appJs.includes('jalanPerAgent(m,'),
    'pengiriman berjalan lewat antrean agent tujuan');
  assert.ok(appJs.includes('statusMenungguAgent'),
    'status menunggu tampil per agent pada kartunya');
  assert.ok(appJs.includes('segarkanTombolKirim'),
    'keadaan tombol Kirim dihitung dari kolom dan pesan yang sama');

  console.log('antrean-agent.test.js lulus');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
