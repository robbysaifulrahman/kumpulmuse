'use strict';
/*
 * Google Drive KumpulMuse (1.0.53): video hasil kerja agent
 * dan video kiriman Bos disimpan di folder KumpulMuse pada
 * Drive akun pengguna, riwayat lokal hanya menyimpan tautan
 * dan metadata. OAuth resmi Google alur loopback untuk
 * aplikasi desktop, scope drive.file supaya aplikasi hanya
 * menyentuh berkas yang dibuatnya sendiri. Client ID dan
 * secret milik developer diisi pengguna di Pengaturan dan
 * tersimpan terenkripsi di proses main, tidak ditanam di kode.
 */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

function urlOtorisasi(clientId, redirectUri, state) {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state: state || ''
  });
  return AUTH_URL + '?' + q.toString();
}

async function minta(fetchImpl, url, options) {
  const res = await fetchImpl(url, options || {});
  const teks = await res.text();
  let data = null;
  try { data = teks ? JSON.parse(teks) : null; } catch (err) { data = null; }
  if (!res.ok) {
    const pesan = data && data.error && (data.error.message || data.error_description || data.error);
    throw new Error('Google membalas ' + res.status + (pesan ? ': ' + String(pesan).slice(0, 200) : '.'));
  }
  return data || {};
}

function badanForm(obj) {
  return new URLSearchParams(obj).toString();
}

async function tukarKode(fetchImpl, kredensial, code, redirectUri) {
  const data = await minta(fetchImpl, TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: badanForm({
      code,
      client_id: kredensial.clientId,
      client_secret: kredensial.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    })
  });
  if (!data.access_token) throw new Error('Google tidak memberi token akses. Coba tautkan lagi.');
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    kedaluwarsaPada: Date.now() + (Number(data.expires_in) || 3600) * 1000
  };
}

async function segarkanToken(fetchImpl, kredensial, refreshToken) {
  const data = await minta(fetchImpl, TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: badanForm({
      refresh_token: refreshToken,
      client_id: kredensial.clientId,
      client_secret: kredensial.clientSecret,
      grant_type: 'refresh_token'
    })
  });
  if (!data.access_token) throw new Error('Sesi Google Drive kedaluwarsa. Tautkan akun lagi di Pengaturan.');
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    kedaluwarsaPada: Date.now() + (Number(data.expires_in) || 3600) * 1000
  };
}

async function infoAkun(fetchImpl, accessToken) {
  const data = await minta(fetchImpl, API + '/about?fields=user(displayName,emailAddress)', {
    headers: { authorization: 'Bearer ' + accessToken }
  });
  const user = data.user || {};
  return { nama: user.displayName || '', email: user.emailAddress || '' };
}

async function pastikanFolder(fetchImpl, accessToken, namaFolder, folderIndukId) {
  const nama = namaFolder || 'KumpulMuse';
  const syaratInduk = folderIndukId
    ? " and '" + String(folderIndukId).replace(/'/g, "\\'") + "' in parents"
    : '';
  const q = encodeURIComponent(
    "name = '" + nama.replace(/'/g, "\\'") +
    "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false" + syaratInduk);
  const daftar = await minta(fetchImpl, API + '/files?q=' + q + '&fields=files(id,name)', {
    headers: { authorization: 'Bearer ' + accessToken }
  });
  if (daftar.files && daftar.files.length) return daftar.files[0].id;
  const dibuat = await minta(fetchImpl, API + '/files?fields=id,name', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + accessToken,
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      name: nama, mimeType: 'application/vnd.google-apps.folder',
      parents: folderIndukId ? [folderIndukId] : []
    })
  });
  return dibuat.id;
}

/* Unggah satu berkas video: multipart untuk berkas kecil,
 * sesi resumable untuk berkas besar. Sesudah terunggah,
 * izin baca siapa pun yang punya tautan dipasang supaya
 * tautannya bisa dibuka agent dan perangkat lain. */
async function unggahBerkas(fetchImpl, accessToken, berkas, folderId) {
  const metadata = { name: berkas.name, parents: folderId ? [folderId] : [] };
  let hasil;
  if (berkas.data.length <= 5 * 1024 * 1024) {
    const batas = 'kumpulmuse-' + Date.now().toString(36);
    const kepala = Buffer.from(
      '--' + batas + '\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) + '\r\n--' + batas +
      '\r\ncontent-type: ' + berkas.mime + '\r\n\r\n', 'utf8');
    const ekor = Buffer.from('\r\n--' + batas + '--', 'utf8');
    hasil = await minta(fetchImpl, UPLOAD_API + '/files?uploadType=multipart&fields=id,name,size,webViewLink', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + accessToken,
        'content-type': 'multipart/related; boundary=' + batas
      },
      body: Buffer.concat([kepala, berkas.data, ekor])
    });
  } else {
    const sesi = await fetchImpl(UPLOAD_API + '/files?uploadType=resumable&fields=id,name,size,webViewLink', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + accessToken,
        'content-type': 'application/json',
        'x-upload-content-type': berkas.mime,
        'x-upload-content-length': String(berkas.data.length)
      },
      body: JSON.stringify(metadata)
    });
    if (!sesi.ok) throw new Error('Google menolak sesi unggah video (' + sesi.status + ').');
    const lokasi = sesi.headers && typeof sesi.headers.get === 'function'
      ? sesi.headers.get('location') : '';
    if (!lokasi) throw new Error('Google tidak memberi alamat sesi unggah video.');
    hasil = await minta(fetchImpl, lokasi, {
      method: 'PUT',
      headers: { 'content-type': berkas.mime },
      body: berkas.data
    });
  }
  if (!hasil.id) throw new Error('Unggah video ke Google Drive tidak memberi id berkas.');
  await minta(fetchImpl, API + '/files/' + encodeURIComponent(hasil.id) + '/permissions', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + accessToken,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ role: 'reader', type: 'anyone' })
  });
  return {
    driveId: hasil.id,
    name: hasil.name || berkas.name,
    mime: berkas.mime,
    size: Number(hasil.size) || berkas.data.length,
    url: hasil.webViewLink || ('https://drive.google.com/file/d/' + hasil.id + '/view')
  };
}

/* Daftar berkas untuk plugin Google Drive (1.0.75). Scope
 * drive.file membatasi hasil pada berkas yang dibuat
 * aplikasi ini, sesuai izin yang diberikan pengguna. */
async function daftarBerkas(fetchImpl, accessToken, kata) {
  const cari = String(kata || '').trim();
  const syarat = cari
    ? "name contains '" + cari.replace(/'/g, "\\'") + "' and trashed = false"
    : 'trashed = false';
  const q = encodeURIComponent(syarat);
  const data = await minta(fetchImpl,
    API + '/files?q=' + q + '&orderBy=modifiedTime desc&pageSize=50' +
    '&fields=files(id,name,mimeType,size,modifiedTime,webViewLink)',
    { headers: { authorization: 'Bearer ' + accessToken } });
  return (data.files || []).map((f) => ({
    id: f.id, name: f.name, mime: f.mimeType || '',
    size: Number(f.size) || 0, modifiedTime: f.modifiedTime || '',
    url: f.webViewLink || ('https://drive.google.com/file/d/' + f.id + '/view')
  }));
}

module.exports = {
  SCOPE, urlOtorisasi, tukarKode, segarkanToken, infoAkun, pastikanFolder, unggahBerkas,
  daftarBerkas
};
