# Notifications de mise à jour dans le jeu

Le jeu vérifie les informations publiques de GitHub à l’ouverture, après le retour au premier plan et toutes les 15 minutes tant qu’il est ouvert. Aucun compte, permission de notification système ou serveur supplémentaire n’est nécessaire.

- Android : le workflow inscrit le numéro de compilation dans l’APK. Le jeu compare ce numéro au fichier `web/android-version.json` publié uniquement après signature et vérification de l’APK. Le bouton renvoie vers l’URL stable de la release signée.
- Web : aucune alerte APK. Le navigateur ne possède pas de numéro de version Android installé.
- Pour accompagner une mise à jour publiée d’un texte bilingue, modifier `web/update-news.json` sur master : indiquer le `versionCode` entier exact de `web/android-version.json`, un identifiant unique `id` et les messages `fr` et `en`. Le texte n’apparaît que si cette version est plus récente que l’APK installée. Les textes sont affichés sans HTML. Modifier ce fichier seul ne relance pas une compilation ; vider le fichier avec `{}` retire le texte. Une alerte fermée ne revient pas pour le même numéro de version. Les appareils à jour ou dont la version ne peut être vérifiée ne voient aucune alerte.

Les mises à jour sont annoncées dans le jeu, pas dans les notifications système lorsque l’application est fermée. En l’absence de réseau, le jeu continue normalement ; la vérification sera retentée au prochain passage au premier plan.

L’URL permanente télécharge l’APK signée publiée ; ouvrir le fichier avec l’installateur Android et confirmer la mise à jour sans désinstaller le jeu. Aucune installation silencieuse ni permission d’installation supplémentaire n’est demandée par le jeu.
