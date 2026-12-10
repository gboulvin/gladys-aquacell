# AquaCell

Adoucisseurs Culligan AquaCell : niveau de sel, autonomie restante et alertes.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **AquaCell** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et renseignez :

- **E-mail** et **Mot de passe** : ceux de votre application AquaCell (l'adoucisseur doit avoir son i-Lid et être configuré dans l'application). Le mot de passe est stocké par Gladys et jamais journalisé.
- **Marque** : AquaCell (par défaut) ou Harvey, selon l'application utilisée.
- **Intervalle de rafraîchissement** : fréquence de lecture du cloud (15 minutes par défaut ; les adoucisseurs remontent quelques fois par jour).
- **Seuil de sel bas** : l'autonomie restante, en jours, sous laquelle le déclencheur _Sel bientôt épuisé_ part (14 par défaut).

Enregistrez, puis cliquez sur **Tester la connexion** : l'intégration indique combien d'adoucisseurs elle a trouvés.

## Utilisation

Ouvrez **Découverte** et lancez une recherche : chaque adoucisseur du compte est proposé. Chaque appareil expose le niveau de sel et l'autonomie des bacs gauche et droit, l'autonomie restante, la qualité WiFi (haute = 100, moyenne = 60, basse = 30) et la batterie de l'i-Lid. Tous les appareils sont lus avec une seule requête cloud à l'intervalle choisi. Cette intégration utilise uniquement le cloud AquaCell (internet requis) et fonctionne dans tous les pays où l'application AquaCell fonctionne.

## Scènes et tableaux de bord

**Déclencheurs** : _Sel bientôt épuisé_ (autonomie sous le seuil), _i-Lid retiré_ et _Adoucisseur hors ligne_ (aucun message depuis 48 heures). Chacun part une fois par changement, avec le nom de l'adoucisseur, l'autonomie restante et les niveaux de sel en variables, et se filtre par adoucisseur.

**Action** : _Rafraîchir les adoucisseurs_ lit le cloud tout de suite et renvoie le nombre d'adoucisseurs et l'autonomie minimale.

**Widget** : _État du sel_ affiche deux jauges en direct et une ligne colorée par adoucisseur (vert, orange sous deux fois le seuil, rouge sous le seuil), avec un bouton de rafraîchissement.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-aquacell/issues).
