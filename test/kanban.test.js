'use strict';
/* Uji kanban board dan sesi otomatis agent (1.0.66): CRUD
 * tugas, pindah kolom, laporan agent, pembagian koordinator,
 * usulan sesi, pengingat, snapshot. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Kanban = require('../src/renderer/kanban');
const Sesi = require('../src/renderer/sesi');

const members = [
  { id: 1, name: 'Mate', role: 'Koordinator' },
  { id: 2, name: 'Pepper', role: 'Visual & produksi' },
  { id: 3, name: 'Ciora', role: 'Penulis dan konten' },
  { id: 4, name: 'Elsa', role: 'QC / tukang cek' }
];
const categories = [{ id: 1, name: 'Media' }, { id: 2, name: 'QC' }];
const projects = [{ id: 9, nama: 'Kampanye Sambel' }];

/* Normalisasi dan validasi tugas. */
const tugas = Kanban.normalisasiTugas({
  id: 5, judul: '  Riset bahan  ', memberId: 2, kolom: 'dikerjakan',
  tenggat: '2026-12-20', kemajuan: 140, kategoriId: 1, projectId: 9,
  dibuatAt: 100, diubahAt: 200
}, members, categories, projects);
assert.strictEqual(tugas.judul, 'Riset bahan');
assert.strictEqual(tugas.kemajuan, 100, 'kemajuan dibatasi 100');
assert.strictEqual(tugas.kategoriId, 1);
assert.strictEqual(tugas.projectId, 9);
const rusak = Kanban.normalisasiTugas(
  { id: 6, judul: '', memberId: 99, kolom: 'aneh', tenggat: '20-12-2026', kategoriId: 99, projectId: 99 },
  members, categories, projects);
assert.strictEqual(rusak.judul, 'Tugas tanpa judul');
assert.strictEqual(rusak.memberId, null, 'penanggung jawab tak dikenal jadi null');
assert.strictEqual(rusak.kolom, 'belum');
assert.strictEqual(rusak.tenggat, '');
assert.strictEqual(rusak.kategoriId, null);
assert.strictEqual(rusak.projectId, null);
assert.strictEqual(Kanban.validasiTugas({ judul: '' }).ok, false, 'judul wajib');
assert.strictEqual(
  Kanban.validasiTugas({ judul: 'X', kolom: 'terhambat', hambatan: '' }).ok, false,
  'terhambat wajib catatan hambatan');
assert.strictEqual(
  Kanban.validasiTugas({ judul: 'X', kolom: 'terhambat', hambatan: 'Menunggu berkas.' }).ok, true);
assert.strictEqual(
  Kanban.validasiTugas({ judul: 'X', tenggat: '2026-02-30' }).ok, false,
  'tenggat kalender yang tidak ada tertolak');

/* CRUD dan pindah kolom, pola yang sama dengan seret kartu
 * desktop dan tombol pindah kolom Android. */
const tasks = [];
tasks.push(Kanban.normalisasiTugas(
  { id: Kanban.idBerikut(tasks), judul: 'Riset bahan', memberId: 2, kolom: 'belum' },
  members, categories, projects));
tasks.push(Kanban.normalisasiTugas(
  { id: Kanban.idBerikut(tasks), judul: 'Tulis caption', memberId: 3, kolom: 'dikerjakan', kemajuan: 30 },
  members, categories, projects));
assert.strictEqual(tasks.length, 2, 'tambah tugas');
let hasil = Kanban.pindahKolom(tasks[0], 'dikerjakan', '', 1000);
assert.strictEqual(hasil.ok, true);
tasks[0] = hasil.tugas;
assert.strictEqual(tasks[0].kolom, 'dikerjakan', 'seret ke Sedang dikerjakan');
hasil = Kanban.pindahKolom(tasks[0], 'terhambat', '', 1001);
assert.strictEqual(hasil.ok, false, 'terhambat tanpa catatan ditolak');
hasil = Kanban.pindahKolom(tasks[0], 'terhambat', 'Berkas brief belum masuk.', 1002);
assert.strictEqual(hasil.ok, true);
tasks[0] = hasil.tugas;
assert.strictEqual(tasks[0].hambatan, 'Berkas brief belum masuk.');
hasil = Kanban.pindahKolom(tasks[0], 'selesai', '', 1003);
tasks[0] = hasil.tugas;
assert.strictEqual(tasks[0].kemajuan, 100, 'selesai mengunci kemajuan 100');
assert.strictEqual(tasks[0].selesaiAt, 1003);
const perKolom = Kanban.tugasPerKolom(tasks);
assert.deepStrictEqual(perKolom.map((k) => k.label),
  ['Belum mulai', 'Sedang dikerjakan', 'Menunggu persetujuan', 'Terhambat', 'Selesai']);
