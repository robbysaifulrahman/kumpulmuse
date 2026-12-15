'use strict';
/*
 * API Gateway KumpulMuse (1.0.36): provider OpenAI-compatible
 * sebagai anggota grup. Modul murni tanpa Electron supaya bisa
 * diuji headless dan dipakai renderer (preset + validasi) maupun
 * proses main (panggilan HTTP + vault API key). API key tidak
 * pernah ditulis ke log oleh modul ini.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.Gateway = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const PRESET = [
    { id: '9router', nama: '9Router', baseUrl: 'http://localhost:20128/v1', butuhKey: false, catatan: 'Gateway lokal 9Router di komputer ini.' },
    { id: 'openrouter', nama: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', butuhKey: true, catatan: 'Satu key untuk banyak model.' },
    { id: 'openai', nama: 'OpenAI', baseUrl: 'https://api.openai.com/v1', butuhKey: true, catatan: 'API resmi OpenAI.' },
    { id: 'groq', nama: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', butuhKey: true, catatan: 'Model terbuka dengan latensi rendah.' },
    { id: 'deepseek', nama: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', butuhKey: true, catatan: 'API resmi DeepSeek.' },
    { id: 'gemini', nama: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', butuhKey: true, catatan: 'Gemini lewat permukaan OpenAI-compatible.' },
    { id: 'ollama', nama: 'Ollama', baseUrl: 'http://localhost:11434/v1', butuhKey: false, catatan: 'Model lokal lewat Ollama.' },
    { id: 'custom', nama: 'Custom', baseUrl: '', butuhKey: false, catatan: 'Endpoint OpenAI-compatible lain.' }
  ];

  function presetById(id) {
    return PRESET.find((p) => p.id === id) || PRESET[PRESET.length - 1];
  }

  function normalisasiBaseUrl(url) {
    let u = String(url == null ? '' : url).trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'http://' + u;
    return u.replace(/\/+$/, '');
  }

  function validasiProvider(p) {
    const nama = String((p && p.name) || '').trim();
    if (!nama) return { ok: false, galat: 'Nama tampil provider wajib diisi.' };
    if (nama.length > 40) return { ok: false, galat: 'Nama tampil maksimal 40 karakter.' };
    const baseUrl = normalisasiBaseUrl(p && p.baseUrl);
    if (!baseUrl) return { ok: false, galat: 'Base URL wajib diisi.' };
    try {
      const parsed = new URL(baseUrl);
      if (!/^https?:$/.test(parsed.protocol)) throw new Error('protokol');
    } catch (err) {
      return { ok: false, galat: 'Base URL tidak valid. Contoh: http://localhost:20128/v1' };
    }
    const model = String((p && p.model) || '').trim();
    return {
      ok: true,
      provider: {
        name: nama,
        preset: presetById(p && p.preset).id,
        baseUrl,
        model,
        enabled: !(p && p.enabled === false)
      }
    };
  }

  function headersUntuk(key) {
    const h = { 'content-type': 'application/json' };
    if (key) h.authorization = 'Bearer ' + key;
    return h;
  }

  function parseModels(data) {
    const daftar = data && Array.isArray(data.data) ? data.data : [];
    return daftar.map((m) => String((m && m.id) || '')).filter(Boolean).sort();
  }

  function ekstrakBalasan(data) {
    const pilihan = data && Array.isArray(data.choices) ? data.choices[0] : null;
    if (!pilihan) return '';
    const isi = pilihan.message && pilihan.message.content;
    if (typeof isi === 'string') return isi.trim();
    if (Array.isArray(isi)) {
      return isi.map((bagian) => (bagian && typeof bagian.text === 'string' ? bagian.text : '')).join('').trim();
    }
    if (typeof pilihan.text === 'string') return pilihan.text.trim();
    return '';
  }

  function pesanGalatHttp(status, data, teks) {
    const dariServer = data && data.error && (data.error.message || data.error.code);
    const ringkas = String(dariServer || teks || '').replace(/\s+/g, ' ').trim().slice(0, 240);
    return 'Provider membalas HTTP ' + status + (ringkas ? ': ' + ringkas : '.');
  }

  async function mintaJson(fetchImpl, url, options, timeoutMs) {
    const kontrol = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = kontrol ? setTimeout(() => kontrol.abort(), timeoutMs || 120000) : null;
    try {
      const res = await fetchImpl(url, Object.assign({}, options, kontrol ? { signal: kontrol.signal } : {}));
      const teks = await res.text();
      let data = null;
      try { data = teks ? JSON.parse(teks) : null; } catch (err) { data = null; }
      if (!res.ok) throw new Error(pesanGalatHttp(res.status, data, teks));
      if (!data) throw new Error('Provider membalas bukan JSON. Periksa base URL-nya.');
      return data;
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('Provider tidak menjawab dalam ' + Math.round((timeoutMs || 120000) / 1000) + ' detik.');
      }
      if (err && /fetch failed|ECONNREFUSED|ENOTFOUND|network/i.test(String(err.message || err))) {
        throw new Error('Tidak bisa menghubungi provider di ' + url.replace(/\/[^/]*$/, '') + '. Periksa base URL dan pastikan layanannya jalan.');
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function tesKoneksi(fetchImpl, provider, key, timeoutMs) {
    const base = normalisasiBaseUrl(provider && provider.baseUrl);
    const data = await mintaJson(fetchImpl, base + '/models', {
      method: 'GET',
      headers: headersUntuk(key)
    }, timeoutMs || 30000);
    return { ok: true, models: parseModels(data) };
  }

  async function chatCompletion(fetchImpl, provider, key, messages, timeoutMs) {
    const base = normalisasiBaseUrl(provider && provider.baseUrl);
    const model = String((provider && provider.model) || '').trim();
    if (!model) throw new Error('Model provider belum dipilih. Buka menu Provider API lalu isi modelnya.');
    const data = await mintaJson(fetchImpl, base + '/chat/completions', {
      method: 'POST',
      headers: headersUntuk(key),
      body: JSON.stringify({ model, messages, stream: false })
    }, timeoutMs || 120000);
    const balasan = ekstrakBalasan(data);
    if (!balasan) throw new Error('Provider membalas tanpa teks. Coba model lain atau periksa kuota provider.');
    return balasan;
  }

  /*
   * Vault API key di proses main. safeStorage Electron disuntikkan
   * sebagai { tersedia(), enkripsi(teks)->Buffer, dekripsi(Buffer)->teks }.
   * Berkas vault terpisah dari data aplikasi supaya renderer tidak
   * pernah menerima key atau blob enkripsinya. Bila enkripsi sistem
   * tidak tersedia, entri ditandai mode "polos" secara eksplisit dan
   * statusnya dilaporkan ke UI.
   */
  function buatVault(fsImpl, pathImpl, dir, safe) {
    const berkas = pathImpl.join(dir, 'provider-keys.json');
    function baca() {
      try {
        const data = JSON.parse(fsImpl.readFileSync(berkas, 'utf8'));
        return data && typeof data === 'object' ? data : {};
      } catch (err) {
        return {};
      }
    }
    function tulis(data) {
      fsImpl.mkdirSync(dir, { recursive: true });
      const tmp = berkas + '.tmp';
      fsImpl.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      try { fsImpl.chmodSync(tmp, 0o600); } catch (err) { /* Windows mengabaikan mode Unix */ }
      fsImpl.renameSync(tmp, berkas);
    }
    return {
      berkas,
      status(providerId) {
        const entri = baca()[String(providerId)];
        if (!entri) return { ada: false, terenkripsi: false };
        return { ada: true, terenkripsi: entri.mode === 'safe' };
      },
      simpan(providerId, key) {
        const data = baca();
        if (!key) {
          delete data[String(providerId)];
          tulis(data);
          return { ada: false, terenkripsi: false };
        }
        if (safe && safe.tersedia()) {
          data[String(providerId)] = { mode: 'safe', nilai: safe.enkripsi(key).toString('base64') };
        } else {
          data[String(providerId)] = { mode: 'polos', nilai: Buffer.from(key, 'utf8').toString('base64') };
        }
        tulis(data);
        return this.status(providerId);
      },
      ambil(providerId) {
        const entri = baca()[String(providerId)];
        if (!entri) return '';
        if (entri.mode === 'safe') {
          if (!safe || !safe.tersedia()) throw new Error('Enkripsi sistem tidak tersedia, API key tersimpan tidak bisa dibuka di perangkat ini.');
          return safe.dekripsi(Buffer.from(entri.nilai, 'base64'));
        }
        return Buffer.from(entri.nilai, 'base64').toString('utf8');
      },
      hapus(providerId) {
        const data = baca();
        delete data[String(providerId)];
        tulis(data);
      }
    };
  }

  return {
    PRESET,
    presetById,
    normalisasiBaseUrl,
    validasiProvider,
    headersUntuk,
    parseModels,
    ekstrakBalasan,
    tesKoneksi,
    chatCompletion,
    buatVault
  };
});
