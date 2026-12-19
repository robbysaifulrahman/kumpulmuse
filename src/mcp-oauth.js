'use strict';
/*
 * Klien OAuth MCP KumpulMuse (1.0.79). Hidup di proses main.
 *
 * Alurnya mengikuti OAuth untuk MCP: baca metadata protected
 * resource dari tantangan WWW-Authenticate, ambil
 * authorization_servers, baca metadata authorization server,
 * daftar klien dinamis bila didukung, lalu authorization code
 * dengan PKCE dan redirect loopback lokal. Browser hanya
 * membuka halaman otorisasi resmi. Halaman JSON metadata
 * tidak pernah dibuka di browser.
 *
 * Server tanpa pendaftaran klien dinamis, contohnya GitHub,
 * berhenti dengan penanda perluTokenManual. Pengguna memakai
 * token akses pribadi lewat header Authorization yang
 * tersimpan terenkripsi di vault proses main.
 */
const crypto = require('crypto');
const http = require('http');

const BATAS_METADATA = 20000;
const BATAS_MASUK = 5 * 60 * 1000;

function urlAman(nilai, izinkanLokal) {
  let u = null;
  try { u = new URL(String(nilai || '')); } catch (err) { return null; }
  if (u.protocol === 'https:') return u;
  if (izinkanLokal && u.protocol === 'http:' &&
      ['127.0.0.1', 'localhost', '::1'].includes(u.hostname)) return u;
  return null;
}

function tanpaGarisAkhir(s) {
  return String(s || '').replace(/\/+$/, '');
}

/* Kandidat alamat metadata protected resource. Tantangan
 * WWW-Authenticate membawa alamat persisnya, itu yang utama.
 * Cadangannya pola well known dengan dan tanpa jalur MCP. */
function kandidatMetadataResource(alamatMcp, alamatDariTantangan) {
  const daftar = [];
  const dariTantangan = urlAman(alamatDariTantangan, true);
  if (dariTantangan) daftar.push(dariTantangan.toString());
  const asal = urlAman(alamatMcp, true);
  if (asal) {
    const jalur = asal.pathname.replace(/\/+$/, '');
    if (jalur && jalur !== '/') {
      daftar.push(asal.origin + '/.well-known/oauth-protected-resource' + jalur);
    }
    daftar.push(asal.origin + '/.well-known/oauth-protected-resource');
  }
  return Array.from(new Set(daftar));
}

/* Kandidat metadata authorization server. Pola RFC 8414
 * menaruh well known di depan jalur issuer, contoh issuer
 * https://github.com/login/oauth menjadi
 * https://github.com/.well-known/oauth-authorization-server/login/oauth.
 * Pola OpenID Connect ikut dicoba sebagai cadangan. */
function kandidatMetadataServer(issuer) {
  const u = urlAman(issuer, true);
  if (!u) return [];
  const jalur = u.pathname.replace(/\/+$/, '');
  const daftar = [
    u.origin + '/.well-known/oauth-authorization-server' + jalur,
    u.origin + '/.well-known/openid-configuration' + jalur
  ];
  if (jalur) {
    daftar.push(tanpaGarisAkhir(issuer) + '/.well-known/oauth-authorization-server');
    daftar.push(tanpaGarisAkhir(issuer) + '/.well-known/openid-configuration');
  }
  return Array.from(new Set(daftar));
}

async function ambilJson(fetchImpl, alamat, opsi) {
  const pengendali = new AbortController();
  const timer = setTimeout(() => pengendali.abort(), BATAS_METADATA);
  let resp;
  try {
    resp = await fetchImpl(alamat, Object.assign({
      headers: { accept: 'application/json' },
      signal: pengendali.signal
    }, opsi || {}));
  } catch (err) {
    clearTimeout(timer);
    throw new Error('Alamat ' + alamat + ' tidak terjangkau: ' + err.message);
  }
  clearTimeout(timer);
  const teks = await resp.text();
  let data = null;
  try { data = teks ? JSON.parse(teks) : null; } catch (err) { data = null; }
  return { status: resp.status, ok: resp.ok, data, teks };
}