assert.strictEqual(perKolom[4].tugas.length, 1);
assert.deepStrictEqual(Kanban.ringkasanTugas(tasks),
  { total: 2, belum: 0, dikerjakan: 1, menunggu: 0, terhambat: 0, selesai: 1 });

/* Keputusan menunggu persetujuan. */
const menunggu = Kanban.normalisasiTugas(
  { id: 7, judul: 'Visual poster', memberId: 2, kolom: 'menunggu', kemajuan: 90 },
  members, categories, projects);
const disetujui = Kanban.putuskanTugas(menunggu, 'setujui', 'Bagus, lanjut tayang.', 2000);
assert.strictEqual(disetujui.kolom, 'selesai');
assert.strictEqual(disetujui.kemajuan, 100);
assert.strictEqual(disetujui.keputusan, 'Disetujui');
const revisi = Kanban.putuskanTugas(menunggu, 'revisi', 'Judul kurang besar.', 2001);
assert.strictEqual(revisi.kolom, 'dikerjakan');
assert.strictEqual(revisi.kemajuanTeks, 'Judul kurang besar.');

/* Laporan agent memindahkan kartu penanggung jawab. */
const laporan = Kanban.parseLaporan(
  'Tugas: Visual poster. Hasil: draft selesai 80%. Hambatan: tidak ada. ' +
  'Langkah berikutnya: menunggu persetujuan Bos.');
assert.deepStrictEqual(laporan, {
  tugas: 'Visual poster',
  hasil: 'draft selesai 80%',
  hambatan: 'tidak ada',
  langkah: 'menunggu persetujuan Bos'
});
assert.strictEqual(Kanban.kolomDariLaporan(laporan), 'menunggu');
const papan = [Kanban.normalisasiTugas(
  { id: 1, judul: 'Visual poster sambel', memberId: 2, kolom: 'dikerjakan', kemajuan: 40 },
  members, categories, projects)];
const terap = Kanban.terapkanLaporan(papan, 2, laporan, 3000);
assert.strictEqual(terap.baru, false, 'kartu lama yang mirip diperbarui');
assert.strictEqual(papan.length, 1);
assert.strictEqual(papan[0].kolom, 'menunggu', 'laporan memindahkan kartu ke Menunggu persetujuan');
assert.strictEqual(papan[0].kemajuan, 80, 'persen laporan jadi kemajuan');
const laporanHambat = Kanban.parseLaporan(
  '**Tugas:** Riset harga\n**Hasil:** data awal terkumpul\n' +
  '**Hambatan:** situs sumber tidak bisa dibuka\n**Langkah berikutnya:** coba sumber lain');
assert.strictEqual(Kanban.kolomDariLaporan(laporanHambat), 'terhambat');
const jumlahPapan = papan.length;
assert.strictEqual(Kanban.terapkanLaporan(papan, 3, laporanHambat, 3001), null,
  'laporan tanpa kartu yang cocok tidak membuat kartu');
assert.strictEqual(papan.length, jumlahPapan, 'papan tidak bertambah dari laporan');
assert.strictEqual(Kanban.parseLaporan('Halo semua, apa kabar?'), null,
  'obrolan biasa bukan laporan');

/* Rencana koordinator: satu kartu rencana, Bos menyetujui
 * sebagai paket baru kartu anak terbentuk (1.0.78). */
assert.deepStrictEqual(
  Kanban.parsePembagian(
    'Pembagian tugas: Pepper riset bahan, Ciora menulis caption, Elsa memeriksa hasil.',
    members, members[0]), [],
  'potongan kalimat diskusi tidak jadi rencana');
const pembagian = Kanban.parsePembagian(
  'Rencana tugas: Konten produk TikTok\n- Pepper: riset bahan\n' +
  '- Ciora: menulis caption\n- Elsa: memeriksa hasil',
  members, members[0]);
assert.deepStrictEqual(pembagian.map((p) => [p.memberId, p.judul]),
  [[2, 'riset bahan'], [3, 'menulis caption'], [4, 'memeriksa hasil']]);
assert.strictEqual(pembagian.judulRencana, 'Konten produk TikTok');
const papanBagi = [];
const daftarRencana = [];
const rencana = Kanban.buatRencana(daftarRencana, pembagian,
  { groupId: 1, koordinatorId: 1, sekarang: 4000 });
