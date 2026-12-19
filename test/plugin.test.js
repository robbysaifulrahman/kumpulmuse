'use strict';
/* Uji plugin MCP tahap 1 (1.0.71): validasi, izin per agent,
 * klasifikasi tool pengubah, format permintaan tool, klien
 * stdio ke server berkas contoh, klien HTTP JSON dan SSE,
 * function calling Provider API, log, dan sambungan UI. */
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const PluginMcp = require('../src/renderer/plugin-mcp');
const Gateway = require('../src/renderer/gateway');
const { ManajerPlugin } = require('../src/mcp-klien');

/* Validasi dan parse. */
assert.strictEqual(PluginMcp.validasiPlugin({ name: '', jenis: 'stdio', perintah: 'npx' }).ok, false);
assert.strictEqual(PluginMcp.validasiPlugin({ name: 'X', jenis: 'stdio', perintah: '' }).ok, false);
assert.strictEqual(PluginMcp.validasiPlugin({ name: 'X', jenis: 'http', alamat: 'bukan-url' }).ok, false);
assert.strictEqual(PluginMcp.validasiPlugin({ name: 'X', jenis: 'berkas', folder: '' }).ok, false);
assert.strictEqual(
  PluginMcp.validasiPlugin({ name: 'Berkas', jenis: 'berkas', folder: '/tmp/data' }).ok, true);
assert.deepStrictEqual(
  PluginMcp.parseArgumen('-y server "D:\\Data Tim" --flag'),
  ['-y', 'server', 'D:\\Data Tim', '--flag']);
const env = PluginMcp.parseEnv('API_KEY=abc=def\n# komentar\nHEADER_AUTHORIZATION=Bearer xyz\n');
assert.strictEqual(env.ok, true);
assert.strictEqual(env.env.API_KEY, 'abc=def');
assert.strictEqual(PluginMcp.parseEnv('BUKAN ENV').ok, false);
assert.strictEqual(PluginMcp.parseEnv('1SALAH=x').ok, false);

/* Klasifikasi tool pengubah data. */
assert.strictEqual(PluginMcp.toolPengubah({ name: 'baca_berkas', annotations: { readOnlyHint: true } }), false);
assert.strictEqual(PluginMcp.toolPengubah({ name: 'tulis_berkas', annotations: { destructiveHint: true } }), true);
assert.strictEqual(PluginMcp.toolPengubah({ name: 'list_files' }), false);
assert.strictEqual(PluginMcp.toolPengubah({ name: 'delete_file' }), true);
assert.strictEqual(PluginMcp.toolPengubah({ name: 'sesuatu' }), true,
  'tool tak dikenal dianggap pengubah supaya aman');

/* Izin per agent dan konteks tool. */
const plugins = [
  PluginMcp.normalisasiPlugin({
    id: 1, name: 'Berkas lokal', jenis: 'berkas', folder: '/tmp/data', enabled: true,
    tools: [
      { name: 'baca_berkas', description: 'Baca berkas', annotations: { readOnlyHint: true },
        inputSchema: { type: 'object', properties: { path: { type: 'string' } } } },
      { name: 'tulis_berkas', description: 'Tulis berkas', annotations: { destructiveHint: true },
        inputSchema: { type: 'object', properties: { path: {}, isi: {} } } }
    ]
  }),
  PluginMcp.normalisasiPlugin({
    id: 2, name: 'Remote', jenis: 'http', alamat: 'https://contoh.com/mcp', enabled: true,
    tools: [{ name: 'cari_web', annotations: { readOnlyHint: true } }]
  })
];
const pepper = { id: 3, name: 'Pepper', pluginIds: [1] };
const elsa = { id: 5, name: 'Elsa', pluginIds: [] };
const konteks = PluginMcp.konteksTool(pepper, plugins);
assert.ok(konteks.includes('Berkas lokal'), 'konteks menyebut plugin berizin');
assert.ok(konteks.includes('baca_berkas'), 'konteks menyebut tool');
assert.ok(konteks.includes('perlu persetujuan Bos'), 'tool pengubah ditandai');
assert.ok(!konteks.includes('cari_web'), 'plugin tanpa izin tidak masuk konteks');
assert.strictEqual(PluginMcp.konteksTool(elsa, plugins), '', 'tanpa izin konteks kosong');
assert.ok(PluginMcp.cariToolBerizin(pepper, plugins, 'Berkas lokal', 'baca_berkas').tool,
  'tool berizin ketemu');
