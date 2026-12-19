'use strict';
/* Uji Provider API (1.0.52): preset, validasi, vault key, dan
 * integrasi server tiruan OpenAI-compatible di localhost. */
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const Gateway = require('../src/renderer/gateway');
const SkillMd = require('../src/renderer/skill');

async function main() {
  // Preset persis rancangan.
  const ids = Gateway.PRESET.map((p) => p.id);
  assert.deepStrictEqual(ids, ['openrouter', 'openai', 'groq', 'deepseek', 'gemini', 'ollama', 'custom']);
  assert.ok(!ids.includes('9router'), 'preset 9Router sudah dihapus');
  assert.strictEqual(Gateway.presetById('9router').id, 'custom', 'data lama preset 9router jatuh ke Custom');
  assert.strictEqual(Gateway.presetById('ollama').baseUrl, 'http://localhost:11434/v1');
  assert.strictEqual(Gateway.normalisasiBaseUrl('localhost:20128/v1/'), 'http://localhost:20128/v1');
  assert.strictEqual(Gateway.validasiProvider({ name: '', baseUrl: 'http://x/v1' }).ok, false);
  assert.strictEqual(Gateway.validasiProvider({ name: 'X', baseUrl: 'bukan url sama sekali :::' }).ok, false);
  const valid = Gateway.validasiProvider({ name: ' Lokal ', preset: '9router', baseUrl: 'localhost:20128/v1/', model: 'm1' });
  assert.strictEqual(valid.ok, true);
  assert.strictEqual(valid.provider.baseUrl, 'http://localhost:20128/v1');
  assert.strictEqual(valid.provider.preset, 'custom', 'data lama tetap jalan sebagai Custom dengan base URL tersimpan');

  // Vault: enkripsi tiruan membalik teks, key tidak tampil polos di berkas.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kumpulmuse-vault-'));
  const safe = {
    tersedia: () => true,
    enkripsi: (teks) => Buffer.from(teks.split('').reverse().join(''), 'utf8'),
    dekripsi: (buf) => buf.toString('utf8').split('').reverse().join('')
  };
  const vault = Gateway.buatVault(fs, path, dir, safe);
  const KEY = 'sk-tiruan-rahasia-12345';
  const status = vault.simpan(7, KEY);
  assert.deepStrictEqual(status, { ada: true, terenkripsi: true });
  assert.strictEqual(vault.ambil(7), KEY);
  const isiBerkas = fs.readFileSync(vault.berkas, 'utf8');
  assert.ok(!isiBerkas.includes(KEY), 'key polos tidak boleh ada di berkas vault');
  assert.ok(!JSON.stringify(vault.status(7)).includes(KEY), 'status tidak boleh memuat key');
  vault.hapus(7);
  assert.strictEqual(vault.ambil(7), '');

  // Vault tanpa enkripsi sistem: mode polos tercatat jujur.
  const vaultPolos = Gateway.buatVault(fs, path, dir, { tersedia: () => false });
  const statusPolos = vaultPolos.simpan(8, KEY);
  assert.deepStrictEqual(statusPolos, { ada: true, terenkripsi: false });
  assert.strictEqual(vaultPolos.ambil(8), KEY);
  assert.ok(fs.readFileSync(vaultPolos.berkas, 'utf8').includes('"mode": "polos"'));

  // Server tiruan OpenAI-compatible.
  const permintaan = [];
  const server = http.createServer((req, res) => {
    let badan = '';
    req.on('data', (c) => { badan += c; });
    req.on('end', () => {
      permintaan.push({ url: req.url, method: req.method, auth: req.headers.authorization || '', badan });
      res.setHeader('content-type', 'application/json');
      if (req.url === '/v1/models') {
        res.end(JSON.stringify({ data: [{ id: 'model-b', display_name: 'Model B Ramah' }, { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash (latest)' }, { model: 'model-a', label: 'Model A Ramah' }] }));
      } else if (req.url === '/v1/chat/completions') {
        const payload = JSON.parse(badan);
        if (payload.model === 'DeepSeek V4.1 Flash (latest)') {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: { message: 'Model "DeepSeek V4.1 Flash (latest)" is not supported on this endpoint.' } }));
          return;
        }
        if (payload.model === 'model-error') {
          res.statusCode = 429;
          res.end(JSON.stringify({ error: { message: 'kuota habis' } }));
          return;
        }
        res.end(JSON.stringify({
          choices: [{ message: { role: 'assistant', content: 'Halo dari model tiruan. @Mate lanjut ya.' } }]
        }));
      } else {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: { message: 'tidak ada' } }));
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const provider = { id: 7, name: 'CommandCode', preset: 'custom', baseUrl: 'http://127.0.0.1:' + port + '/v1', model: 'deepseek-v4.1-flash', modelLabel: 'DeepSeek V4.1 Flash (latest)', enabled: true };
  try {
    const tes = await Gateway.tesKoneksi(fetch, provider, KEY, 5000);
    assert.deepStrictEqual(tes.models, [
      { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash (latest)' },
      { id: 'model-a', label: 'Model A Ramah' },
      { id: 'model-b', label: 'Model B Ramah' }
    ], 'id model terpisah dari nama tampil');
    const migrasi = Gateway.cocokkanModel('DeepSeek V4.1 Flash (latest)', tes.models);
    assert.strictEqual(migrasi.model.id, 'deepseek-v4.1-flash', 'provider lama nama tampil termigrasi ke id');
    assert.strictEqual(migrasi.berubah, true);
    assert.strictEqual(permintaan[0].auth, 'Bearer ' + KEY);

    // System prompt dari skill ikut terkirim.
    const member = { id: 9, name: 'CommandCode', role: 'Custom · DeepSeek V4.1 Flash (latest)', kind: 'api', skillIds: [1] };
    const skills = [{ id: 1, name: 'Gaya Singkat', description: '', content: '# Gaya\nJawab maksimal dua kalimat.', source: 'manual', enabled: true }];
    const messages = [
      { role: 'system', content: SkillMd.systemPrompt(member, skills) },
      { role: 'user', content: 'Bos: halo' }
    ];
    const hasilChat = await Gateway.chatCompletion(fetch, provider, KEY, messages, 5000);
    assert.ok(hasilChat.balasan.includes('Halo dari model tiruan'));
    const payload = JSON.parse(permintaan[1].badan);
    assert.strictEqual(payload.model, 'deepseek-v4.1-flash', 'chat completions mengirim id, bukan nama tampil');
    assert.ok(payload.messages[0].content.includes('Jawab maksimal dua kalimat'), 'system prompt harus memuat isi skill');
    assert.ok(!permintaan[1].badan.includes(KEY), 'key tidak boleh masuk badan permintaan');

    // Error provider jadi pesan jelas.
    await assert.rejects(
      Gateway.chatCompletion(fetch, Object.assign({}, provider, { model: 'model-error' }), KEY, messages, 5000),
      /HTTP 429.*kuota habis/
    );
    // Error model tampil bersih tanpa awalan teknis IPC.
    await assert.rejects(
      Gateway.chatCompletion(fetch, Object.assign({}, provider, { model: 'DeepSeek V4.1 Flash (latest)' }), KEY, messages, 5000),
      (err) => {
        assert.ok(err.message.includes('Provider menolak model'), err.message);
        assert.ok(err.message.includes('Tes koneksi'), err.message);
        assert.ok(!err.message.includes('Error invoking remote method'), err.message);
        assert.ok(!err.message.includes('HTTP 400'), err.message);
        return true;
      }
    );
    assert.strictEqual(
      Gateway.pesanGalatBersih(new Error("Error invoking remote method 'provider:chat': Error: Provider membalas HTTP 400: Model x is not supported on this endpoint."), provider),
      'Provider menolak model "DeepSeek V4.1 Flash (latest) (deepseek-v4.1-flash)". Buka Provider API, klik Tes koneksi, lalu pilih model dari daftar yang muncul supaya id modelnya tepat.'
    );
    // Model kosong ditolak sebelum jaringan.
    await assert.rejects(
      Gateway.chatCompletion(fetch, Object.assign({}, provider, { model: '' }), KEY, messages, 5000),
      /Model provider belum dipilih/
    );
  } finally {
    server.close();
  }

  // Pemasangan di aplikasi: IPC main, preload satu arah, UI ada.
  const mainJs = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  const preloadJs = fs.readFileSync(path.join(__dirname, '../src/preload.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  assert.ok(mainJs.includes("ipcMain.handle('provider:chat'"), 'main harus menangani provider:chat');
  assert.ok(mainJs.includes('safeStorage.isEncryptionAvailable'), 'vault memakai safeStorage');
  assert.ok(preloadJs.includes('providerChat'), 'preload mengekspos providerChat');
  assert.ok(!preloadJs.includes('providerGetKey'), 'renderer tidak boleh punya jalur membaca key');
  assert.ok(html.includes('id="view-provider"') && html.includes('id="provider-list"'), 'menu Provider API harus ada');
  assert.ok(appJs.includes('tanyaAnggotaApi(m, g, teksUntukSasaran(m), lampiranKirim)'), 'ronde utama memanggil anggota API');
  assert.ok(appJs.includes('tanyaAnggotaApi(m, g, teksAntar, lampiranAsal'), 'router memanggil anggota API');
  assert.ok(appJs.includes('Provider API '), 'error provider tampil di feed');
  assert.ok(appJs.includes('Gateway.cocokkanModel(modelEl.value, models)'), 'Tes koneksi memigrasi nama tampil lama ke id');
  assert.ok(appJs.includes('label=\"') && appJs.includes('m.label'), 'pilihan model menampilkan nama ramah dengan nilai id');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8')).version, '1.0.86');

  console.log('SEMUA TES PROVIDER 1.0.52 LOLOS: id model terpisah dari nama tampil, migrasi provider lama, error 400 bersih, preset OpenRouter sampai Custom, preset lama jatuh ke Custom dengan base URL tersimpan, validasi, vault terenkripsi dan mode polos jujur, server tiruan /models + /chat/completions dengan system prompt skill, error HTTP jelas, key tidak bocor ke berkas/status/badan permintaan, IPC satu arah.');
}

main().catch((err) => { console.error(err); process.exit(1); });