async function bacaMetadataResource(fetchImpl, plugin, tantangan) {
  const kandidat = kandidatMetadataResource(
    plugin.alamat, tantangan && tantangan.resourceMetadata);
  let galatTerakhir = null;
  for (const alamat of kandidat) {
    try {
      const hasil = await ambilJson(fetchImpl, alamat);
      if (hasil.ok && hasil.data &&
          Array.isArray(hasil.data.authorization_servers) &&
          hasil.data.authorization_servers.length) {
        return hasil.data;
      }
      galatTerakhir = new Error('Metadata di ' + alamat +
        ' tidak menyebut authorization server.');
    } catch (err) { galatTerakhir = err; }
  }
  throw galatTerakhir || new Error(
    'Metadata OAuth server MCP tidak terbaca. Periksa alamat pluginnya.');
}

async function bacaMetadataServer(fetchImpl, issuer) {
  let galatTerakhir = null;
  for (const alamat of kandidatMetadataServer(issuer)) {
    try {
      const hasil = await ambilJson(fetchImpl, alamat);
      if (!hasil.ok || !hasil.data) continue;
      const data = hasil.data;
      if (!urlAman(data.authorization_endpoint, true) ||
          !urlAman(data.token_endpoint, true)) continue;
      if (data.issuer &&
          tanpaGarisAkhir(data.issuer) !== tanpaGarisAkhir(issuer)) continue;
      return data;
    } catch (err) { galatTerakhir = err; }
  }
  throw galatTerakhir || new Error(
    'Metadata authorization server ' + issuer + ' tidak terbaca.');
}