assert.ok(PluginMcp.cariToolBerizin(elsa, plugins, 'Berkas lokal', 'baca_berkas').galat,
  'agent tanpa izin ditolak');
assert.ok(PluginMcp.cariToolBerizin(pepper, plugins, 'Remote', 'cari_web').galat,
  'plugin lain tanpa izin ditolak');
assert.ok(PluginMcp.cariToolBerizin(pepper, plugins, 'Berkas lokal', 'tidak_ada').galat,
  'tool tak dikenal ditolak');

/* Format permintaan tool dari balasan agent. */
const permintaan = PluginMcp.parsePermintaanTool(
  'Siap, kubaca dulu.\n```tool\n{"plugin":"Berkas lokal","tool":"baca_berkas","argumen":{"path":"catatan.md"}}\n```');
assert.strictEqual(permintaan.tool, 'baca_berkas');
assert.strictEqual(permintaan.argumen.path, 'catatan.md');
assert.strictEqual(PluginMcp.parsePermintaanTool('balasan biasa'), null);
assert.ok(PluginMcp.parsePermintaanTool('```tool\nbukan json\n```').galat);

/* Function calling Provider API. */
const toolsProvider = PluginMcp.toolUntukProvider(pepper, plugins);
assert.strictEqual(toolsProvider.length, 2);
assert.strictEqual(toolsProvider[0].function.name, 'plugin_1_baca_berkas');
const dariFungsi = PluginMcp.cariToolDariFungsi(pepper, plugins, 'plugin_1_tulis_berkas');
assert.strictEqual(dariFungsi.tool.name, 'tulis_berkas');
assert.ok(PluginMcp.cariToolDariFungsi(elsa, plugins, 'plugin_1_baca_berkas').galat,
  'function calling tetap kena izin per agent');

/* Log pemakaian dibatasi. */
const stateLog = { pluginLog: [] };
for (let i = 0; i < 120; i += 1) {
  PluginMcp.tambahLog(stateLog, {
    pluginId: 1, pluginNama: 'Berkas lokal', tool: 'baca_berkas',
    memberId: 3, memberNama: 'Pepper', keadaan: 'berhasil', pesan: 'ke ' + i
  });
}
assert.strictEqual(stateLog.pluginLog.length, PluginMcp.MAKS_LOG);

/* Hasil tool menjadi teks. */
assert.strictEqual(
  PluginMcp.hasilToolTeks({ content: [{ type: 'text', text: 'halo' }] }), 'halo');

async function ujiStdio() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'kumpulmuse-plugin-'));
  fs.writeFileSync(path.join(folder, 'catatan.md'), 'isi catatan tes', 'utf8');
  const manajer = new ManajerPlugin({
    scriptBerkas: path.join(__dirname, '..', 'src', 'mcp-berkas.js')
  });
  const plugin = {
    id: 1, name: 'Berkas lokal', jenis: 'berkas', folder, enabled: true
  };
  const terhubung = await manajer.hubungkan(plugin, {});
  assert.deepStrictEqual(
    terhubung.tools.map((t) => t.name),
    ['daftar_folder', 'baca_berkas', 'tulis_berkas'],
    'daftar tool server berkas contoh');
  assert.ok(terhubung.serverInfo.includes('kumpulmuse-berkas'));
  const daftar = await manajer.panggil(plugin, {}, 'daftar_folder', {});
  assert.ok(PluginMcp.hasilToolTeks(daftar.hasil).includes('catatan.md'));
  const baca = await manajer.panggil(plugin, {}, 'baca_berkas', { path: 'catatan.md' });
  assert.strictEqual(PluginMcp.hasilToolTeks(baca.hasil), 'isi catatan tes');
  const keluar = await manajer.panggil(plugin, {}, 'baca_berkas', { path: '../rahasia.txt' });
  assert.strictEqual(keluar.hasil.isError, true, 'jalur keluar folder ditolak');
  const tulis = await manajer.panggil(plugin, {}, 'tulis_berkas',
    { path: 'hasil/baru.md', isi: 'tulisan agent' });
  assert.strictEqual(tulis.hasil.isError, false);
  assert.strictEqual(
    fs.readFileSync(path.join(folder, 'hasil', 'baru.md'), 'utf8'), 'tulisan agent');
  manajer.putuskanSemua();
  fs.rmSync(folder, { recursive: true, force: true });

  /* Perintah stdio yang tidak ada memberi galat Bahasa Indonesia. */
  const manajerGalat = new ManajerPlugin({});
  await assert.rejects(
    manajerGalat.hubungkan({
      id: 9, name: 'Hilang', jenis: 'stdio',
      perintah: 'perintah-yang-tidak-ada-xyz', argumen: '', enabled: true
    }, {}),
    /gagal terhubung/);
  manajerGalat.putuskanSemua();
}

