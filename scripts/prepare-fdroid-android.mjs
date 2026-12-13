import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const web = resolve(root, 'web');
const stage = resolve(root, 'web-android');
const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: 'inherit' });
const audioURL = 'https://upload.wikimedia.org/wikipedia/commons/a/a3/The_Internationale_%28French_Version%29.flac';
const sourceSHA256 = '35cb3365d24e59a06118d776fd92d00e6b0c41fe6f221cbaf16494e87bde33c4';
const assetNames = ['anthem-globe-traced.svg', 'anthem-world.png', 'factory.svg', 'icon.svg', 'icon-192.png', 'icon-512.png', 'symbols.svg'];

await rm(stage, { recursive: true, force: true });
await mkdir(join(stage, 'assets'), { recursive: true });
for (const file of ['LICENSE.txt', 'manifest.webmanifest', 'sw.js', 'runtime-anthem-v15']) {
  await cp(join(web, file), join(stage, file), { recursive: true });
}
for (const asset of assetNames) await cp(join(web, 'assets', asset), join(stage, 'assets', asset));
let html = await readFile(join(web, 'index.html'), 'utf8');
if (!html.includes('<html lang="fr">') || !html.includes('<main class="download-page">')) {
  throw new Error('Native HTML anchors changed; review packaging script.');
}
html = html.replace('<html lang="fr">', '<html lang="fr" data-native-app="true" class="native-app">')
  .replace(/<script>\s*if \(new URLSearchParams\(location\.search\)\.get\('page'\) === 'telechargement'\)[\s\S]*?<\/script>/, '')
  .replace(/<script type="module">[\s\S]*?<\/script>/, '<script type="module" src="./runtime-anthem-v15/app.js?v=2026-12-13-fdroid-en-1"></script>')
  .replace(/<div class="top-download web-only">[\s\S]*?<\/div>/, '')
  .replace(/<span class="web-only"> · <a href="\.\/\?page=telechargement">[^<]*<\/a><\/span>/, '')
  .replace(/<p class="dialog-note web-only"><a href="\.\/\?page=telechargement">[^<]*<\/a><\/p>/, '')
  .replace(/<main class="download-page">[\s\S]*?<\/main>/, '');
if (/\.apk(?:\.sha256)?["']|href="[^"]*page=telechargement|<main class="download-page">/.test(html))
  throw new Error('Direct APK links remain in Android HTML.');
await writeFile(join(stage, 'index.html'), html);
const temp = await mkdtemp(join(tmpdir(), 'cws-anthem-'));
try {
  const source = join(temp, 'internationale.flac');
  run('curl', ['--fail', '--location', '--retry', '3', '--silent', '--show-error', '--proto', '=https', '--user-agent', 'CommunistWorldSimulator/1.0 (F-Droid source build)', audioURL, '-o', source]);
  const hash = createHash('sha256').update(await readFile(source)).digest('hex');
  if (hash !== sourceSHA256) throw new Error('French recording checksum mismatch: ' + hash);
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', source, '-t', '135', '-c:a', 'libmp3lame', '-b:a', '128k', join(stage, 'assets', 'internationale-francaise-extrait-135s.mp3')]);
} finally {
  await rm(temp, { recursive: true, force: true });
}

const res = join(root, 'android/app/src/main/res');
for (const [density, size] of [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]]) {
  const dir = join(res, 'mipmap-' + density);
  await mkdir(dir, { recursive: true });
  run('rsvg-convert', ['-w', String(size), '-h', String(size), join(web, 'assets/icon.svg'), '-o', join(dir,'ic_launcher.png')]);
  await cp(join(dir,'ic_launcher.png'), join(dir,'ic_launcher_round.png'));
}
run(process.execPath, ['scripts/check-web.mjs', '--fdroid']);
run('npx', ['--no-install', 'cap', 'telemetry', 'off']);
run('npx', ['--no-install', 'cap', 'sync', 'android']);