function buatPkce() {
  const verifier = crypto.randomBytes(48).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

/* Server loopback penangkap kode otorisasi. Port pilihan
 * dipakai ulang dari pendaftaran klien sebelumnya supaya
 * redirect_uri tetap sama, port acak bila belum ada. */
function mulaiLoopback(portPilihan) {
  return new Promise((selesai, tolak) => {
    const server = http.createServer();
    const coba = (port) => {
      server.once('error', (err) => {
        if (port && err.code === 'EADDRINUSE') { coba(0); return; }
        tolak(err);
      });
      server.listen(port || 0, '127.0.0.1', () => {
        server.removeAllListeners('error');
        selesai({
          server,
          redirectUri: 'http://127.0.0.1:' + server.address().port + '/callback'
        });
      });
    };
    coba(portPilihan || 0);
  });
}

function halamanSelesai(judul, isi) {
  return '<!doctype html><html lang="id"><head><meta charset="utf-8">' +
    '<title>' + judul + '</title></head>' +
    '<body style="font-family:system-ui,sans-serif;background:#0b0f0e;color:#e8f0ee;' +
    'display:grid;place-items:center;min-height:100vh;margin:0">' +
    '<main style="max-width:420px;padding:32px;text-align:center">' +
    '<h1 style="font-size:22px">' + judul + '</h1><p>' + isi + '</p>' +
    '</main></body></html>';
}

function tungguKode(server, state, batasMs, daftarBatal) {
  return new Promise((selesai, tolak) => {
    const timer = setTimeout(() => {
      bersih();
      tolak(new Error('Masuk OAuth belum selesai dalam lima menit. Tekan Hubungkan untuk mencoba lagi.'));
    }, batasMs || BATAS_MASUK);
    function bersih() {
      clearTimeout(timer);
      server.removeAllListeners('request');
      try { server.close(); } catch (err) { /* sudah tutup */ }
    }
    if (daftarBatal) {
      daftarBatal.batal = () => {
        bersih();
        const err = new Error('Masuk OAuth dibatalkan.');
        err.dibatalkan = true;
        tolak(err);
      };
    }
    server.on('request', (req, res) => {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      if (u.pathname !== '/callback') {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Tidak ditemukan.');
        return;
      }
      const galat = u.searchParams.get('error');
      if (galat) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(halamanSelesai('Masuk belum selesai',
          'Server menolak masuk. Kembali ke KumpulMuse lalu coba lagi.'));
        bersih();
        tolak(new Error('Server menolak masuk OAuth: ' +
          (u.searchParams.get('error_description') || galat)));
        return;
      }
      if (u.searchParams.get('state') !== state) {
        res.writeHead(400, { 'content-type': 'text/html; charset=utf-8' });
        res.end(halamanSelesai('Masuk belum selesai',
          'Kode masuk tidak cocok dengan permintaan aplikasi. Kembali ke KumpulMuse lalu coba lagi.'));
        bersih();
        tolak(new Error('Kode masuk OAuth tidak cocok dengan permintaan aplikasi. Coba lagi.'));
        return;
      }
      const code = u.searchParams.get('code');
      if (!code) {
        res.writeHead(400, { 'content-type': 'text/html; charset=utf-8' });
        res.end(halamanSelesai('Masuk belum selesai',
          'Server tidak memberi kode masuk. Kembali ke KumpulMuse lalu coba lagi.'));
        bersih();
        tolak(new Error('Server tidak memberi kode masuk OAuth. Coba lagi.'));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(halamanSelesai('Masuk selesai',
        'Kembali ke KumpulMuse. Plugin sedang dihubungkan.'));
      bersih();
      selesai(code);
    });
  });
}

async function daftarKlien(fetchImpl, metadataServer, redirectUri, scope) {
  const alamat = urlAman(metadataServer.registration_endpoint, true);
  if (!alamat) return null;
  const metode = Array.isArray(metadataServer.token_endpoint_auth_methods_supported)
    ? metadataServer.token_endpoint_auth_methods_supported : [];
  const badan = {
    client_name: 'KumpulMuse',
    redirect_uris: [redirectUri],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: metode.includes('none') || !metode.length
      ? 'none' : metode[0]
  };
  if (scope) badan.scope = scope;
  const hasil = await ambilJson(fetchImpl, alamat.toString(), {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(badan)
  });
  if (!hasil.ok || !hasil.data || !hasil.data.client_id) {
    throw new Error('Pendaftaran klien OAuth ditolak server (HTTP ' + hasil.status + ').');
  }
  return {
    clientId: String(hasil.data.client_id),
    clientSecret: hasil.data.client_secret ? String(hasil.data.client_secret) : '',
    redirectUri
  };
}

async function mintaToken(fetchImpl, metadataServer, klien, kolom) {
  const badan = new URLSearchParams(Object.assign({
    client_id: klien.clientId
  }, kolom));
  if (klien.clientSecret) badan.set('client_secret', klien.clientSecret);
  const hasil = await ambilJson(fetchImpl, metadataServer.token_endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json'
    },
    body: badan.toString()
  });
  if (!hasil.ok || !hasil.data || !hasil.data.access_token) {
    const sebab = hasil.data &&
      (hasil.data.error_description || hasil.data.error);
    throw new Error('Penukaran token OAuth gagal (HTTP ' + hasil.status + ')' +
      (sebab ? ': ' + String(sebab).slice(0, 200) : '.'));
  }
  return hasil.data;
}

function tokenDariBalasan(data, lama) {
  return {
    accessToken: String(data.access_token),
    refreshToken: data.refresh_token
      ? String(data.refresh_token)
      : ((lama && lama.refreshToken) || ''),
    kedaluwarsaPada: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    scope: data.scope || (lama && lama.scope) || ''
  };
}

/* Alur masuk penuh. opsi: fetchImpl, bukaBrowser(url),
 * klienTersimpan, simpanKlien(klien), daftarBatal.
 * Mengembalikan catatan token siap simpan di vault. */
