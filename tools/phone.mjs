// Sirve SC40RE al iPhone por HTTPS en la Wi-Fi de casa, para instalarla sin publicarla en internet.
// Uso: npm run phone            (detecta la IP del PC)
//      npm run phone -- 192.168.1.50
// Una vez instalada, la app funciona sin conexión: el PC solo hace falta para instalar o actualizar.
import { createServer as createHttp } from 'node:http';
import { createServer as createHttps } from 'node:https';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { join, resolve, extname, dirname, sep } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CERTS = join(ROOT, '.certs');
const HTTP_PORT = 8080, HTTPS_PORT = 8443;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
};

const ip = process.argv[2] ?? Object.entries(networkInterfaces())
  .filter(([name]) => !/vmware|virtual|vethernet|loopback|wsl|hyper-v|vpn/i.test(name))
  .flatMap(([, list]) => list)
  .find(a => a.family === 'IPv4' && !a.internal)?.address;
if (!ip) {
  console.error('No encuentro la IP de este PC en la red. Pásala así: npm run phone -- 192.168.1.50');
  process.exit(1);
}

// ---------- Certificados ----------
// CA propia + certificado del servidor para esta IP. La clave de la CA se borra al firmar:
// así nadie puede emitir otro certificado con ella aunque el iPhone confíe en la CA.
const f = name => join(CERTS, name);
const certsOk = ['ca.crt', 'server.crt', 'server.key', 'ip.txt'].every(n => existsSync(f(n)))
  && readFileSync(f('ip.txt'), 'utf8').trim() === ip;
if (!certsOk) makeCerts();

function opensslPath() {
  try { execFileSync('openssl', ['version'], { stdio: 'ignore' }); return 'openssl'; } catch { /* no está en PATH */ }
  // OpenSSL de Git para Windows: <git>/mingw64/libexec/git-core -> <git>/mingw64/bin/openssl.exe
  const gitCore = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim();
  return join(gitCore, '..', '..', 'bin', 'openssl.exe');
}

function makeCerts() {
  console.log(`Creando certificados para ${ip}…`);
  mkdirSync(CERTS, { recursive: true });
  const ssl = opensslPath();
  const run = args => execFileSync(ssl, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  writeFileSync(f('ca.cnf'), [
    '[req]', 'distinguished_name = dn', 'prompt = no', 'x509_extensions = v3_ca',
    '[dn]', 'CN = Tanteo CA local', 'O = Tanteo',
    '[v3_ca]', 'basicConstraints = critical, CA:TRUE', 'keyUsage = critical, keyCertSign, cRLSign', 'subjectKeyIdentifier = hash',
  ].join('\n'));
  writeFileSync(f('server.cnf'), [
    '[req]', 'distinguished_name = dn', 'prompt = no',
    '[dn]', `CN = ${ip}`,
    '[ext]', 'basicConstraints = critical, CA:FALSE', 'keyUsage = critical, digitalSignature, keyEncipherment',
    'extendedKeyUsage = serverAuth', `subjectAltName = IP:${ip}`, 'subjectKeyIdentifier = hash', 'authorityKeyIdentifier = keyid',
  ].join('\n'));
  // iOS exige: RSA 2048, SHA-256, IP en subjectAltName, serverAuth y como máximo 825 días.
  run(['req', '-x509', '-newkey', 'rsa:2048', '-sha256', '-days', '820', '-nodes', '-config', f('ca.cnf'), '-keyout', f('ca.key'), '-out', f('ca.crt')]);
  run(['req', '-newkey', 'rsa:2048', '-sha256', '-nodes', '-config', f('server.cnf'), '-keyout', f('server.key'), '-out', f('server.csr')]);
  run(['x509', '-req', '-sha256', '-days', '820', '-in', f('server.csr'), '-CA', f('ca.crt'), '-CAkey', f('ca.key'),
    '-set_serial', `0x${randomBytes(8).toString('hex')}`, '-extfile', f('server.cnf'), '-extensions', 'ext', '-out', f('server.crt')]);
  for (const n of ['ca.key', 'server.csr', 'ca.cnf', 'server.cnf']) rmSync(f(n));
  writeFileSync(f('ip.txt'), ip);
}

// ---------- Servidor de la app (HTTPS) ----------
function serveApp(req, res) {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'https://x').pathname); } catch { return end(res, 400); }
  // Nada que empiece por punto (.certs, ..) sale nunca de este servidor.
  if (path.split('/').some(p => p.startsWith('.'))) return end(res, 404);
  let file = resolve(ROOT, `.${path}`);
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return end(res, 404);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  const type = TYPES[extname(file)];
  if (!type || !existsSync(file)) return end(res, 404);
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(readFileSync(file));
}
const end = (res, code) => { res.writeHead(code, { 'Content-Type': 'text/plain' }); res.end(String(code)); };