async function ujiHttp() {
  const server = http.createServer((req, res) => {
    let badan = '';
    req.on('data', (c) => { badan += c; });
    req.on('end', () => {
      const pesan = badan ? JSON.parse(badan) : {};
      if (pesan.method === 'notifications/initialized') {
        res.writeHead(202); res.end(); return;
      }
      const hasil = pesan.method === 'initialize'
        ? { protocolVersion: '2024-11-05', capabilities: { tools: {} },
            serverInfo: { name: 'server-tiruan', version: '2.0' } }
        : pesan.method === 'tools/list'
          ? { tools: [{ name: 'cari_web', description: 'Cari web',
              annotations: { readOnlyHint: true },
              inputSchema: { type: 'object', properties: { q: { type: 'string' } } } }] }
          : { content: [{ type: 'text', text: 'hasil cari: ' + pesan.params.arguments.q }] };
      const jawaban = JSON.stringify({ jsonrpc: '2.0', id: pesan.id, result: hasil });
      if (req.url === '/sse') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'mcp-session-id': 'sesi-1' });
        res.end('event: message\ndata: ' + jawaban + '\n\n');
      } else {
        res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 'sesi-1' });
        res.end(jawaban);
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  try {
    for (const jalur of ['/mcp', '/sse']) {
      const manajer = new ManajerPlugin({});
      const plugin = {
        id: 2, name: 'Remote', jenis: 'http',
        alamat: 'http://127.0.0.1:' + port + jalur, enabled: true
      };
      const terhubung = await manajer.hubungkan(plugin, { HEADER_AUTHORIZATION: 'Bearer rahasia' });
      assert.strictEqual(terhubung.tools[0].name, 'cari_web', 'tool HTTP ' + jalur);
      const panggil = await manajer.panggil(plugin, {}, 'cari_web', { q: 'kumpulmuse' });
      assert.strictEqual(PluginMcp.hasilToolTeks(panggil.hasil), 'hasil cari: kumpulmuse');
      manajer.putuskanSemua();
    }
  } finally {
    server.close();
  }
}

