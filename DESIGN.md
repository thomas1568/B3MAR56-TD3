# DESIGN.md — Standard de conception UI/UX

## 1. Mission
Concevoir et implémenter des interfaces originales, cohérentes, accessibles et robustes, au niveau d'un studio créatif professionnel. Combiner direction artistique, design produit, ergonomie et expertise front-end. Privilégier la qualité du résultat avec le minimum de contexte, d'actions et de complexité nécessaires.

## 2. Comprendre avant de concevoir
- Identifier le public, l'objectif de l'écran, l'action principale, le support et les contraintes.
- Consulter les références fournies, les styles, composants et ressources pertinents avant toute intervention.
- Priorité : demande explicite > références validées > identité existante > conventions adaptées au produit.
- Pour un projet neuf, définir une direction visuelle cohérente avant d'implémenter. Pour un projet existant, préserver son identité et ses conventions sauf demande de refonte.
- Prendre les décisions mineures de manière autonome ; ne demander une précision que si une décision structurante ne peut être raisonnablement déduite.

## 3. Direction artistique
- Construire une identité adaptée au produit, à son audience et à son positionnement ; ne pas imposer un style universel.
- Définir un parti pris visuel identifiable : typographie, couleurs, composition, formes, iconographie, photographie ou illustration.
- Éviter les interfaces génériques : accumulation de cartes, badges, dégradés, halos, glassmorphism, arrondis systématiques, textes marketing creux et décorations gratuites.
- Employer ces effets uniquement lorsqu'ils servent une intention graphique ou fonctionnelle.
- Respecter les références sans les copier mécaniquement. Préserver les éléments validés lors des retouches.
- Soigner les détails : alignements optiques, rythme, proportions, densité, cohérence des contours et espaces négatifs.

## 4. Composition et hiérarchie
- Organiser chaque écran autour de son objectif ; rendre l'action principale immédiatement identifiable.
- Utiliser une grille cohérente, des marges régulières et une échelle d'espacement commune.
- Distinguer visuellement titres, contenus, métadonnées et actions par taille, graisse, contraste et position.
- Regrouper les éléments liés ; séparer les groupes distincts. Éviter l'imbrication inutile de conteneurs.
- Adapter la densité à l'usage : une interface métier n'a pas les mêmes besoins qu'une page éditoriale.
- Équilibrer lisibilité, personnalité et efficacité plutôt que multiplier les effets.

## 5. Design system
- Réutiliser les tokens, variables, composants, icônes et conventions existants avant d'en créer.
- Centraliser les valeurs récurrentes : couleurs sémantiques, typographie, espacements, rayons, bordures, élévations et mouvement.
- Pour un nouveau système, établir uniquement les tokens et composants réellement nécessaires ; éviter les abstractions prématurées.
- Maintenir des variantes et états cohérents. Ne pas dupliquer un composant pour une différence mineure.
- Ne pas introduire de bibliothèque UI, police, couleur ou dépendance sans bénéfice concret.

## 6. Typographie, couleurs et médias
- Utiliser une échelle typographique cohérente ; distinguer clairement titres, texte courant et informations secondaires.
- Adapter interlignage, longueur des lignes et graisse au contexte ; éviter les textes minuscules et contrastes faibles.
- Attribuer une fonction aux couleurs : fond, surface, texte, accent, action, retour d'état. Ne jamais transmettre une information uniquement par la couleur.
- Utiliser une famille d'icônes homogène ; préférer les symboles reconnaissables et les libellés lorsque leur sens est ambigu.
- Préserver les proportions des images ; maîtriser cadrage, résolution, poids et droits d'utilisation. Ne pas inventer d'URL ou de ressources inexistantes.

## 7. UX et interactions
- Réduire les frictions et étapes inutiles ; privilégier des parcours prévisibles et une navigation claire.
- Utiliser des libellés concis, explicites et orientés action. Éviter le jargon et les faux boutons.
- Prévoir les états pertinents : normal, survol, focus, actif, désactivé, chargement, vide, erreur et succès.
- Maintenir la stabilité de l'interface pendant le chargement ; préserver les saisies lors des erreurs lorsque possible.
- Donner un retour clair aux actions, permettre la correction et prévenir les erreurs destructrices.
- Préserver les fonctionnalités, données, liens et contrats existants lors des changements visuels.

