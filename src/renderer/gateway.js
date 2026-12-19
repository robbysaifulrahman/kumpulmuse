'use strict';
/*
 * API Gateway KumpulMuse (1.0.53): provider OpenAI-compatible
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
      return { ok: false, galat: 'Base URL tidak valid. Contoh: http://localhost:11434/v1' };
    }
    const model = String((p && p.model) || '').trim();
    const modelLabel = String((p && p.modelLabel) || '').trim();
    return {
      ok: true,
      provider: {
        name: nama,
        preset: presetById(p && p.preset).id,
        baseUrl,
        model,
        modelLabel: modelLabel && modelLabel !== model ? modelLabel : '',
        enabled: !(p && p.enabled === false)
      }
    };
  }

  function headersUntuk(key) {
    const h = { 'content-type': 'application/json' };
    if (key) h.authorization = 'Bearer ' + key;
    return h;
  }

  function teksModel(nilai) {
    return typeof nilai === 'string' || typeof nilai === 'number' ? String(nilai).trim() : '';
  }

  /*
   * Daftar model gateway sering memisahkan id teknis dari nama
   * tampil. Nilai yang dikirim ke chat completions selalu id.
   * Nama tampil hanya label pilihan di form dan sidebar.
   */
  function parseModels(data) {
    const daftar = Array.isArray(data) ? data
      : data && Array.isArray(data.data) ? data.data
      : data && Array.isArray(data.models) ? data.models : [];
    const terlihat = new Set();
    const hasil = [];
    daftar.forEach((m) => {
      let id = '';
      let label = '';
      if (typeof m === 'string' || typeof m === 'number') {
        id = teksModel(m);
        label = id;
      } else if (m && typeof m === 'object') {
        id = teksModel(m.id) || teksModel(m.model_id) || teksModel(m.modelId) || teksModel(m.model) || teksModel(m.name);
        label = teksModel(m.display_name) || teksModel(m.displayName) || teksModel(m.label) ||
          teksModel(m.title) || teksModel(m.name) || id;
      }
      if (!id || terlihat.has(id)) return;
      terlihat.add(id);
      hasil.push({ id, label: label || id });
    });
    return hasil.sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
  }

  function kunciModel(teks) {
    return String(teks || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  }

  function cocokkanModel(tersimpan, models) {
    const nilai = String(tersimpan || '').trim();
    const daftar = Array.isArray(models) ? models : [];
    if (!nilai) return { model: null, berubah: false };
    let cocok = daftar.find((m) => m && m.id === nilai);
    if (!cocok) cocok = daftar.find((m) => m && String(m.label || '').trim() === nilai);
    if (!cocok) {
      const kunci = kunciModel(nilai);
      cocok = daftar.find((m) => m && (kunciModel(m.id) === kunci || kunciModel(m.label) === kunci));
    }
    return cocok ? { model: cocok, berubah: cocok.id !== nilai } : { model: null, berubah: false };
  }

  function pesanGalatBersih(err, provider) {
    let teks = String((err && err.message) || err || '').trim();
    teks = teks.replace(/^Error invoking remote method '[^']+':\s*/i, '');
    teks = teks.replace(/^Error:\s*/i, '');
    const model = String((provider && provider.model) || '').trim();
    const label = String((provider && provider.modelLabel) || '').trim();
    const namaModel = label && model && label !== model ? label + ' (' + model + ')' : (label || model);
    if (/image|vision|multimodal|modalit/i.test(teks) && /not supported|unsupported|invalid|tidak didukung/i.test(teks)) {
      return 'Provider atau model ini menolak gambar. Pilih model yang mendukung gambar, atau kirim pesannya tanpa gambar.';
    }
    if (/not supported on this endpoint|model[^.]*not (?:found|supported|available)|unknown model|invalid model/i.test(teks)) {
      return 'Provider menolak model ' + (namaModel ? '"' + namaModel + '"' : 'yang dipilih') +
        '. Buka Provider API, klik Tes koneksi, lalu pilih model dari daftar yang muncul supaya id modelnya tepat.';
    }
    return teks || 'Provider gagal menjawab. Periksa base URL, API key, dan modelnya di menu Provider API.';
  }

  /* Balasan rinci: teks plus gambar, video, dan dokumen
   * dari bagian konten provider dan tautan berkas di teks. */
  const EKSTENSI_DOKUMEN = ['md', 'zip', 'pdf', 'txt', 'docx', 'xlsx', 'pptx', 'csv', 'json'];
  const MIME_DOKUMEN = {
    md: 'text/markdown', zip: 'application/zip', pdf: 'application/pdf',
    txt: 'text/plain', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    csv: 'text/csv', json: 'application/json'
  };
  function ekstensiDari(nilai) {
    return (String(nilai || '').toLowerCase().match(/\.([a-z0-9]+)(?:\?|#|$)/) || [])[1] || '';
  }
  function namaDariUrl(url, cadangan) {
    try {
      const jalur = new URL(String(url)).pathname;
      const nama = decodeURIComponent(jalur.split('/').filter(Boolean).pop() || '');
      if (nama && /\.[a-z0-9]+$/i.test(nama)) return nama.slice(0, 160);
    } catch (err) { /* data URL dan URL rusak memakai cadangan */ }
    return cadangan;
  }
  function lampiranDariUrl(url, nomor, namaUsulan, mimeUsulan) {
    const bersih = String(url || '').trim();
    if (!bersih) return null;
    const video = /\.(mp4|webm|mov)(\?|#|$)/i.test(bersih);
    const dokumen = EKSTENSI_DOKUMEN.includes(ekstensiDari(bersih)) ||
      EKSTENSI_DOKUMEN.includes(ekstensiDari(namaUsulan));
    const ext = ekstensiDari(bersih) || ekstensiDari(namaUsulan) ||
      (video ? 'mp4' : dokumen ? 'pdf' : 'png');
    const awalan = video ? 'video-provider-' : dokumen ? 'dokumen-provider-' : 'gambar-provider-';
    const nama = namaUsulan && /\.[a-z0-9]+$/i.test(namaUsulan)
      ? String(namaUsulan).slice(0, 160)
      : namaDariUrl(bersih, awalan + nomor + '.' + ext);
    return {
      name: nama,
      mime: mimeUsulan || (video ? 'video/' + ext.replace('mov', 'quicktime')
        : dokumen ? MIME_DOKUMEN[ext] || 'application/octet-stream'
        : 'image/' + ext.replace('jpg', 'jpeg')),
      dataUrl: bersih.indexOf('data:') === 0 ? bersih : '',
      url: bersih.indexOf('data:') === 0 ? '' : bersih,
      jenis: video ? 'video' : dokumen ? 'dokumen' : 'gambar'
    };
  }
  function ekstrakBalasanDetail(data) {
    const pilihan = data && Array.isArray(data.choices) ? data.choices[0] : null;
    if (!pilihan) return { balasan: '', attachment: null, attachments: [] };
    const pesan = pilihan.message || {};
    const isi = pesan.content;
    let teks = '';
    const lampiran = [];
    const tambah = (url, nama, mime) => {
      const att = lampiranDariUrl(url, lampiran.length + 1, nama, mime);
      if (att && !lampiran.some((x) => (x.url || x.dataUrl) === (att.url || att.dataUrl))) lampiran.push(att);
    };
    const tambahBagian = (bagian) => {
      if (!bagian || typeof bagian !== 'object') return;
      if (typeof bagian.text === 'string') teks += bagian.text;
      const gambar = bagian.image_url && (bagian.image_url.url || bagian.image_url);
      if (typeof gambar === 'string') tambah(gambar);
      if (typeof bagian.image === 'string') tambah(bagian.image);
      if (bagian.b64_json) tambah('data:image/png;base64,' + bagian.b64_json);
      const berkas = bagian.file || bagian.document || bagian.attachment || {};
      const urlBerkas = bagian.file_url || bagian.document_url || bagian.url ||
        berkas.url || berkas.file_url || berkas.document_url;
      const namaBerkas = bagian.filename || bagian.name || berkas.filename || berkas.name;
      const mimeBerkas = bagian.mime_type || bagian.mime || berkas.mime_type || berkas.mime;
      if (typeof urlBerkas === 'string' &&
          (/\.(png|jpe?g|webp|gif|mp4|webm|mov|md|zip|pdf|txt|docx|xlsx|pptx|csv|json)(\?|#|$)/i.test(urlBerkas) ||
           EKSTENSI_DOKUMEN.includes(ekstensiDari(namaBerkas)))) {
        tambah(urlBerkas, namaBerkas, mimeBerkas);
      }
      const dataBerkas = bagian.file_data || bagian.data || berkas.file_data || berkas.data;
      if (typeof dataBerkas === 'string' && dataBerkas.indexOf('data:') === 0) {
        tambah(dataBerkas, namaBerkas, mimeBerkas);
      }
    };
    if (typeof isi === 'string') teks = isi;
    else if (Array.isArray(isi)) isi.forEach(tambahBagian);
    if (!teks && typeof pilihan.text === 'string') teks = pilihan.text;
    [pesan.images, pilihan.images, pesan.files, pesan.documents,
     pesan.attachments, pilihan.files, pilihan.attachments,
     data.images, data.files, data.documents, data.attachments].forEach((daftar) => {
      if (!Array.isArray(daftar)) return;
      daftar.forEach((x) => {
        if (typeof x === 'string') tambah(x);
        else if (x && x.b64_json) tambah('data:image/png;base64,' + x.b64_json);
        else if (x && typeof x === 'object') tambahBagian(x);
      });
    });
    const tautanBerkas = teks.match(/https?:\/\/[^\s)"']+\.(?:png|jpe?g|webp|gif|mp4|webm|mov|md|zip|pdf|txt|docx|xlsx|pptx|csv|json)(?:\?[^\s)"']*)?/gi) || [];
    tautanBerkas.forEach((url) => tambah(url));
    /* Function calling (1.0.68): permintaan tool plugin MCP
     * dari anggota Provider API. Argumen JSON diurai di sini,
     * eksekusi dan izinnya urusan app.js. */
    const toolCalls = (Array.isArray(pesan.tool_calls) ? pesan.tool_calls : [])
      .map((tc, i) => {
        const fn = (tc && tc.function) || {};
        let argumen = {};
        try {
          argumen = typeof fn.arguments === 'string'
            ? JSON.parse(fn.arguments || '{}') : (fn.arguments || {});
        } catch (err) { argumen = {}; }
        return {
          id: String((tc && tc.id) || ('tool-' + i)),
          name: String(fn.name || ''),
          argumen: argumen && typeof argumen === 'object' ? argumen : {}
        };
      })
      .filter((tc) => tc.name);
    return {
      balasan: teks.trim(),
      attachment: lampiran[0] || null,
      attachments: lampiran.slice(1),
      toolCalls
    };
  }
  function ekstrakBalasan(data) {
    return ekstrakBalasanDetail(data).balasan;
  }
  function teksDariDataUrl(dataUrl) {
    const cocok = /^data:[^;,]*;base64,([\s\S]*)$/.exec(String(dataUrl || ''));
    if (!cocok) return '';
    try {
      if (typeof Buffer !== 'undefined') {
        return Buffer.from(cocok[1], 'base64').toString('utf8');
      }
      const biner = atob(cocok[1]);
      const byte = new Uint8Array(biner.length);
      for (let i = 0; i < biner.length; i++) byte[i] = biner.charCodeAt(i);
      return new TextDecoder('utf-8').decode(byte);
    } catch (err) {
      return '';
    }
  }
  /* Konten pesan berlampiran OpenAI-compatible. Gambar
   * memakai image_url. Markdown, teks, CSV, dan JSON ikut
   * sebagai konteks teks. PDF, ZIP, dan dokumen kantor
   * tidak dikirim sebagai isi biner ke provider yang belum
   * tentu mendukungnya. Pesan menyebut batas itu dan
   * membawa tautan Drive bila berkasnya sudah di Drive. */
  function kontenDenganLampiran(teks, att) {
    const dasar = teks || 'Lihat lampiran ini.';
    if (!att) return dasar;
    const mime = String(att.mime || '').toLowerCase();
    const ekst = ekstensiDari(att.name);
    if (mime.indexOf('image/') === 0 && (att.dataUrl || att.url)) {
      return [
        { type: 'text', text: dasar },
        { type: 'image_url', image_url: { url: att.dataUrl || att.url } }
      ];
    }
    if (att.jenis === 'video' || mime.indexOf('video/') === 0) {
      return att.url ? dasar + '\n\nVideo terlampir di Google Drive: ' + att.url : dasar;
    }
    if (['md', 'txt', 'csv', 'json'].includes(ekst) || mime.indexOf('text/') === 0 ||
        mime === 'application/json') {
      const isi = String(att.isiTeks || att.cuplikan || teksDariDataUrl(att.dataUrl) || '')
        .slice(0, 120000);
      return dasar + '\n\nDokumen terlampir: "' + (att.name || 'dokumen') + '"' +
        (att.url ? '\nTautan Google Drive: ' + att.url : '') +
        (isi ? '\n\nIsi dokumen:\n' + isi : '\nIsi dokumen tidak terbaca sebagai teks.');
    }
    if (att.jenis === 'dokumen' || EKSTENSI_DOKUMEN.includes(ekst)) {
      return dasar + '\n\nDokumen terlampir: "' + (att.name || 'dokumen') + '". ' +
        'Provider API ini tidak menerima isi berkas ' + (ekst ? ekst.toUpperCase() : 'ini') +
        ' secara langsung, jadi isinya belum terbaca oleh anggota API.' +
        (att.url ? ' Berkasnya ada di Google Drive: ' + att.url
          : ' Tautkan Google Drive di Pengaturan supaya berkas besar tersimpan sebagai tautan, atau kirim versi Markdown atau teksnya.');
    }
    return dasar;
  }
  function kontenDenganGambar(teks, att) {
    return kontenDenganLampiran(teks, att);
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
      if (!res.ok) {
        const galat = new Error(pesanGalatHttp(res.status, data, teks));
        galat.status = res.status;
        throw galat;
      }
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

  async function chatCompletion(fetchImpl, provider, key, messages, timeoutMs, opsi) {
    const base = normalisasiBaseUrl(provider && provider.baseUrl);
    const model = String((provider && provider.model) || '').trim();
    if (!model) throw new Error('Model provider belum dipilih. Buka menu Provider API lalu isi modelnya.');
    const badan = { model, messages, stream: false };
    const tools = opsi && Array.isArray(opsi.tools) ? opsi.tools : [];
    if (tools.length) {
      badan.tools = tools;
      badan.tool_choice = 'auto';
    }
    let data;
    try {
      data = await mintaJson(fetchImpl, base + '/chat/completions', {
        method: 'POST',
        headers: headersUntuk(key),
        body: JSON.stringify(badan)
      }, timeoutMs || 120000);
    } catch (err) {
      /* Provider yang tidak mendukung function calling
       * menolak field tools. Panggilan diulang tanpa tools,
       * agent memakai format teks blok tool sebagai cadangan. */
      if (tools.length && err && err.status >= 400 && err.status < 500) {
        delete badan.tools;
        delete badan.tool_choice;
        data = await mintaJson(fetchImpl, base + '/chat/completions', {
          method: 'POST',
          headers: headersUntuk(key),
          body: JSON.stringify(badan)
        }, timeoutMs || 120000).catch((err2) => {
          throw new Error(pesanGalatBersih(err2, provider));
        });
      } else {
        throw new Error(pesanGalatBersih(err, provider));
      }
    }
    const hasil = ekstrakBalasanDetail(data);
    if (!hasil.balasan && !hasil.attachment && !(hasil.toolCalls || []).length) {
      throw new Error('Provider membalas tanpa teks. Coba model lain atau periksa kuota provider.');
    }
    return hasil;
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
    cocokkanModel,
    pesanGalatBersih,
    ekstrakBalasan,
    ekstrakBalasanDetail,
    kontenDenganGambar,
    kontenDenganLampiran,
    tesKoneksi,
    chatCompletion,
    buatVault
  };
});