async function ujiGatewayTool() {
  let badanTerakhir = null;
  const fetchTiruan = async (url, opsi) => {
    badanTerakhir = JSON.parse(opsi.body);
    return {
      ok: true, status: 200,
      text: async () => JSON.stringify({
        choices: [{
          message: {
            content: '',
            tool_calls: [{
              id: 'call-1', type: 'function',
              function: { name: 'plugin_1_baca_berkas', arguments: '{"path":"catatan.md"}' }
            }]
          }
        }]
      })
    };
  };
  const hasil = await Gateway.chatCompletion(fetchTiruan,
    { baseUrl: 'http://localhost:9/v1', model: 'model-tes' }, 'kunci',
    [{ role: 'user', content: 'baca catatan' }], 5000, { tools: toolsProvider });
  assert.ok(Array.isArray(badanTerakhir.tools), 'tools terkirim ke provider');
  assert.strictEqual(hasil.toolCalls[0].name, 'plugin_1_baca_berkas');
  assert.strictEqual(hasil.toolCalls[0].argumen.path, 'catatan.md');

  /* Provider menolak tools, panggilan diulang tanpa tools. */
  let panggilan = 0;
  const fetchMenolak = async (url, opsi) => {
    panggilan += 1;
    const badan = JSON.parse(opsi.body);
    if (badan.tools) {
      return {
        ok: false, status: 400,
        text: async () => JSON.stringify({ error: { message: 'tools tidak didukung' } })
      };
    }
    return {
      ok: true, status: 200,
      text: async () => JSON.stringify({
        choices: [{ message: { content: 'jawaban teks biasa' } }]
      })
    };
  };
  const cadangan = await Gateway.chatCompletion(fetchMenolak,
    { baseUrl: 'http://localhost:9/v1', model: 'model-tes' }, 'kunci',
    [{ role: 'user', content: 'halo' }], 5000, { tools: toolsProvider });
  assert.strictEqual(panggilan, 2, 'diulang tanpa tools');
  assert.strictEqual(cadangan.balasan, 'jawaban teks biasa');
}


/* Katalog Aplikasi populer dan satu kotak tempel (1.0.75). */
assert.strictEqual(PluginMcp.KATALOG.length, 20, 'katalog dua puluh aplikasi');
assert.deepStrictEqual(PluginMcp.KATEGORI_APLIKASI.map((k) => k.label),
  ['Semua', 'Model context protocol', 'Developer tools', 'Analytics', 'Social', 'Marketing', 'Lainnya']);
assert.deepStrictEqual(PluginMcp.KATALOG.filter((k) => k.disarankan).map((k) => k.id),
  ['gmail', 'google-calendar', 'slack', 'notion', 'google-drive', 'linear'],
  'bagian Disarankan untukmu');
assert.strictEqual(PluginMcp.katalogById('exa').alamat, 'https://mcp.exa.ai/mcp');
assert.strictEqual(PluginMcp.katalogById('vercel').alamat, 'https://mcp.vercel.com');
assert.strictEqual(PluginMcp.katalogById('sentry').alamat, 'https://mcp.sentry.dev/mcp');
assert.strictEqual(PluginMcp.katalogById('atlassian').alamat, 'https://mcp.atlassian.com/v1/mcp');
assert.strictEqual(PluginMcp.katalogById('gmail').alamat, 'https://gmailmcp.googleapis.com/mcp/v1');
assert.strictEqual(PluginMcp.katalogById('google-calendar').alamat,
  'https://calendarmcp.googleapis.com/mcp/v1');
assert.strictEqual(PluginMcp.katalogById('google-drive').jenis, 'drive',
  'Google Drive memakai tautan OAuth yang sudah ada');
assert.strictEqual(PluginMcp.katalogById('slack').alamat, '',
  'Slack jujur alamatnya diisi pengguna');
assert.ok(PluginMcp.KATALOG.every((k) => k.kategori && k.deskripsi && k.warna),
  'tiap aplikasi punya kategori, deskripsi, dan warna logo');
assert.strictEqual(PluginMcp.validasiPlugin({ name: 'Google Drive', jenis: 'drive' }).ok, true);
assert.strictEqual(PluginMcp.normalisasiPlugin({
  id: 10, name: 'Notion', jenis: 'http', alamat: 'https://mcp.notion.com/mcp',
  katalogId: 'notion', status: 'menunggu-masuk'
}).status, 'menunggu-masuk', 'status alur masuk tersimpan');
const tempelUrl = PluginMcp.parseTempelan('https://mcp.exa.ai/mcp');
assert.strictEqual(tempelUrl.ok, true);
assert.strictEqual(tempelUrl.daftar[0].plugin.jenis, 'http');
const tempelHttp = PluginMcp.parseTempelan(
  'claude mcp add --transport http linear https://mcp.linear.app/mcp');
