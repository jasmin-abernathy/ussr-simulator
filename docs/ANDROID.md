# Android — 0.1.31 F-Droid candidate

The published 0.1.30 APK is signed by the developer. This branch prepares an independent unsigned 0.1.31 build; it does not replace the published APK.

- App ID: org.lepotager.communistworld
- Version 0.1.31 / 31
- Capacitor Android/Core/CLI 8.7.1 (locked), Android SDK 36, min SDK 24, Java 21, Gradle 8.14.3
- Node.js >=22 (CI uses 24), npm, curl, FFmpeg, librsvg2-bin

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
node scripts/prepare-fdroid-android.mjs
gradle -p android --no-daemon assembleRelease
```

Only the current runtime and necessary assets are packaged, excluding the directly distributed APK and its download links. The launcher icons come from the existing favicon. The Android package ID and WebView origin are unchanged. The release APK is unsigned on purpose so F-Droid can build and sign independently.

## French anthem, unchanged

The exact same French-language source recording used in the published Android release is fetched at build time, regardless of UI language.

- [Wikimedia Commons source and licensing details](https://commons.wikimedia.org/wiki/File:The_Internationale_(French_Version).flac) ([archived description revision 977463623](https://commons.wikimedia.org/w/index.php?title=File:The_Internationale_(French_Version).flac&oldid=977463623)). Attribution listed on Commons: Archduke of Columbia; declared date 1936; uploaded on 16 September 2024.
- [Source FLAC](https://upload.wikimedia.org/wikipedia/commons/a/a3/The_Internationale_%28French_Version%29.flac)
- FLAC SHA-256: `35cb3365d24e59a06118d776fd92d00e6b0c41fe6f221cbaf16494e87bde33c4`
- Published 0.1.30 embedded MP3 SHA-256: `be4b642eb79a9ef37b2a1c28b91e5ed4e70a57855c1232770eb0e1507ff8d222`
- Same encoder parameters: `ffmpeg -i input.flac -t 135 -c:a libmp3lame -b:a 128k output.mp3`.
- Commons structured metadata indicates CC0 and reports the date 1936; the 2024 upload describes its uploader as author and says "own work". This does not independently establish the rights in the performance or the particular sound recording. Review free redistribution rights before asserting compliance.

Different encoder versions may produce different MP3 bytes. The FLAC hash prevents substitution, and CI reports the packaged MP3 hash. In the successful 0.1.31 build (GitHub Actions run 49124249895), the packaged MP3 matched the 0.1.30 checksum byte-for-byte. No translation, replacement or re-recording of the anthem is made.

See [FDROID.md](FDROID.md) for submission status.

## Technical validation

The immutable candidate revision is `d91241c217570c4b22911924c687a07354e47e0e`. The [source and APK scanner job](https://github.com/jasmin-abernathy/ussr-simulator/actions/runs/49125156787/job/151115119482) used official fdroidserver 2.4.6 and passed with no fatal source findings or blocklisted APK classes. The independent build and scanner jobs do not certify copyright or replace the F-Droid maintainers’ decision.