assert.strictEqual(rencana.status, 'menunggu');
assert.strictEqual(papanBagi.length, 0, 'belum ada kartu sebelum Bos menyetujui');
assert.strictEqual(
  Kanban.buatRencana(daftarRencana, pembagian, { groupId: 1 }).id, rencana.id,
  'rencana sama tidak dobel');
const dibuat = Kanban.putuskanRencana(papanBagi, rencana, 'setujui', 4001);
assert.strictEqual(dibuat.length, 3, 'tiga kartu anak sesudah rencana disetujui');
assert.ok(dibuat.every((t) => t.kolom === 'belum' && t.sumber === 'rencana disetujui' &&
  t.rencanaJudul === 'Konten produk TikTok'));
assert.strictEqual(Kanban.putuskanRencana(papanBagi, rencana, 'setujui', 4002).length, 0,
  'rencana yang sudah diputuskan tidak membentuk kartu lagi');
const rencanaTolak = Kanban.buatRencana(daftarRencana,
  Kanban.parsePembagian('Rencana tugas: Lain\n- Pepper: hal lain', members, members[0]), {});
assert.strictEqual(Kanban.putuskanRencana(papanBagi, rencanaTolak, 'tolak').length, 0,
  'rencana ditolak tidak membentuk kartu');
assert.deepStrictEqual(
  Kanban.parsePembagian('Rencana tugas: X\n- Pepper: riset', members, members[1]), [],
  'bukan koordinator tidak bisa mengusulkan rencana');
assert.deepStrictEqual(
  Kanban.parsePembagian('Pepper riset, Ciora menulis, Elsa memeriksa', members, members[0]), [],
  'diskusi koordinator tanpa kepala rencana tidak jadi kartu');

/* Usulan sesi dari laporan agent. */
const sekarang = new Date('2026-12-17T10:00:00').getTime();
assert.deepStrictEqual(
  Kanban.parseUsulanSesi('Usulan sesi: Review hasil besok jam 19.30', sekarang),
  { judul: 'Review hasil', tanggal: '2026-12-18', jam: '19:30' });
assert.deepStrictEqual(
  Kanban.parseUsulanSesi('Usulan sesi: Cek visual, 2026-12-20 jam 09:00', sekarang),
  { judul: 'Cek visual', tanggal: '2026-12-20', jam: '09:00' });
assert.deepStrictEqual(
  Kanban.parseUsulanSesi('Tugas: X. Hasil: jalan. Usulan sesi: Review Jumat jam 15.00', sekarang),
  { judul: 'Review', tanggal: '2026-12-18', jam: '15:00' },
  'nama hari dibaca ke kejadian berikutnya');
assert.strictEqual(Kanban.parseUsulanSesi('Halo, besok kita lanjut ya.', sekarang), null);

/* Sesi usulan menunggu persetujuan dan pengingat. */
const sesiUsulan = Sesi.normalisasiSesi({
  id: 1, judul: 'Review hasil', tanggal: '2026-12-17', jam: '09:00',
  memberId: 2, status: 'terjadwal', persetujuan: 'menunggu', sumber: 'agent'
}, members);
assert.strictEqual(sesiUsulan.persetujuan, 'menunggu');
assert.strictEqual(sesiUsulan.sumber, 'agent');
assert.strictEqual(Kanban.usulanMenunggu([sesiUsulan]).length, 1);
assert.strictEqual(Kanban.sesiPerluPengingat([sesiUsulan], sekarang).length, 0,
  'usulan belum disetujui tidak diingatkan');
const sesiDisetujui = Object.assign({}, sesiUsulan, { persetujuan: 'disetujui' });
assert.strictEqual(Kanban.sesiPerluPengingat([sesiDisetujui], sekarang).length, 1,
  'sesi disetujui yang waktunya tiba perlu pengingat');
assert.strictEqual(
  Kanban.sesiPerluPengingat(
    [Object.assign({}, sesiDisetujui, { pengingatAt: sekarang })], sekarang).length, 0,
  'pengingat terkirim tidak diulang');
assert.strictEqual(
  Kanban.sesiPerluPengingat(
    [Object.assign({}, sesiDisetujui, { jam: '23:00' })], sekarang).length, 0,
  'sesi belum waktunya tidak diingatkan');