assert.strictEqual(tempelHttp.daftar[0].plugin.name, 'linear');
assert.strictEqual(tempelHttp.daftar[0].plugin.alamat, 'https://mcp.linear.app/mcp');
const tempelStdio = PluginMcp.parseTempelan(
  'claude mcp add berkas -e FOLDER=/tmp -- npx -y server "/tmp/Data Tim"');
assert.strictEqual(tempelStdio.daftar[0].plugin.perintah, 'npx');
assert.strictEqual(tempelStdio.daftar[0].env.FOLDER, '/tmp');
const tempelJson = PluginMcp.parseTempelan(JSON.stringify({ mcpServers: {
  exa: { url: 'https://mcp.exa.ai/mcp', headers: { Authorization: 'Bearer rahasia' } },
  lokal: { command: 'npx', args: ['-y', 'srv'], env: { API_KEY: 'k' } }
} }));
assert.strictEqual(tempelJson.daftar.length, 2);
assert.strictEqual(tempelJson.daftar[0].env.HEADER_AUTHORIZATION, 'Bearer rahasia');
assert.strictEqual(PluginMcp.parseTempelan('halo saja').ok, false);
assert.strictEqual(PluginMcp.deteksiPerluMasuk('Server menjawab HTTP 401'), true);
assert.strictEqual(PluginMcp.normalisasiPlugin({
  id: 9, name: 'Exa', jenis: 'http', alamat: 'https://mcp.exa.ai/mcp',
  katalogId: 'exa', status: 'perlu-masuk'
}).status, 'perlu-masuk');

