# Communist World Simulator — F-Droid application preparation

The developer reports repeated successful manual playtesting of the published 0.1.30 game. The candidate keeps gameplay, save formats, package ID and the French anthem. French and English use one app and one save. It fills in recent English translations and follows supported device languages. The published Android APK and master branch remain unchanged.

Source: https://github.com/jasmin-abernathy/ussr-simulator/tree/fdroid/cws-0.1.31

## Checklist

- Public MIT-licensed source and original Artem Solopiy/GdcGame attribution retained.
- Locked npm dependencies; inspect the full resolved Android dependency tree.
- Historical prebuilt binaries and published APK excluded from the candidate checkout.
- Direct APK download links are removed from native packaging.
- French and English Fastlane descriptions and icon.
- Check CI's actual unsigned source build result, package ID, version, audio digest and dependency tree before submission.
- Confirm free redistribution rights over the exact French recording and all artwork. See ANDROID.md.
- Review inclusion criteria and F-Droid scanner output.
- Verify the new APK in both languages, in airplane mode, with import/export and the unchanged anthem and bonus behavior.
- Adapt the draft build recipe to the actual F-Droid build image (Node >=22, JDK 21, Gradle 8.14.3); use the immutable validated commit and enable once checks are satisfied.
- Search the package catalog and RFP tracker for duplicates.
- Do not tick unchecked requirements. No request has been filed.

## Draft request for packaging

Title: Communist World Simulator

Source code: https://github.com/jasmin-abernathy/ussr-simulator/tree/fdroid/cws-0.1.31

Other app store: None known. Existing developer-signed APK:
https://github.com/jasmin-abernathy/ussr-simulator/releases/tag/android-latest

License: MIT (source code; recording rights review pending, see ANDROID.md).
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
