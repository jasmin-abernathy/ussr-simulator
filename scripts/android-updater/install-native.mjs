import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const main = 'android/app/src/main';
const java = join(main, 'java/org/lepotager/communistworld');
const activity = join(java, 'MainActivity.java');
const manifest = join(main, 'AndroidManifest.xml');
let source = readFileSync(activity, 'utf8');
if (!source.includes('registerPlugin(CwsUpdater.class)')) {
  if (!/extends BridgeActivity\s*\{/.test(source)) throw Error('Unexpected Capacitor MainActivity');
  if (/void\s+onCreate\s*\(/.test(source)) {
    if (!/super\.onCreate\(/.test(source)) throw Error('Unexpected MainActivity onCreate');
    source = source.replace(/super\.onCreate\(/, 'registerPlugin(CwsUpdater.class);\n        super.onCreate(');
  } else {
    source = source.replace(/extends BridgeActivity\s*\{/, 'extends BridgeActivity {\n    @Override public void onCreate(android.os.Bundle savedInstanceState) {\n        registerPlugin(CwsUpdater.class);\n        super.onCreate(savedInstanceState);\n    }');
  }
  writeFileSync(activity, source);
}
let xml = readFileSync(manifest, 'utf8');
for (const name of ['android.permission.REQUEST_INSTALL_PACKAGES', 'android.permission.UPDATE_PACKAGES_WITHOUT_USER_ACTION']) {
  if (!xml.includes(name)) {
    if (!xml.includes('</manifest>')) throw Error('Manifest closing tag missing');
    xml = xml.replace('</manifest>', '    <uses-permission android:name="' + name + '" />\n</manifest>');
  }
}
if (!xml.includes('CwsUpdater$InstallResultReceiver')) {
  if (!xml.includes('</application>')) throw Error('Application closing tag missing');
  xml = xml.replace('</application>', '    <receiver android:name=".CwsUpdater$InstallResultReceiver" android:exported="false" />\n    </application>');
}
writeFileSync(manifest, xml);
copyFileSync(new URL('./CwsUpdater.java', import.meta.url), join(java, 'CwsUpdater.java'));