// ---------- Página de instalación (HTTP): certificado + pasos ----------
const APP = `https://${ip}:${HTTPS_PORT}/`;
const GUIDE = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Instalar SC40RE</title><style>
body{margin:0;padding:24px 20px 40px;background:#07090c;color:#f3f5f7;font:17px/1.5 -apple-system,system-ui,sans-serif}
h1{font-size:30px;margin:0 0 4px}p.sub{color:#8b95a5;margin:0 0 22px}
ol{padding:0;margin:0;list-style:none;counter-reset:s}li{counter-increment:s;background:#10141a;border:1px solid #242c38;border-radius:18px;padding:16px 16px 16px 58px;margin:0 0 12px;position:relative}
li::before{content:counter(s);position:absolute;left:16px;top:14px;width:28px;height:28px;border-radius:50%;background:#c6f135;color:#111800;font-weight:800;display:grid;place-items:center}
b{color:#fff}small{color:#8b95a5;display:block;margin-top:6px}
a.btn{display:block;text-align:center;margin-top:12px;padding:14px;border-radius:14px;background:#c6f135;color:#111800;font-weight:700;text-decoration:none}
</style></head><body>
<h1>Instalar SC40RE</h1><p class="sub">Solo una vez. Después funciona sin el PC y sin internet.</p>
<ol>
<li>Descarga el certificado de este PC. Toca <b>Permitir</b>.<a class="btn" href="/ca.crt">Descargar certificado</a></li>
<li>Abre <b>Ajustes</b> › <b>Perfil descargado</b> › <b>Instalar</b>.<small>Si no aparece: Ajustes › General › VPN y gestión de dispositivos.</small></li>
<li>Abre <b>Ajustes › General › Información › Ajustes de confianza de certificados</b>. Activa <b>Tanteo CA local</b>.</li>
<li>Abre la app en Safari.<a class="btn" href="${APP}">Abrir SC40RE</a></li>
<li>Toca <b>Compartir</b> › <b>Añadir a pantalla de inicio</b>.</li>
<li>Abre SC40RE desde el icono nuevo. Espera a ver <b>«Lista para usar sin conexión»</b> al pie de la pantalla de inicio.</li>
</ol></body></html>`;

function serveGuide(req, res) {
  if (req.url === '/ca.crt') {
    res.writeHead(200, { 'Content-Type': 'application/x-x509-ca-cert', 'Content-Disposition': 'attachment; filename="tanteo-ca.crt"' });
    return res.end(readFileSync(f('ca.crt')));
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(GUIDE);
}

const tls = { key: readFileSync(f('server.key')), cert: readFileSync(f('server.crt')) };
createHttps(tls, serveApp).listen(HTTPS_PORT, '0.0.0.0');
createHttp(serveGuide).listen(HTTP_PORT, '0.0.0.0', () => {
  console.log(`\nSC40RE para el iPhone (conectado a la misma Wi-Fi que este PC):\n`);
  console.log(`  Instalar por primera vez:  http://${ip}:${HTTP_PORT}`);
  console.log(`  App:                       ${APP}\n`);
  console.log('Si Windows pregunta por el firewall, permite el acceso en redes privadas.');
  console.log('Ctrl+C para parar.');
});
