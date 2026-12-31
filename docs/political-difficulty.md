# Barème géopolitique fictif — Communist World Simulator

Les seuils sont des valeurs de gameplay, **pas** des prévisions électorales, une évaluation des habitants ni une mesure scientifique de leur désir de changement de régime. Leur objet est de favoriser une progression non alphabétique, plausible au regard des traditions de gauche, des institutions, des mouvements sociaux et des spécificités historiques. Le coût en roubles reste aligné sur le seuil politique de base, mais les points de communisme ne sont pas consommés. Le moteur actif applique des facteurs croissants par vague, un cumul des seuils antérieurs et, à partir de cinq partenaires, un nouveau palier mémorisé après chaque coopération. Voir le README pour le calcul complet. Les régimes à parti communiste unique ne sont pas automatiquement des membres de la coopération mondiale : la mécanique simule la création d'accords entre pays, pas un jugement sur leur régime.

Sources documentaires utilisées pour cadrer les comparaisons :
- Radical left movements in Spain, Greece and Portugal: https://www.tandfonline.com/doi/full/10.1080/13608746.2024.2439247
- Résultats officiels de la législative allemande de 2025 : https://www.bundeswahlleiterin.de/en/info/presse/mitteilungen/bundestagswahl-2025/29_25_endgueltiges-ergebnis.html
- Évolutions des partis communistes du Népal en 2025–2026 : https://www.gov.uk/government/publications/nepal-country-policy-and-information-notes/country-policy-and-information-note-political-affiliation-nepal-may-2026-accessible
- Alternance de 2025 en Bolivie : https://www.eeas.europa.eu/sites/default/files/2025/documents/EUEOM_Bolivia_2025_Final_Report.pdf

Ces sources éclairent des exemples, pas les 49 scores : **chaque valeur est un choix de conception**, à rééquilibrer d'après les essais. Aucun classement ne prétend quantifier les opinions des citoyens.

Barème utilisé : seuil détaillé dans `web/runtime-anthem-v15/world.js`, coût en roubles = arrondi aux 50 ₽ de `1 500 + 6,5 × seuil de base` (exception américaine : seuil de base 100 000, coût 50 millions ₽). France peut rester origine ; les États-Unis ne le peuvent pas. Les partenaires déjà acquis et le format des sauvegardes restent inchangés.