async function masukOauth(plugin, tantangan, opsi) {
  const fetchImpl = (opsi && opsi.fetchImpl) || fetch;
  const bukaBrowser = opsi && opsi.bukaBrowser;
  if (!bukaBrowser) throw new Error('Browser sistem tidak tersedia untuk masuk OAuth.');
  const metadataResource = await bacaMetadataResource(fetchImpl, plugin, tantangan);
  const issuer = String(metadataResource.authorization_servers[0]);
  const metadataServer = await bacaMetadataServer(fetchImpl, issuer);
  const scope = String((tantangan && tantangan.scope) ||
    (Array.isArray(metadataResource.scopes_supported)
      ? metadataResource.scopes_supported.join(' ') : '')).trim();
  const resource = String(metadataResource.resource || plugin.alamat);

  if (!metadataServer.registration_endpoint &&
      !(opsi && opsi.klienTersimpan && opsi.klienTersimpan.clientId)) {
    const err = new Error(
      'Server ' + plugin.name + ' tidak mendukung pendaftaran klien otomatis. ' +
      'Buat token akses pribadi di layanan itu, lalu tempel pada kolom token di kartu plugin ini. ' +
      'Token tersimpan terenkripsi dan dipakai sebagai header Authorization.');
    err.perluTokenManual = true;
    throw err;
  }

  const tersimpan = (opsi && opsi.klienTersimpan) || null;
  let portPilihan = 0;
  if (tersimpan && tersimpan.redirectUri) {
    try { portPilihan = Number(new URL(tersimpan.redirectUri).port) || 0; }
    catch (err) { portPilihan = 0; }
  }
  const { server, redirectUri } = await mulaiLoopback(portPilihan);
  try {
    let klien = tersimpan;
    if (!klien || !klien.clientId || klien.redirectUri !== redirectUri) {
      klien = await daftarKlien(fetchImpl, metadataServer, redirectUri, scope);
      if (!klien) {
        const err = new Error(
          'Server ' + plugin.name + ' tidak mendukung pendaftaran klien otomatis. ' +
          'Buat token akses pribadi di layanan itu, lalu tempel pada kolom token di kartu plugin ini.');
        err.perluTokenManual = true;
        throw err;
      }
      if (opsi && opsi.simpanKlien) opsi.simpanKlien(klien);
    }
    const pkce = buatPkce();
    const state = crypto.randomBytes(24).toString('base64url');
    const url = new URL(metadataServer.authorization_endpoint);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', klien.clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('state', state);
    url.searchParams.set('code_challenge', pkce.challenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('resource', resource);
    if (scope) url.searchParams.set('scope', scope);
    const tunggu = tungguKode(server, state, opsi && opsi.batasMs,
      opsi && opsi.daftarBatal);
    /* Browser hanya membuka halaman otorisasi resmi ini. */
    await bukaBrowser(url.toString());
    const code = await tunggu;
    const data = await mintaToken(fetchImpl, metadataServer, klien, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      code_verifier: pkce.verifier,
      resource
    });
    return Object.assign(tokenDariBalasan(data, null), {
      clientId: klien.clientId,
      clientSecret: klien.clientSecret || '',
      redirectUri,
      tokenEndpoint: metadataServer.token_endpoint,
      issuer,
      resource
    });
  } catch (err) {
    try { server.close(); } catch (e) { /* sudah tutup */ }
    throw err;
  }
}

async function segarkanToken(fetchImpl, catatan) {
  if (!catatan || !catatan.refreshToken || !catatan.tokenEndpoint ||
      !catatan.clientId) return null;
  const data = await mintaToken(fetchImpl || fetch,
    { token_endpoint: catatan.tokenEndpoint },
    { clientId: catatan.clientId, clientSecret: catatan.clientSecret || '' },
    {
      grant_type: 'refresh_token',
      refresh_token: catatan.refreshToken,
      resource: catatan.resource || ''
    });
  return Object.assign({}, catatan, tokenDariBalasan(data, catatan));
}

module.exports = {
  kandidatMetadataResource, kandidatMetadataServer,
  bacaMetadataResource, bacaMetadataServer,
  buatPkce, masukOauth, segarkanToken, urlAman
};
