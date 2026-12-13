# Communist World Simulator — F-Droid application preparation

The developer reports repeated successful manual playtesting of the published 0.1.30 game. The candidate keeps gameplay, save formats, package ID and the French anthem. French and English use one app and one save. It fills in recent English translations and follows supported device languages. The published Android APK and master branch remain unchanged.

Source: https://github.com/jasmin-abernathy/ussr-simulator/tree/d91241c217570c4b22911924c687a07354e47e0e

Immutable source candidate: `d91241c217570c4b22911924c687a07354e47e0e`.

## Checklist

- Public MIT-licensed source and original Artem Solopiy/GdcGame attribution retained.
- Locked npm dependencies; inspect the full resolved Android dependency tree.
- Historical prebuilt binaries and published APK excluded from the candidate checkout.
- Direct APK download links are removed from native packaging.
- French and English Fastlane descriptions and icon.
- Passed independent unsigned source build and version/package/dependency/hash checks: [build logs](https://github.com/jasmin-abernathy/ussr-simulator/actions/runs/49124249895).
- Confirm free redistribution rights over the exact French recording and all artwork. See ANDROID.md.
- Source and exact unsigned APK passed official fdroidserver 2.4.6 scanner (zero fatal findings; no scanner exemptions): [validation logs](https://github.com/jasmin-abernathy/ussr-simulator/actions/runs/49125156787/job/151115119482).
- Verify the new APK in both languages, in airplane mode, with import/export and the unchanged anthem and bonus behavior.
- Recipe points to the exact tested commit, with Node >=22 and JDK 21 installation based on existing Debian/F-Droid recipes. F-Droid build-server verification remains to be done.
- Checked F-Droid package web search and searched the RFP tracker (open and closed requests) by exact game title and application ID; no duplicate located.
- Submitted on 2026-12-13: [F-Droid RFP #5011](https://gitlab.com/fdroid/rfp/-/work_items/5011). The technical result and the Commons recording declaration were disclosed; the inclusion-criteria checkbox remains unchecked for maintainer review, and the optional donation checkbox remains unchecked.

## Submitted request for packaging — reference text

Title: Communist World Simulator

Source code: https://github.com/jasmin-abernathy/ussr-simulator/tree/fdroid/cws-0.1.31

Other app store: None known. Existing developer-signed APK:
https://github.com/jasmin-abernathy/ussr-simulator/releases/tag/android-latest

License: MIT (source code); the Wikimedia Commons recording is declared CC0 in the file metadata. See ANDROID.md for the attribution and recording rights evidence; request reviewer confirmation.
Category: Games
Summary: Manage an economy, public services and international cooperation.

Description:
An independent incremental management game with offline play, French and English interfaces, 195 countries, local saves with JSON import/export, production, public investments, corruption management, five-year plans and diplomatic crises. It is based on the MIT-licensed GdcGame project (2016). The developer supports inclusion in F-Droid. The same French recording of The Internationale plays in both interface languages. The game has been repeatedly tested by its developer; the independent F-Droid candidate is undergoing validation.

Build recipe draft: packaging/fdroid/org.lepotager.communistworld.yml.

## Signing and migration

F-Droid normally builds and signs packages with its own key. An APK signed with a different key cannot update the existing developer-signed APK in place. Export the JSON save before switching channels and import it after installation. Preserving the developer signature via reproducible builds is a separate process; bit-for-bit reproducibility is not claimed.

## References

- https://f-droid.org/docs/Inclusion_Policy/
- https://f-droid.org/docs/Build_Metadata_Reference/
- https://f-droid.org/docs/Submitting_to_F-Droid_Quick_Start_Guide/
- https://gitlab.com/fdroid/rfp/-/issues
