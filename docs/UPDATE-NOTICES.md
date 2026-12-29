# Notifications de mise à jour dans le jeu

Le jeu vérifie les informations publiques de GitHub à l’ouverture, après le retour au premier plan et toutes les 15 minutes tant qu’il est ouvert. Aucun compte, permission de notification système ou serveur supplémentaire n’est nécessaire.

- Android : le workflow inscrit le numéro de compilation dans l’APK. Le jeu compare ce numéro au fichier `web/android-version.json` publié uniquement après signature et vérification de l’APK. Le bouton utilise le module natif de mise à jour si disponible ; le lien stable de téléchargement de l’APK signée reste un recours.
- Web : aucune alerte APK. Le navigateur ne possède pas de numéro de version Android installé.
- Pour accompagner une mise à jour publiée d’un texte bilingue, modifier `web/update-news.json` sur master : indiquer le `versionCode` entier exact de `web/android-version.json`, un identifiant unique `id` et les messages `fr` et `en`. Le texte n’apparaît que si cette version est plus récente que l’APK installée. Les textes sont affichés sans HTML. Modifier ce fichier seul ne relance pas une compilation ; vider le fichier avec `{}` retire le texte. Une alerte fermée ne revient pas pour le même numéro de version. Les appareils à jour ou dont la version ne peut être vérifiée ne voient aucune alerte.

Les mises à jour sont annoncées dans le jeu, pas dans les notifications système lorsque l’application est fermée. En l’absence de réseau, le jeu continue normalement ; la vérification sera retentée au prochain passage au premier plan.

## Installation depuis le jeu (Android)

- Dans « Ta partie », activer **Mises à jour automatiques** (désactivé par défaut) et, si nécessaire, autoriser les installations de cette application dans les paramètres Android. Le bouton « Mettre à jour » fonctionne aussi sans activation automatique.
- Seul un APK de version strictement supérieure peut être installé. Le module Java récupère lui-même les métadonnées et le fichier depuis des URL GitHub HTTPS fixes, vérifie le SHA-256, le nom du paquet, le numéro exact et les certificats de signature par rapport à l'application installée. Android vérifie de nouveau le paquet lors de l'installation.
- Le téléchargement s'effectue sur un thread natif. Juste avant de soumettre l'installation à Android, le jeu exige une sauvegarde réussie de la partie. Le téléchargement est limité en taille et ne s'exécute pas en tant que service lorsque le jeu est fermé.
- Android 12+ peut accepter `USER_ACTION_NOT_REQUIRED` si les conditions système sont remplies. Sinon, le dialogue officiel de confirmation est ouvert ; on ne contourne jamais un refus système. L'application peut être fermée pendant l'installation. Le lien APK reste disponible en secours.
- L'installation manuelle de la première version intégrant ce module est nécessaire. Le module et ses permissions sont injectés après `npx cap add android` par `scripts/android-updater/install-native.mjs`, puis compilés par Gradle. Le mécanisme ne change ni l'identifiant de paquet, ni la clé de signature, ni le stockage des sauvegardes.