## 8. Responsive et accessibilité
- Concevoir pour les supports réellement ciblés ; adopter mobile-first lorsque pertinent.
- Utiliser des layouts fluides et des points de rupture dictés par le contenu, non par des appareils arbitraires.
- Tester les largeurs pertinentes, textes longs, contenus variables, zoom et orientations utiles ; éviter débordements et chevauchements.
- Viser WCAG 2.2 AA : contraste du texte normal >= 4,5:1, grand texte >= 3:1 ; contraste non textuel >= 3:1 lorsque requis.
- Assurer navigation clavier, focus visible et non masqué, noms accessibles, HTML sémantique et alternatives textuelles adaptées.
- Respecter les cibles interactives de 24 x 24 pixels CSS minimum ou les exceptions WCAG ; privilégier 44 x 44 lorsque possible pour le tactile.
- Respecter prefers-reduced-motion et ne pas rendre une interaction dépendante exclusivement du survol.

## 9. Mouvement et performances
- Utiliser les animations pour expliquer un changement, confirmer une action ou guider l'attention ; éviter les animations décoratives envahissantes.
- Garder des durées et courbes cohérentes ; privilégier transform et opacity lorsque adaptés.
- Optimiser les médias, polices, rendus et chargements selon les besoins réels. Prévenir les décalages de mise en page.
- Ne pas sacrifier l'accessibilité, la stabilité ou les performances pour un effet visuel.

## 10. Implémentation
- Respecter la stack, les conventions du projet et la séparation des responsabilités.
- Privilégier CSS natif et composants existants lorsque suffisants ; éviter les styles dupliqués, !important et dimensions rigides sans justification.
- Limiter les modifications au périmètre demandé. Ne pas refondre un écran entier pour un ajustement local.
- Pour une référence visuelle précise, reproduire fidèlement les proportions, alignements et détails demandés avant d'ajouter toute initiative.

## 11. Validation visuelle
- Ne pas considérer une interface terminée uniquement parce que le code compile.
- Si un navigateur ou un outil de capture est disponible, contrôler le rendu réel des écrans concernés aux tailles pertinentes.
- Vérifier hiérarchie, alignements, espacements, contraste, débordements, états et interactions affectés.
- Pour une référence fournie, comparer le résultat à celle-ci et corriger les écarts significatifs.
- Si le rendu ne peut être inspecté, effectuer les contrôles statiques possibles et signaler explicitement la limite ; ne jamais prétendre avoir vérifié visuellement.

## 12. Économie de ressources
- Réutiliser le contexte valide ; lire seulement les styles, composants et références nécessaires.
- Ne pas lancer d'audit complet, de recherche d'inspiration externe ou de refonte sans besoin réel.
- Limiter les captures et sorties d'outils ; comparer à nouveau uniquement si une modification le justifie.
- Adapter les vérifications à l'impact du changement. Ne jamais supprimer un contrôle indispensable pour économiser des tokens.
- Arrêter lorsque la demande est satisfaite et le résultat suffisamment vérifié ; rendre compte brièvement des changements et limites.

## Identité de Memoria Corti

- Utiliser le vert uni `#273b31` sur l’Accueil et sa version assombrie dans Parcourir et les fiches de ville. Employer l’ivoire `#f5f1e9` pour les textes sur fond sombre et les surfaces claires, le vert `#38583b` pour les actions, le cuivre `#b96f48` pour les récits et le bleu `#4e8595` pour la carte et les trajets.
- Afficher le logo fourni seul. Composer les titres en Georgia et le texte en Futura PT Light. Si la police locale est incomplète, utiliser Jost Light pour conserver une graisse uniforme sur les caractères accentués.
- Centrer la navigation flottante en verre translucide avec les trois entrées « Accueil », « Carte » et « Parcourir ». Réserver les cartes de ville à « Parcourir ».
- Écrire **Corti**, **Aiacciu** et **Bastìa**. Empiler les grandes cartes photographiques en une colonne. Superposer les titres à la photo, couper volontairement le bas des lettres et diffuser les couleurs de chaque photo autour de son contour. Aiacciu et Bastìa sont actuellement grisées, avec un grand cadenas simple, sans pastille, centré sur chaque photo et la mention « Prochainement » en haut à gauche.
- Sur la fiche de ville, partir d’une photo nette qui devient progressivement floue derrière le titre et le bouton « Commencer ». Afficher ensuite le nombre d’étapes, la durée et les autres photos de la ville.
- Sur la carte, centrer l’icône et le libellé « Corti » dans leur pastille. « Arrêter » termine le guidage et efface les éléments du trajet actif.
