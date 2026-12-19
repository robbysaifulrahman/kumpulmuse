'use strict';
/* Uji OAuth MCP (1.0.79): metadata protected resource,
 * metadata authorization server, pendaftaran klien dinamis,
 * authorization code dengan PKCE, redirect loopback, tukar
 * token, refresh token, dan metadata bentuk GitHub yang
 * tidak mendukung pendaftaran dinamis. */
const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
const McpOauth = require('../src/mcp-oauth');
const { ManajerPlugin } = require('../src/mcp-klien');

assert.deepStrictEqual(
  McpOauth.kandidatMetadataServer('https://github.com/login/oauth')[0],
  'https://github.com/.well-known/oauth-authorization-server/login/oauth',
  'metadata GitHub di depan jalur issuer');
assert.ok(McpOauth.kandidatMetadataResource('https://api.githubcopilot.com/mcp/', '')
  .includes('https://api.githubcopilot.com/.well-known/oauth-protected-resource/mcp'));

async function ujiOauthLengkap() {
  let asal = '';
  let tantanganPkce = '';
  let redirectTerdaftar = '';
  const server = http.createServer((req, res) => {
    let badan = '';
    req.on('data', (c) => { badan += c; });
    req.on('end', () => {
      const u = new URL(req.url, asal);
      const json = (kode, isi, header) => {
        res.writeHead(kode, Object.assign(
          { 'content-type': 'application/json' }, header || {}));
        res.end(JSON.stringify(isi));
      };
      if (u.pathname === '/mcp') {
        if (req.headers.authorization !== 'Bearer token-akses') {
          json(401, { error: 'unauthorized' }, {
            'www-authenticate': 'Bearer resource_metadata="' + asal +
              '/.well-known/oauth-protected-resource/mcp", scope="repo read:user"'
          });
          return;
        }
        const pesan = JSON.parse(badan || '{}');
        if (pesan.method === 'notifications/initialized') {
          res.writeHead(202); res.end(); return;
        }
        const hasil = pesan.method === 'initialize'
          ? { protocolVersion: '2024-11-05', capabilities: { tools: {} },
              serverInfo: { name: 'oauth-tiruan', version: '1.0' } }
          : { tools: [{ name: 'daftar_repo', description: 'Daftar repo',
              annotations: { readOnlyHint: true },
              inputSchema: { type: 'object', properties: {} } }] };
        json(200, { jsonrpc: '2.0', id: pesan.id, result: hasil });
        return;
      }
      if (u.pathname === '/.well-known/oauth-protected-resource/mcp') {
        json(200, {
          resource: asal + '/mcp',
          authorization_servers: [asal + '/login/oauth'],
          scopes_supported: ['repo', 'read:user'],
          bearer_methods_supported: ['header']
        });
        return;
      }
      if (u.pathname === '/.well-known/oauth-authorization-server/login/oauth') {
        json(200, {
          issuer: asal + '/login/oauth',
          authorization_endpoint: asal + '/login/oauth/authorize',
          token_endpoint: asal + '/login/oauth/access_token',
          registration_endpoint: asal + '/register',
          response_types_supported: ['code'],
          grant_types_supported: ['authorization_code', 'refresh_token'],
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: ['none']
        });
        return;
      }
      if (u.pathname === '/register') {
        const daftar = JSON.parse(badan || '{}');
        redirectTerdaftar = daftar.redirect_uris[0];
        assert.strictEqual(daftar.client_name, 'KumpulMuse');
        assert.ok(redirectTerdaftar.startsWith('http://127.0.0.1:'));
        json(201, { client_id: 'klien-tiruan', redirect_uris: daftar.redirect_uris });
        return;
      }
      if (u.pathname === '/login/oauth/authorize') {
        assert.strictEqual(u.searchParams.get('client_id'), 'klien-tiruan');
        assert.strictEqual(u.searchParams.get('redirect_uri'), redirectTerdaftar);
        assert.strictEqual(u.searchParams.get('code_challenge_method'), 'S256');
        assert.strictEqual(u.searchParams.get('resource'), asal + '/mcp');
        assert.strictEqual(u.searchParams.get('scope'), 'repo read:user');
        tantanganPkce = u.searchParams.get('code_challenge');
        const balik = new URL(redirectTerdaftar);
        balik.searchParams.set('code', 'kode-tiruan');
        balik.searchParams.set('state', u.searchParams.get('state'));
        res.writeHead(302, { location: balik.toString() });
        res.end();
        return;
      }
      if (u.pathname === '/login/oauth/access_token') {
        const kolom = new URLSearchParams(badan);
        if (kolom.get('grant_type') === 'refresh_token') {
          assert.strictEqual(kolom.get('refresh_token'), 'token-segar');
          json(200, { access_token: 'token-baru', expires_in: 3600 });
          return;
        }
        assert.strictEqual(kolom.get('code'), 'kode-tiruan');
        const hitung = crypto.createHash('sha256')
          .update(kolom.get('code_verifier')).digest('base64url');
        assert.strictEqual(hitung, tantanganPkce, 'PKCE cocok');
        json(200, {
          access_token: 'token-akses', refresh_token: 'token-segar',
          expires_in: 3600, scope: 'repo read:user'
        });
        return;
      }
      json(404, { error: 'tidak ditemukan' });
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  asal = 'http://127.0.0.1:' + server.address().port;
  try {
    const plugin = { id: 7, name: 'GitHub Tiruan', jenis: 'http', alamat: asal + '/mcp' };
    const manajer = new ManajerPlugin({});
    let tantangan = null;
    await assert.rejects(manajer.hubungkan(plugin, {}), (err) => {
      tantangan = err.tantanganOauth;
      return err.perluMasuk === true &&
        tantangan.resourceMetadata.includes('oauth-protected-resource') &&
        tantangan.scope === 'repo read:user';
    });
    let urlBrowser = '';
    let klienTersimpan = null;
    const catatan = await McpOauth.masukOauth(plugin, tantangan, {
      bukaBrowser: async (alamat) => {
        urlBrowser = alamat;
        assert.ok(!alamat.includes('.well-known'),
          'browser tidak membuka halaman JSON metadata');
        assert.ok(alamat.includes('/login/oauth/authorize'));
        await fetch(alamat);
      },
      simpanKlien: (klien) => { klienTersimpan = klien; }
    });
    assert.ok(urlBrowser.includes('code_challenge='));
    assert.strictEqual(klienTersimpan.clientId, 'klien-tiruan');
    assert.strictEqual(catatan.accessToken, 'token-akses');
    assert.strictEqual(catatan.refreshToken, 'token-segar');
    const terhubung = await manajer.hubungkan(plugin,
      { HEADER_AUTHORIZATION: 'Bearer ' + catatan.accessToken });
    assert.strictEqual(terhubung.tools[0].name, 'daftar_repo');
    const segar = await McpOauth.segarkanToken(fetch, catatan);
    assert.strictEqual(segar.accessToken, 'token-baru');
    assert.strictEqual(segar.refreshToken, 'token-segar',
      'refresh token lama dipertahankan');
    manajer.putuskanSemua();
  } finally {
    server.close();
  }
}

/* Metadata bentuk GitHub dari tangkapan layar Robby:
 * protected resource menyebut https://github.com/login/oauth,
 * authorization server tanpa registration_endpoint. Alurnya
 * berhenti di petunjuk token manual, browser tidak dibuka. */
async function ujiBentukGithub() {
  const plugin = {
    id: 8, name: 'GitHub', jenis: 'http',
    alamat: 'https://api.githubcopilot.com/mcp/'
  };
  const fetchTiruan = async (alamat) => {
    const isi = alamat.includes('oauth-protected-resource')
      ? {
          resource: 'https://api.githubcopilot.com/mcp/',
          authorization_servers: ['https://github.com/login/oauth'],
          scopes_supported: ['repo', 'read:org', 'read:user', 'user:email',
            'read:packages', 'write:packages', 'read:project', 'project',
            'gist', 'notifications'],
          bearer_methods_supported: ['header'],
          resource_name: 'GitHub'
        }
      : {
          issuer: 'https://github.com/login/oauth',
          authorization_endpoint: 'https://github.com/login/oauth/authorize',
          token_endpoint: 'https://github.com/login/oauth/access_token',
          response_types_supported: ['code'],
          grant_types_supported: ['authorization_code', 'refresh_token'],
          code_challenge_methods_supported: ['S256']
        };
    return {
      ok: true, status: 200,
      text: async () => JSON.stringify(isi)
    };
  };
  let browserDibuka = false;
  await assert.rejects(
    McpOauth.masukOauth(plugin, {
      resourceMetadata:
        'https://api.githubcopilot.com/.well-known/oauth-protected-resource/mcp/'
    }, {
      fetchImpl: fetchTiruan,
      bukaBrowser: async () => { browserDibuka = true; }
    }),
    (err) => err.perluTokenManual === true &&
      /token akses pribadi/.test(err.message) &&
      /header Authorization/.test(err.message));
  assert.strictEqual(browserDibuka, false,
    'browser tidak dibuka untuk metadata GitHub');
}

(async () => {
  await ujiOauthLengkap();
  await ujiBentukGithub();
  console.log('mcp-oauth.test.js lulus');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