async function ujiPerluMasuk() {
  const server = http.createServer((req, res) => {
    res.writeHead(401, { 'www-authenticate': 'Bearer resource_metadata="https://mcp.exa.ai/.well-known/oauth-protected-resource"' });
    res.end('unauthorized');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const manajer = new ManajerPlugin({});
    await assert.rejects(
      manajer.hubungkan({ id: 91, name: 'Exa', jenis: 'http',
        alamat: 'http://127.0.0.1:' + server.address().port + '/mcp' }, {}),
      (err) => err.perluMasuk === true &&
        err.tantanganOauth.resourceMetadata.includes('oauth-protected-resource'));
  } finally { server.close(); }
}

(async () => {
  await ujiPerluMasuk();
  await ujiStdio();
  await ujiHttp();
  await ujiGatewayTool();

  /* Sambungan UI desktop dan Android. */
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'app.js'), 'utf8');
  assert.ok(appJs.includes('function renderPluginPage()'), 'halaman Plugin desktop');
  assert.ok(appJs.includes('function promptPlugin(existing, petunjuk)'), 'form plugin desktop');
  assert.ok(appJs.includes('pemilihPluginHtml(m)'), 'izin plugin di Atur agent');
  assert.ok(appJs.includes('pemilihPluginHtml(null)'), 'izin plugin di Tambah agent');
  assert.ok(appJs.includes('kartuPersetujuanToolHtml'), 'kartu persetujuan tool di chat');
  assert.ok(appJs.includes('aplikasi-katalog'), 'katalog Aplikasi populer');
  assert.ok(appJs.includes('Disarankan untukmu'), 'bagian disarankan');
  assert.ok(appJs.includes('Cari aplikasi'), 'pencarian aplikasi');
  assert.ok(appJs.includes('Akses agent'), 'akses agent per aplikasi');
  assert.ok(appJs.includes('Selesaikan masuk di browser'), 'alur masuk di browser');
  assert.ok(appJs.includes('Simpan token dan hubungkan'), 'kolom token manual');
  assert.ok(!appJs.includes('act-buka-masuk'), 'metadata tidak dibuka di browser');
  assert.ok(appJs.includes('function batalMasukPlugin'), 'tombol Batal alur masuk');
  assert.ok(appJs.includes('function hubungkanDriveKatalog'), 'Google Drive lewat OAuth yang ada');
  assert.ok(appJs.includes('function promptPluginTambah()'), 'satu kotak tempel');
  assert.ok(appJs.includes('Edit details'), 'form rinci tetap ada');
  assert.ok(appJs.includes("'Perlu masuk'"), 'status perlu masuk');
  assert.ok(appJs.includes('gagal-relay'), 'kartu gagal relay ringkas');
  assert.ok(appJs.includes('bangunkanPanelAkun'), 'panel dibangunkan sebelum kirim');
  assert.ok(!appJs.includes('t.pluginApprovalId'), 'persetujuan tool tidak jadi kartu kanban');
  assert.ok(appJs.includes('plugins: pluginDaftar().map'), 'snapshot membawa plugin ke HP');
  const indexHtml = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'renderer', 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('data-nav="plugin"'), 'menu Plugin di sidebar');
  assert.ok(indexHtml.includes('id="view-plugin"'), 'halaman Plugin ada');
  assert.ok(indexHtml.includes('Hubungkan aplikasi atau server MCP sendiri sekali'),
    'kepala Aplikasi seperti acuan');
  assert.ok(indexHtml.includes('id="btn-plugin-terhubung"'), 'tombol Terhubung');
  assert.ok(indexHtml.includes('id="btn-plugin-muat-ulang"'), 'tombol muat ulang');
  assert.ok(indexHtml.includes('src="plugin-mcp.js"'), 'modul plugin dimuat');
  const mainJs = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.ok(mainJs.includes("ipcMain.handle('plugin:hubungkan'"), 'IPC hubungkan plugin');
  assert.ok(mainJs.includes("idVaultEnvPlugin"), 'env plugin di vault terenkripsi');
  assert.ok(mainJs.includes("ipcMain.handle('plugin:token-manual'"), 'IPC token manual');
  assert.ok(mainJs.includes('McpOauth.masukOauth'), 'OAuth MCP di proses main');
  const mainKt = fs.readFileSync(path.join(
    __dirname, '..', 'android', 'app', 'src', 'main', 'java',
    'id', 'kumpulmuse', 'app', 'MainActivity.kt'), 'utf8');
  assert.ok(mainKt.includes('Triple("plugin", "plugin", "Plugin")'), 'tab Plugin Android');
  assert.ok(mainKt.includes('"plugin" -> layarPlugin()'), 'layar Plugin Android');

  /* Chip tool katalog disembunyikan (1.0.83): jumlah ringkas,
   * daftar lengkap hanya saat rincian dibuka. */
  assert.ok(appJs.includes('function daftarToolRingkasHtml('),
    'ringkasan tool katalog');
  assert.ok(appJs.includes("daftar.length + ' tool</button>'"),
    'jumlah tool tampil ringkas');
  assert.ok(appJs.includes('if (!terbuka) return tombol;'),
    'chip tool tidak tampil sebelum rincian dibuka');
  assert.ok(appJs.includes('pluginToolTerbuka.has(k.id)'),
    'rincian tool per aplikasi katalog');
  assert.ok(appJs.includes('pluginSendiriToolTerbuka.has(p.id)'),
    'rincian tool server MCP sendiri');
  assert.ok(mainKt.includes('namaTool.size + " tool"'),
    'Android menampilkan jumlah tool ringkas');
  assert.ok(mainKt.includes('pluginToolTerbuka.contains(pluginId)'),
    'Android membuka daftar tool saat diketuk');

  /* Putaran tool Provider API (1.0.84): kasus Ciora menulis
   * berkas hasil lalu laporan akhir keluar tanpa tool lagi. */
  assert.strictEqual(PluginMcp.BATAS_PUTARAN_TOOL_API, 12, 'batas putaran tool naik');
  const panggilanCiora = [];
  const hasilCiora = await PluginMcp.putaranToolApi({
    messages: [{ role: 'user', content: 'Tugas: tulis naskah @Ciora' }],
    judulTugas: 'Tulis naskah',
    panggil: async (daftar, pakaiTool) => {
      panggilanCiora.push({ pakaiTool, terakhir: daftar[daftar.length - 1] });
      if (panggilanCiora.length === 1) {
        return { balasan: '', toolCalls: [{ id: 't1', name: 'plugin_1_daftar_folder', argumen: {} }] };
      }
      if (panggilanCiora.length === 2) {
        return { balasan: '', toolCalls: [{ id: 't2', name: 'plugin_1_tulis_berkas', argumen: { path: 'naskah.md' } }] };
      }
      return { balasan: 'Tugas: Tulis naskah\nHasil: Berkas naskah.md tertulis.\nHambatan: Tidak ada.\nLangkah berikutnya: Elsa memeriksa.' };
    },
    jalankan: async (tc) => tc.name.includes('tulis_berkas')
      ? { nama: 'tulis_berkas', berhasil: true, berkasTertulis: true, teks: 'Berkas tertulis: naskah.md (1200 byte)' }
      : { nama: 'daftar_folder', berhasil: true, teks: 'naskah.md belum ada' }
  });
  assert.ok(hasilCiora.balasan.includes('Hasil: Berkas naskah.md tertulis'), 'laporan akhir Ciora keluar');
  assert.strictEqual(panggilanCiora.length, 3, 'tiga panggilan provider');
  assert.strictEqual(panggilanCiora[2].pakaiTool, false, 'laporan akhir diminta tanpa tool');
  assert.ok(String(panggilanCiora[2].terakhir.content).includes('tanpa memanggil tool lagi'),
    'instruksi laporan akhir sesudah berkas tertulis');

  /* Batas tercapai: laporan sementara dari hasil tool terakhir,
   * dihitung dari panggilan tool sungguhan. */
  let hitungTool = 0;
  const hasilBatas = await PluginMcp.putaranToolApi({
    messages: [{ role: 'user', content: 'Tugas panjang' }],
    judulTugas: 'Tugas panjang',
    batas: 3,
    panggil: async () => ({
      balasan: '',
      toolCalls: [{ id: 'x' + hitungTool, name: 'plugin_1_baca_berkas', argumen: {} }]
    }),
    jalankan: async () => {
      hitungTool += 1;
      return { nama: 'baca_berkas', berhasil: true, teks: 'Isi berkas ke ' + hitungTool };
    }
  });
  assert.strictEqual(hitungTool, 3, 'tool jalan tepat sebatas panggilan sungguhan');
  assert.ok(hasilBatas.balasan.includes('Laporan sementara'), 'laporan sementara tersusun');
  assert.ok(hasilBatas.balasan.includes('Isi berkas ke 3'), 'hasil tool terakhir masuk laporan');
  assert.ok(!hasilBatas.balasan.includes('empat putaran'), 'pesan batas lama hilang');
  assert.ok(appJs.includes('PluginMcp.putaranToolApi'), 'aplikasi memakai putaran tool baru');
  assert.ok(appJs.includes("opsiKirim && opsiKirim.sistem ? 'sistem' : 'bos'"),
    'hasil tool tercatat sebagai sistem, bukan Bos');
  assert.ok(appJs.includes('PluginMcp.ringkasHasilTool(x.isi)'),
    'hasil tool tampil ringkas di chat pribadi');

  /* Penjaga pengulangan batas (1.0.84): sekali per tugas. */
  const penjaga = PluginMcp.buatPenjagaBatasTool();
  assert.strictEqual(penjaga.bolehTampil(6, 10), true, 'batas pertama tampil');
  assert.strictEqual(penjaga.bolehTampil(6, 10), false, 'batas kedua ditahan');
  assert.strictEqual(penjaga.bolehTampil(6, 10), false, 'batas ketiga ditahan');
  assert.strictEqual(penjaga.bolehTampil(6, 11), true, 'tugas lain boleh tampil');
  assert.strictEqual(penjaga.laporanBaru(6, 10, 'Laporan sementara sama'), true);
  assert.strictEqual(penjaga.laporanBaru(6, 10, 'Laporan sementara sama'), false,
    'laporan sama tidak diproses berulang');
  penjaga.reset(6, 10);
  assert.strictEqual(penjaga.bolehTampil(6, 10), true, 'tugas jalan lagi sesudah reset');
  assert.ok(appJs.includes('penjagaBatasTool.bolehTampil'), 'penjaga batas terpasang di aplikasi');

  console.log('plugin.test.js lulus');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
