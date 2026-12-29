import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const distWebDir = path.join(rootDir, 'dist');
const distAndroidDir = path.join(rootDir, 'dist-android');
const otaDir = path.join(distWebDir, 'ota');
const otaFilesDir = path.join(otaDir, 'files');

const SITE_URL = 'https://nexusbusiness-ofc.github.io/Horta-Viva';
const EXCLUDED_TOP_LEVEL = new Set([
  'ota',
  'sw.js',
  '404.html',
  'robots.txt',
  'sitemap.xml',
  'ota-builtin-hashes.json',
  'ota-build-meta.json',
  'privacidade.html',
  'eliminar-conta.html',
]);

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex').toLowerCase();
}

function collectFiles(baseDir, currentDir = baseDir, result = []) {
  if (!fs.existsSync(currentDir)) return result;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
    const topSegment = relPath.split('/')[0];

    if (EXCLUDED_TOP_LEVEL.has(topSegment)) continue;
    if (/^google[a-z0-9]+\.html$/i.test(topSegment)) continue;

    if (entry.isDirectory()) {
      collectFiles(baseDir, fullPath, result);
    } else if (entry.isFile()) {
      result.push({ fullPath, relPath, size: fs.statSync(fullPath).size });
    }
  }
  return result;
}

function copyFileEnsured(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const appVersion = pkg.version && pkg.version !== '0.0.0' ? pkg.version : '1.0.0';

// Modo "--builtin-only": gera apenas o mapa de hashes e meta para a pasta dist/ antes do `cap sync android`.
const builtinOnly = process.argv.includes('--builtin-only');

if (builtinOnly) {
  if (!fs.existsSync(distWebDir)) {
    console.error('[OTA] Pasta dist/ não encontrada.');
    process.exit(1);
  }
  const files = collectFiles(distWebDir);
  const builtinHashes = {};
  const digest = crypto.createHash('sha256');
  let totalBytes = 0;

  for (const f of files.sort((a, b) => a.relPath.localeCompare(b.relPath))) {
    const hash = sha256File(f.fullPath);
    builtinHashes[f.relPath] = { sha256: hash, size: f.size };
    digest.update(`${f.relPath}:${hash}\n`);
    totalBytes += f.size;
  }

  const buildHash = digest.digest('hex').slice(0, 12);
  const buildVersion = `${appVersion}-${buildHash}`;

  fs.writeFileSync(
    path.join(distWebDir, 'ota-builtin-hashes.json'),
    JSON.stringify(builtinHashes),
    'utf8'
  );
  fs.writeFileSync(
    path.join(distWebDir, 'ota-build-meta.json'),
    JSON.stringify(
      {
        version: buildVersion,
        buildHash,
        builtAt: new Date().toISOString(),
        fileCount: files.length,
        totalBytes,
      },
      null,
      2
    ),
    'utf8'
  );

  console.log(`[OTA] Builtin hashes gerados: ${files.length} ficheiros, versão ${buildVersion}`);
  process.exit(0);
}

// Modo completo (GitHub Pages CI): compara dist-android/ vs dist/ e gera o manifesto delta OTA.
if (!fs.existsSync(distWebDir) || !fs.existsSync(distAndroidDir)) {
  console.error('[OTA] São necessárias as pastas dist/ e dist-android/ para gerar o manifesto OTA.');
  process.exit(1);
}

if (fs.existsSync(otaDir)) {
  fs.rmSync(otaDir, { recursive: true, force: true });
}
fs.mkdirSync(otaFilesDir, { recursive: true });

const androidFiles = collectFiles(distAndroidDir).sort((a, b) => a.relPath.localeCompare(b.relPath));
const manifestEntries = [];
const digest = crypto.createHash('sha256');
let copiedDeltaCount = 0;
let copiedDeltaBytes = 0;
let reusedCount = 0;
let totalBytes = 0;

for (const f of androidFiles) {
  const androidHash = sha256File(f.fullPath);
  const webEquivalentPath = path.join(distWebDir, f.relPath);
  let reuseWebUrl = false;

  if (fs.existsSync(webEquivalentPath) && fs.statSync(webEquivalentPath).isFile()) {
    const webHash = sha256File(webEquivalentPath);
    if (webHash === androidHash) {
      reuseWebUrl = true;
    }
  }

  let downloadUrl;
  const encodedRel = f.relPath.split('/').map(encodeURIComponent).join('/');
  if (reuseWebUrl) {
    downloadUrl = `${SITE_URL}/${encodedRel}`;
    reusedCount += 1;
  } else {
    copyFileEnsured(f.fullPath, path.join(otaFilesDir, f.relPath));
    downloadUrl = `${SITE_URL}/ota/files/${encodedRel}`;
    copiedDeltaCount += 1;
    copiedDeltaBytes += f.size;
  }

  manifestEntries.push({
    file_name: f.relPath,
    file_hash: androidHash,
    download_url: downloadUrl,
  });

  digest.update(`${f.relPath}:${androidHash}\n`);
  totalBytes += f.size;
}

const buildHash = digest.digest('hex').slice(0, 12);
const buildVersion = `${appVersion}-${buildHash}`;
const publishedAt = new Date().toISOString();

const versionPayload = {
  version: buildVersion,
  buildHash,
  publishedAt,
  fileCount: manifestEntries.length,
  totalBytes,
  deltaCopiedFiles: copiedDeltaCount,
  deltaCopiedBytes: copiedDeltaBytes,
  manifestUrl: `${SITE_URL}/ota/manifest.json`,
};

const manifestPayload = {
  version: buildVersion,
  buildHash,
  publishedAt,
  manifest: manifestEntries,
};

fs.writeFileSync(path.join(otaDir, 'version.json'), JSON.stringify(versionPayload, null, 2), 'utf8');
fs.writeFileSync(path.join(otaDir, 'manifest.json'), JSON.stringify(manifestPayload), 'utf8');

console.log(
  `[OTA] Manifesto gerado com sucesso!\n` +
    `  • Versão: ${buildVersion}\n` +
    `  • Total de ficheiros no bundle: ${manifestEntries.length} (${(totalBytes / 1024 / 1024).toFixed(2)} MB)\n` +
    `  • Reutilizados do GitHub Pages (0 duplicação): ${reusedCount}\n` +
    `  • Ficheiros Android específicos em ota/files/: ${copiedDeltaCount} (${(copiedDeltaBytes / 1024 / 1024).toFixed(2)} MB)`
);