/* Analitik membaca tugas dan usulan sesi. */
const analitik = Sesi.analitikDari({
  members, projects: [], reports: [], providers: [],
  tasks: papan.concat(papanBagi),
  sessions: [sesiUsulan]
});
assert.strictEqual(analitik.tugasPerKolom.length, 5);
assert.strictEqual(analitik.ringkasan.totalTugas, papan.length + papanBagi.length);
assert.strictEqual(analitik.ringkasan.usulanSesiMenunggu, 1);
assert.ok(analitik.perAgent.every((a) => 'tugasAktif' in a && 'tugasSelesai' in a));

/* Snapshot dan aksi HP membawa tugas. */
const appJs = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'app.js'), 'utf8');
assert.ok(appJs.includes('tasks: state.tasks || []'), 'snapshot membawa tasks ke HP');
assert.ok(appJs.includes("pesan.aksi.indexOf('tugas-') === 0"), 'aksi tugas HP ditangani desktop');
assert.ok(appJs.includes("pesan.aksi === 'sesi-usulan'"), 'usulan sesi HP ditangani desktop');
assert.ok(appJs.includes('prosesBalasanAgent(full.memberId, full.body, true, full.groupId)'),
  'balasan grup agent memperbarui kanban');
assert.ok(appJs.includes('mulaiPengingatSesi()'), 'pengingat sesi jalan saat aplikasi dibuka');
const indexHtml = fs.readFileSync(
  path.join(__dirname, '..', 'src', 'renderer', 'index.html'), 'utf8');
assert.ok(indexHtml.includes('data-nav="kanban"'), 'menu Kanban di sidebar');
assert.ok(indexHtml.includes('id="view-kanban"'), 'halaman Kanban ada');
assert.ok(indexHtml.includes('src="kanban.js"'), 'modul kanban dimuat');
const mainKt = fs.readFileSync(path.join(
  __dirname, '..', 'android', 'app', 'src', 'main', 'java',
  'id', 'kumpulmuse', 'app', 'MainActivity.kt'), 'utf8');
assert.ok(mainKt.includes('Triple("kanban", "kanban", "Kanban")'), 'tab Kanban Android');
assert.ok(mainKt.includes('"kanban" -> layarKanban()'), 'layar Kanban Android');
assert.ok(mainKt.includes('"aksi", "tugas-pindah"'), 'pindah kolom Android diteruskan desktop');
assert.ok(mainKt.includes('"aksi", "sesi-usulan"'), 'usulan sesi Android diteruskan desktop');

/* Rantai Ciora ke Nexa (1.0.84): laporan sementara Ciora
 * meneruskan tugas Nexa dengan berkas hasil sebagai bahan. */
const papanRantai = [];
const daftarRantai = [];
const rencanaRantai = Kanban.buatRencana(daftarRantai, [
  { memberId: 3, judul: 'menulis naskah' },
  { memberId: 2, judul: 'membuat visual dari naskah' }
], { groupId: 1, koordinatorId: 1, sekarang: 5000 });
const kartuRantai = Kanban.putuskanRencana(papanRantai, rencanaRantai, 'setujui', 5001);
assert.deepStrictEqual(kartuRantai.map((t) => t.rencanaUrutan), [1, 2], 'urutan rantai tercatat');
const tugasCiora = kartuRantai[0];
tugasCiora.kolom = 'terhambat';
tugasCiora.folderRelatif = 'tugas-1-menulis-naskah';
tugasCiora.berkasHasil = [{ nama: 'naskah.md', relatif: 'tugas-1-menulis-naskah/naskah.md' }];
const tugasNexa = Kanban.tugasBerikutRantai(papanRantai, tugasCiora);
assert.strictEqual(tugasNexa.memberId, 2, 'tugas berikutnya milik Nexa');
const bahanNexa = Kanban.bahanRantaiDari(tugasCiora, 'Ciora',
  { hasil: 'Laporan sementara dari aplikasi. Berkas naskah.md tertulis.' });
assert.ok(bahanNexa.includes('tugas-1-menulis-naskah/naskah.md'), 'Nexa menerima berkas hasil Ciora');
assert.ok(bahanNexa.includes('baca_berkas'), 'bahan menyebut cara membaca berkas');
const appJsRantai = require('fs').readFileSync(
  require('path').join(__dirname, '../src/renderer/app.js'), 'utf8');
assert.ok(appJsRantai.includes('function teruskanRantaiTugas'), 'penerusan rantai terpasang');
assert.ok(appJsRantai.includes("berikut.kolom = 'dikerjakan'"), 'kartu Nexa bergerak dikerjakan');
assert.ok(appJsRantai.includes('teruskanRantaiTugas(tugasBatas'), 'laporan sementara meneruskan rantai');

console.log('kanban.test.js lulus');
