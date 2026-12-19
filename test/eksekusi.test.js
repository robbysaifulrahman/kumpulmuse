'use strict';
/* Uji eksekusi tugas agent (1.0.78) ujung ke ujung dengan
 * agent tiruan: tugas dibagi, folder tugas disiapkan, agent
 * menulis berkas hasil lewat tool Berkas lokal sungguhan,
 * berkas dipanen, kartu menunggu persetujuan, revisi, selesai. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Kanban = require('../src/renderer/kanban');
const Eksekusi = require('../src/renderer/eksekusi');
const PluginMcp = require('../src/renderer/plugin-mcp');
const FolderKerja = require('../src/folder-kerja');
const { ManajerPlugin } = require('../src/mcp-klien');

const members = [
  { id: 1, name: 'Mate', role: 'Koordinator', pluginIds: [] },
  { id: 2, name: 'Pepper', role: 'Riset dan strategi', pluginIds: [] },
  { id: 3, name: 'Elsa', role: 'QC / tukang cek', pluginIds: [] }
];

(async () => {
  /* Tugas Bos di grup dan pembagian koordinator. */
  assert.deepStrictEqual(
    Eksekusi.parseTugasBos('Tugas: Riset bahan kampanye @Pepper', members)
      .map((t) => [t.memberId, t.judul]),
    [[2, 'Riset bahan kampanye']]);
  assert.deepStrictEqual(
    Eksekusi.parseTugasBos('@Pepper kerjakan brief visual', members), [],
    'mention tanpa bentuk Tugas: tidak jadi kartu');
  assert.deepStrictEqual(Eksekusi.parseTugasBos('Tugas: riset tanpa sasaran', members), [],
    'Tugas: tanpa mention agent tidak jadi kartu acak');
  assert.deepStrictEqual(Eksekusi.parseTugasBos('Halo semua, apa kabar?', members), []);
  const pembagian = Kanban.parsePembagian(
    'Pembagian tugas:\n- Pepper: riset bahan\n- Elsa: periksa hasil',
    members, members[0]);
  assert.strictEqual(pembagian.length, 2, 'pembagian koordinator terbaca');

  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'kumpulmuse-eksekusi-'));
  const tasks = [];
  const tugas = Kanban.normalisasiTugas({
    id: 1, judul: 'Riset bahan kampanye', deskripsi: 'Susun bahan dan tulis hasilnya.',
    memberId: 2, pemeriksaId: 3, kolom: 'belum', sumber: 'tugas bos grup', groupId: 1
  }, members, [], []);
  tasks.push(tugas);

  /* Folder tugas dan lampiran awal. */
  const siap = FolderKerja.siapkanFolderTugas({
    userData, folderKerjaTim: '', tugasId: tugas.id, judul: tugas.judul,
    lampiran: [{
      name: 'brief.md', mime: 'text/markdown',
      dataUrl: 'data:text/markdown;base64,' + Buffer.from('# Brief\nBahan awal.').toString('base64')
    }]
  });
  assert.strictEqual(siap.folderTim, path.join(userData, 'tugas'), 'bawaan folder data bagian tugas');
  assert.strictEqual(siap.relatif, 'tugas-1-riset-bahan-kampanye');
  assert.deepStrictEqual(siap.lampiranTersimpan, ['brief.md']);
  assert.ok(fs.existsSync(path.join(siap.folderTugas, 'lampiran-awal', 'brief.md')));
  tugas.folderRelatif = siap.relatif;
  tugas.berkasAwal = siap.berkasAwal;
  tugas.kolom = 'dikerjakan';
  tugas.kemajuan = 10;

  /* Perintah kerja memuat tugas, peran, folder, tool, laporan. */
  const perintah = Eksekusi.perintahKerja({
    tugas, member: members[1], relatif: siap.relatif, pluginNames: ['Berkas lokal']
  });
  assert.ok(perintah.includes('Riset dan strategi'), 'peran masuk perintah');
  assert.ok(perintah.includes(siap.relatif + '/hasil.md'), 'folder tugas masuk perintah');
  assert.ok(perintah.includes('tulis_berkas'), 'tool masuk perintah');
  assert.ok(perintah.includes('Langkah berikutnya: menunggu persetujuan Bos'), 'format laporan masuk');
  assert.strictEqual(
    Eksekusi.jalurToolDalamTugas(siap.relatif, siap.relatif + '/hasil.md'), true);
  assert.strictEqual(
    Eksekusi.jalurToolDalamTugas(siap.relatif, 'tugas-lain/hasil.md'), false);
  assert.strictEqual(
    Eksekusi.jalurToolDalamTugas(siap.relatif, siap.relatif + '/../keluar.md'), false);

  /* Plugin Berkas lokal terhubung ke folder kerja tim. */
  const plugin = Object.assign(
    { id: 1, tools: [], status: 'mati' },
    PluginMcp.pluginDariKatalog(PluginMcp.katalogById('berkas-lokal')),
    { folder: siap.folderTim });
  members[1].pluginIds.push(plugin.id);
  const manajer = new ManajerPlugin({
    scriptBerkas: path.join(__dirname, '..', 'src', 'mcp-berkas.js')
  });
  try {
    const sambung = await manajer.hubungkan(plugin, {});
    plugin.tools = sambung.tools;
    plugin.status = 'terhubung';
    assert.ok(plugin.tools.some((t) => t.name === 'tulis_berkas'));
    assert.ok(PluginMcp.cariToolBerizin(members[1], [plugin], 'Berkas lokal', 'tulis_berkas').tool,
      'agent bertugas berizin memakai Berkas lokal');

    /* Agent tiruan membaca lampiran lalu menulis berkas hasil. */
    const baca = await manajer.panggil(plugin, {}, 'baca_berkas', {
      path: siap.relatif + '/lampiran-awal/brief.md'
    });
    assert.ok(PluginMcp.hasilToolTeks(baca.hasil).includes('Bahan awal'));
    Eksekusi.tambahLogTugas(tugas, 'Tool baca_berkas oleh Pepper: berhasil');
    tugas.kemajuan = 60;
    const tulis = await manajer.panggil(plugin, {}, 'tulis_berkas', {
      path: siap.relatif + '/hasil.md',
      isi: '# Hasil riset\nBahan kampanye siap dipakai.\n'
    });
    assert.ok(!tulis.hasil.isError, 'tulis berkas hasil berhasil');
    Eksekusi.tambahLogTugas(tugas, 'Tool tulis_berkas oleh Pepper: berhasil');

    /* Laporan akhir memindahkan kartu, berkas hasil dipanen. */
    const laporan = Kanban.parseLaporan(
      'Tugas: Riset bahan kampanye\n' +
      'Hasil: berkas hasil.md tertulis. Kemajuan 100%.\n' +
      'Hambatan: tidak ada\n' +
      'Langkah berikutnya: menunggu persetujuan Bos');
    assert.strictEqual(Eksekusi.laporanSelesai(laporan), true);
    Kanban.terapkanLaporan(tasks, 2, laporan);
    assert.strictEqual(tasks[0].kolom, 'menunggu', 'kartu menunggu persetujuan');
    const panen = FolderKerja.panenFolderTugas({
      userData, folderKerjaTim: '', relatif: siap.relatif, berkasAwal: tugas.berkasAwal
    });
    assert.deepStrictEqual(panen.hasil.map((b) => b.nama), ['hasil.md'],
      'lampiran awal tidak dihitung berkas hasil');
    assert.ok(panen.hasil[0].lampiran.dataUrl.startsWith('data:text/markdown;base64,'),
      'berkas hasil jadi lampiran chat');
    assert.ok(panen.hasil[0].lampiran.cuplikan.includes('Hasil riset'));
    tugas.berkasHasil = panen.hasil.map((b) => ({
      nama: b.nama, relatif: b.relatif, ukuran: b.ukuran, mime: b.mime, diubahAt: b.diubahAt
    }));
    assert.strictEqual(tugas.logEksekusi.length, 2, 'log tool tercatat di kartu');

    /* Pemeriksaan Elsa dan revisi Bos mengerjakan ulang. */
    const perintahPeriksa = Eksekusi.perintahPeriksa({
      tugas, member: members[2], relatif: siap.relatif, berkas: tugas.berkasHasil
    });
    assert.ok(perintahPeriksa.includes('hasil.md'), 'pemeriksa menerima daftar berkas');
    assert.strictEqual(Eksekusi.pemeriksaanLolos(
      Kanban.parseLaporan('Tugas: Riset bahan kampanye\nHasil: pemeriksaan lolos. Kemajuan 100%.\nHambatan: tidak ada\nLangkah berikutnya: menunggu persetujuan Bos')), true);
    const revisi = Kanban.putuskanTugas(tugas, 'revisi', 'Tambah sumbernya.', Date.now());
    Object.assign(tugas, revisi);
    assert.strictEqual(tugas.kolom, 'dikerjakan', 'revisi kembali dikerjakan');
    const siapRevisi = FolderKerja.siapkanFolderTugas({
      userData, folderKerjaTim: '', tugasId: tugas.id, judul: tugas.judul, lampiran: []
    });
    tugas.berkasAwal = siapRevisi.berkasAwal;
    await manajer.panggil(plugin, {}, 'tulis_berkas', {
      path: siap.relatif + '/hasil.md',
      isi: '# Hasil riset revisi\nBahan kampanye siap dipakai.\nSumber: brief awal tim.\n'
    });
    const panenRevisi = FolderKerja.panenFolderTugas({
      userData, folderKerjaTim: '', relatif: siap.relatif, berkasAwal: tugas.berkasAwal
    });
    assert.deepStrictEqual(panenRevisi.hasil.map((b) => b.nama), ['hasil.md'],
      'berkas revisi yang berubah terpanen lagi');
    tugas.kolom = 'menunggu';
    const selesai = Kanban.putuskanTugas(tugas, 'setujui', 'Bagus.', Date.now());
    assert.strictEqual(selesai.kolom, 'selesai');
    assert.strictEqual(selesai.kemajuan, 100);
  } finally {
    manajer.putuskanSemua();
  }

  /* Hambatan jujur dan tombol perbaikannya. */
  assert.strictEqual(Eksekusi.klasifikasiHambatan('Pepper belum login di muse.ai').jenis, 'login');
  assert.strictEqual(Eksekusi.klasifikasiHambatan('Plugin Berkas lokal belum terhubung').jenis, 'plugin');
  assert.strictEqual(Eksekusi.klasifikasiHambatan('Tool tulis_berkas ditolak Bos').jenis, 'ditolak');

  /* Sambungan UI dan pemicu eksekusi terkunci di sumber. */
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'index.html'), 'utf8');
  assert.ok(html.includes('Folder kerja tim'), 'Pengaturan folder kerja tim tampil');
  assert.ok(html.includes('eksekusi.js'), 'modul eksekusi dimuat');
  assert.ok(app.includes('jalankanEksekusiTugas(t.id'), 'pembagian dan tugas grup mengeksekusi');
  assert.ok(app.includes('pastikanPluginBerkas'), 'Berkas lokal terhubung otomatis');
  assert.ok(app.includes('panenHasilEksekusi'), 'berkas hasil dipanen');
  assert.ok(app.includes('bukaTabBerkasTugas'), 'tab Berkas berisi berkas hasil');
  assert.ok(app.includes("jenis: 'revisi'"), 'revisi mengirim perintah kerja ulang');
  assert.ok(app.includes('data-tugas-jalankan'), 'kartu punya tombol Jalankan');

  fs.rmSync(userData, { recursive: true, force: true });
  console.log('Uji eksekusi tugas agent lulus.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
