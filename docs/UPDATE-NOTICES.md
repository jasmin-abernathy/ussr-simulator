# Notifications de mise à jour dans le jeu

Le jeu vérifie les informations publiques de GitHub à l’ouverture, après le retour au premier plan et toutes les 15 minutes tant qu’il est ouvert. Aucun compte, permission de notification système ou serveur supplémentaire n’est nécessaire.

- Android : le workflow inscrit le numéro de compilation dans l’APK. Le jeu compare ce numéro au fichier `web/android-version.json` publié uniquement après signature et vérification de l’APK. Le bouton renvoie vers l’URL stable de la release signée.
- Web : le jeu signale les nouvelles publications détectées pendant les visites successives.
- Pour publier une annonce bilingue, modifier `web/update-news.json` sur master : donner un nouvel identifiant unique à `id`, puis écrire les messages `fr` et `en`. Les textes sont affichés tels quels, sans HTML. Vider le fichier avec `{}` pour retirer l’annonce. Chaque notification peut être fermée et ne revient pas sur le même appareil pour le même identifiant.

Les mises à jour sont annoncées dans le jeu, pas dans les notifications système lorsque l’application est fermée. En l’absence de réseau, le jeu continue normalement ; la vérification sera retentée au prochain passage au premier plan.
