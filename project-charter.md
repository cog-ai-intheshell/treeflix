# Semantic Association Tree

## 1. Objectif du projet

Créer une application web interactive permettant à un utilisateur de réaliser un exercice chronométré d’**associations sémantiques arborescentes**.

Le principe est simple :

* un mot est affiché au centre de l’écran ;
* ce mot possède 3 branches ;
* l’utilisateur doit saisir un mot associé sur chacune des branches ;
* chaque nouveau mot devient à son tour un nœud avec 3 nouvelles branches ;
* l’arbre continue ainsi à se développer ;
* l’utilisateur dispose de **5 minutes** pour créer le plus grand nombre possible de nœuds.

L’application doit également gérer :

* des comptes utilisateurs ;
* une liste de mots spécifique à chaque utilisateur ;
* un historique de résultats spécifique à chaque utilisateur ;
* la création automatique des fichiers nécessaires lorsqu’un nouvel utilisateur est ajouté.

---

# 2. Parcours général

Le parcours doit être :

```text
Connexion
    ↓
Authentification
    ↓
Chargement du profil utilisateur
    ↓
Chargement du words.json personnel
    ↓
Sélection aléatoire d'un mot
    ↓
Lancement de la partie
    ↓
Timer de 5 minutes
    ↓
Création de l'arbre
    ↓
Fin du temps
    ↓
Calcul du score
    ↓
Sauvegarde automatique
    ↓
Écran de résultats
```

---

# 3. Architecture des données

Créer un dossier global :

```text
/data/
```

Avec cette structure :

```text
/data/
    users.json

    /users/
        /augustin/
            words.json
            results.json

        /paul/
            words.json
            results.json

        /thomas/
            words.json
            results.json
```

Chaque utilisateur possède donc son propre environnement de données.

---

# 4. Gestion des utilisateurs

Tous les utilisateurs sont déclarés dans :

```text
/data/users.json
```

Exemple :

```json
{
  "users": [
    {
      "id": "augustin",
      "username": "Augustin"
    },
    {
      "id": "paul",
      "username": "Paul"
    }
  ]
}
```

Chaque utilisateur doit avoir au minimum :

```text
id
username
```

`id` doit être unique et servir de nom pour son dossier utilisateur.

Exemple :

```text
id = augustin
```

correspond à :

```text
/data/users/augustin/
```

---

# 5. Authentification

L'application doit commencer par un écran de connexion.

Afficher :

```text
Identifiant

[ Se connecter ]
```

Lors de la connexion :

1. lire `users.json` ;
2. rechercher l'utilisateur ;
3. charger son environnement ;
4. créer une session utilisateur ;
5. rediriger vers l'écran principal.

L'identifiant suffit pour se connecter. Aucun mot de passe n'est demandé ou stocké.

---

# 6. Création automatique des fichiers utilisateurs

Il doit être possible d'ajouter un utilisateur simplement en modifiant :

```text
users.json
```

Par exemple, si j'ajoute :

```json
{
  "id": "thomas",
  "username": "Thomas"
}
```

l'application doit automatiquement détecter que :

```text
/data/users/thomas/
```

n'existe pas encore.

Elle doit alors créer :

```text
/data/users/thomas/
    words.json
    results.json
```

Cette vérification doit idéalement être effectuée au démarrage du serveur.

Créer une fonction dédiée, par exemple :

```text
initializeUsers()
```

ou :

```text
provisionUsers()
```

Cette fonction doit :

1. lire `users.json` ;
2. parcourir tous les utilisateurs ;
3. vérifier si le dossier personnel existe ;
4. créer le dossier s'il n'existe pas ;
5. vérifier `words.json` ;
6. le créer s'il n'existe pas ;
7. vérifier `results.json` ;
8. le créer s'il n'existe pas.

Très important :

**ne jamais écraser les fichiers existants.**

---

# 7. Structure initiale de `words.json`

Lorsqu'un utilisateur est créé, générer :

```json
{
  "words": []
}
```

Il sera ensuite possible d'ajouter manuellement les mots disponibles pour cet utilisateur.

Exemple :

```json
{
  "words": [
    "animal",
    "voyage",
    "argent",
    "maison",
    "musique",
    "guerre",
    "amour",
    "technologie",
    "océan",
    "ville"
  ]
}
```

---

# 8. Structure initiale de `results.json`

Lorsqu'un utilisateur est créé, générer :

```json
{
  "results": []
}
```

Chaque nouvelle partie doit être ajoutée dans ce tableau.

---

# 9. Sélection du mot de départ

Lorsqu'une nouvelle partie démarre :

1. identifier l'utilisateur connecté ;
2. charger son `words.json` ;
3. sélectionner aléatoirement un mot dans la liste ;
4. utiliser ce mot comme racine de l'arbre.

Exemple :

```text
words.json

        ↓

[
 "animal",
 "argent",
 "voyage",
 "musique"
]

        ↓ RANDOM

      "voyage"

        ↓

Création du nœud racine
```

Créer une fonction :

```text
getRandomWord(userId)
```

Le mot racine ne compte pas dans le score.

---

# 10. Interface principale du jeu

L'écran principal doit contenir principalement :

```text
Temps restant
Score
Arbre sémantique
```

Par exemple :

```text
05:00                          0 NŒUD

                 ANIMAL

           /        |        \
          +         +         +
```

L'interface doit rester très visuelle et minimaliste.

---

# 11. Fonctionnement de l'arbre

Le mot de départ constitue le premier nœud.

Chaque nœud possède exactement :

```text
3 branches
```

Exemple :

```text
                    ANIMAL
                 /     |     \
              Chien   Lion   Oiseau
```

Lorsqu'un utilisateur ajoute un mot :

```text
Chien
```

ce mot devient automatiquement un nouveau nœud :

```text
                    ANIMAL
                 /     |     \
              Chien   Lion   Oiseau
             / | \
            +  +  +
```

Chaque nœud doit donc avoir une structure récursive.

Exemple logique :

```javascript
{
  id: "...",
  word: "chien",
  parentId: "...",
  children: []
}
```

Maximum :

```text
3 children par node
```

---

# 12. Création d'un nouveau nœud

Une branche vide doit être représentée visuellement comme une zone interactive.

Exemple :

```text
+
```

ou :

```text
[ ajouter ]
```

Lorsque l'utilisateur clique dessus :

1. transformer la branche en champ de saisie ;
2. mettre automatiquement le focus dans le champ ;
3. saisir le mot ;
4. valider avec `Enter` ;
5. créer le nouveau nœud ;
6. créer ses 3 nouvelles branches ;
7. incrémenter le score.

Exemple :

```text
ANIMAL
   |
   +

clic

ANIMAL
   |
[________]

saisie

[chien]

Enter

ANIMAL
   |
 CHIEN
 / | \
+  +  +
```

---

# 13. Interaction clavier

L'expérience doit être extrêmement rapide.

L'utilisateur ne doit pas perdre de temps à manipuler l'interface.

Prévoir :

```text
Enter
```

pour valider un mot.

Lorsqu'un nœud est créé, permettre une navigation fluide entre les branches disponibles.

Idéalement, minimiser le nombre de clics nécessaire.

Le focus clavier doit être géré proprement.

---

# 14. Timer

Chaque partie dure exactement :

```text
5 minutes
```

soit :

```text
300 secondes
```

Afficher en permanence :

```text
05:00
04:59
04:58
...
00:01
00:00
```

Le timer commence seulement lorsque la partie est réellement lancée.

À :

```text
00:00
```

l'application doit immédiatement :

* arrêter la partie ;
* désactiver tous les champs ;
* empêcher la création de nouveaux nœuds ;
* calculer le score ;
* enregistrer la partie.

---

# 15. Score

La métrique principale est :

```text
nombre de nœuds créés
```

Le mot racine n'est pas comptabilisé.

Exemple :

```text
Animal
├── Chien
├── Chat
└── Lion
```

Score :

```text
3
```

Afficher le score en direct pendant la partie.

Exemple :

```text
NŒUDS : 37
```

---

# 16. Profondeur maximale

Calculer également :

```text
maxDepth
```

Exemple :

```text
Animal
  ↓
Chien
  ↓
Labrador
  ↓
Golden Retriever
```

La profondeur maximale peut ici être :

```text
3
```

si la racine correspond au niveau 0.

Conserver la même convention dans toute l'application.

---

# 17. Sauvegarde des résultats

À la fin de chaque partie, ajouter automatiquement une entrée dans :

```text
/data/users/{userId}/results.json
```

Exemple :

```json
{
  "results": [
    {
      "id": "game_001",
      "date": "2026-08-23T09:30:00+02:00",
      "rootWord": "animal",
      "nodesCreated": 47,
      "maxDepth": 5,
      "durationSeconds": 300
    }
  ]
}
```

Pour chaque partie, stocker au minimum :

```text
id
date
rootWord
nodesCreated
maxDepth
durationSeconds
```

Utiliser de préférence un UUID comme identifiant de partie.

---

# 18. Historique

Les résultats précédents ne doivent jamais être supprimés lorsque l'utilisateur réalise une nouvelle partie.

Le fichier devient donc progressivement :

```json
{
  "results": [
    {
      "id": "game_1",
      "date": "...",
      "rootWord": "animal",
      "nodesCreated": 34,
      "maxDepth": 4,
      "durationSeconds": 300
    },
    {
      "id": "game_2",
      "date": "...",
      "rootWord": "voyage",
      "nodesCreated": 49,
      "maxDepth": 6,
      "durationSeconds": 300
    }
  ]
}
```

---

# 19. Écran de fin

Lorsque le timer arrive à zéro, afficher un écran de résultat.

Par exemple :

```text
PARTIE TERMINÉE

47
NŒUDS CRÉÉS

Profondeur maximale
5

Mot de départ
ANIMAL

[ Recommencer ]

[ Voir mes résultats ]
```

---

# 20. Nouvelle partie

Le bouton :

```text
Recommencer
```

doit :

1. terminer proprement la session précédente ;
2. charger à nouveau `words.json` ;
3. choisir un nouveau mot aléatoire ;
4. réinitialiser l'arbre ;
5. remettre le score à 0 ;
6. remettre le timer à 05:00 ;
7. démarrer une nouvelle partie.

---

# 21. Page résultats

Créer une page permettant à l'utilisateur connecté de consulter ses performances.

Afficher notamment :

```text
Meilleur score
Dernier score
Nombre de parties
Score moyen
```

Exemple :

```text
BEST SCORE
62

LAST GAME
47

AVERAGE
43.2

GAMES
18
```

Puis afficher l'historique :

```text
23/08/2026   Animal        47
22/08/2026   Voyage        42
20/08/2026   Technologie   62
```

---

# 22. Statistiques

Calculer à partir de `results.json` :

```text
bestScore
averageScore
lastScore
numberOfGames
averageDepth
bestDepth
```

Ces statistiques ne nécessitent pas forcément d'être stockées.

Elles peuvent être recalculées à partir de l'historique.

---

# 23. Visualisation de l'arbre

L'arbre va rapidement devenir très grand.

Le système de visualisation doit donc supporter :

* pan ;
* zoom ;
* déplacement de la caméra ;
* recentrage ;
* expansion dynamique de l'arbre.

Éviter que les nœuds se superposent.

Les connexions parent/enfant doivent rester clairement visibles.

Une librairie adaptée peut être utilisée, par exemple :

```text
React Flow
```

ou une autre solution de visualisation de graphes.

---

# 24. Positionnement automatique

Lors de la création d'un nœud, sa position doit être calculée automatiquement.

L'utilisateur ne doit pas avoir besoin de déplacer manuellement les nœuds.

Le layout doit conserver une logique arborescente :

```text
               ROOT

       A        B        C

    A1 A2 A3 B1 B2 B3 C1 C2 C3
```

L'algorithme peut adapter dynamiquement l'espacement en fonction de la profondeur.

---

# 25. Design

L'interface doit être :

* minimaliste ;
* très rapide ;
* élégante ;
* centrée sur l'exercice ;
* sans éléments inutiles.

Pendant une partie, les éléments principaux sont uniquement :

```text
timer
score
arbre
```

Éviter les menus ou boutons qui pourraient distraire l'utilisateur.

---

# 26. Animations

Prévoir des animations légères.

Lorsqu'un nouveau nœud apparaît :

```text
input
  ↓
validation
  ↓
apparition du node
  ↓
apparition de ses 3 branches
```

Utiliser des animations courtes.

Elles ne doivent jamais ralentir l'utilisateur.

---

# 27. État de la partie

Créer une structure claire représentant l'état courant.

Par exemple :

```javascript
{
  status: "playing",
  userId: "augustin",
  rootWord: "animal",
  startTime: "...",
  remainingSeconds: 218,
  nodesCreated: 27,
  maxDepth: 4,
  nodes: [...]
}
```

Les statuts possibles peuvent être :

```text
ready
playing
finished
```

---

# 28. Sécurité des données

Un utilisateur ne doit jamais pouvoir accéder aux données d'un autre utilisateur.

Par exemple :

```text
Augustin
```

ne doit pas pouvoir lire :

```text
/data/users/paul/results.json
```

Toutes les opérations doivent utiliser l'utilisateur authentifié côté serveur.

Ne jamais faire confiance à un `userId` envoyé librement par le frontend pour accéder aux fichiers.

---

# 29. API

Créer une API claire entre frontend et backend.

Exemples d'endpoints :

```text
POST /api/auth/login
POST /api/auth/logout

GET /api/me

GET /api/game/random-word

POST /api/game/result

GET /api/results

GET /api/stats
```

---

# 30. Exemple de login

```http
POST /api/auth/login
```

Payload :

```json
{
  "username": "Augustin"
}
```

Réponse :

```json
{
  "success": true,
  "user": {
    "id": "augustin",
    "username": "Augustin"
  }
}
```

Seuls `id` et `username` sont utilisés et renvoyés au frontend.

---

# 31. Random word API

```http
GET /api/game/random-word
```

Le backend :

```text
session utilisateur
        ↓
userId
        ↓
/data/users/{userId}/words.json
        ↓
random()
        ↓
mot
```

Réponse :

```json
{
  "word": "animal"
}
```

---

# 32. Sauvegarde du résultat

```http
POST /api/game/result
```

Exemple :

```json
{
  "rootWord": "animal",
  "nodesCreated": 47,
  "maxDepth": 5,
  "durationSeconds": 300
}
```

Le backend doit lui-même déterminer l'utilisateur via la session.

Puis écrire dans :

```text
/data/users/{authenticatedUserId}/results.json
```

---

# 33. Fonctions recommandées

Séparer clairement les responsabilités.

Par exemple :

```text
initializeUsers()
initializeUserFiles()

authenticateUser()
getCurrentUser()

getUserWords()
getRandomWord()

getUserResults()
saveGameResult()

calculateUserStats()
```

---

# 34. Séparation logique

Éviter de mélanger :

```text
gestion utilisateur
gestion des fichiers
logique du jeu
visualisation
authentification
statistiques
```

Prévoir des services séparés.

Par exemple :

```text
/services/
    authService
    userService
    wordService
    resultService
    gameService
```

---

# 35. Abstraction du stockage

Même si la V1 utilise des fichiers JSON, concevoir l'application pour pouvoir remplacer ensuite :

```text
JSON files
```

par :

```text
PostgreSQL
Supabase
SQLite
Firebase
```

sans avoir à réécrire toute la logique métier.

Par exemple, éviter que les composants frontend lisent directement les fichiers JSON.

Toutes les données passent par une couche backend/service.

---

# 36. Gestion des erreurs

Prévoir les cas suivants.

### `words.json` vide

Si :

```json
{
  "words": []
}
```

afficher :

```text
Aucun mot disponible pour cet utilisateur.
```

Ne pas lancer la partie.

### Fichier corrompu

Si un fichier JSON est invalide :

* ne pas écraser automatiquement son contenu ;
* remonter une erreur explicite côté serveur ;
* loguer le problème.

### Utilisateur inexistant

Refuser la connexion.

Afficher une erreur explicite :

```text
Identifiant inconnu.
```

---

# 37. Éviter les doublons de sauvegarde

Lorsque le timer atteint zéro, une partie ne doit être sauvegardée qu'une seule fois.

Même si :

* le composant React rerender ;
* plusieurs événements sont déclenchés ;
* l'utilisateur clique plusieurs fois.

Prévoir une protection contre les doubles écritures.

---

# 38. Persistance JSON robuste

Les écritures dans `results.json` doivent être faites de manière sûre.

Éviter :

```text
lecture
modification
écriture
```

simultanées qui pourraient corrompre le fichier.

Utiliser si nécessaire :

* verrouillage ;
* écriture atomique ;
* fichier temporaire puis rename.

---

# 39. Priorité MVP

La première version doit prioriser :

### P0 — indispensable

* login ;
* users.json ;
* provisioning automatique ;
* words.json individuel ;
* results.json individuel ;
* mot aléatoire ;
* arbre à 3 branches ;
* création récursive ;
* timer 5 minutes ;
* score ;
* sauvegarde ;
* écran de résultat.

### P1 — important

* historique ;
* statistiques ;
* zoom/pan ;
* profondeur maximale ;
* animations.

### P2 — amélioration

* analyses avancées ;
* comparaison des performances ;
* dashboards ;
* export des données.

---

# 40. Structure de projet suggérée

Exemple :

```text
/
├── data/
│   ├── users.json
│   └── users/
│       ├── augustin/
│       │   ├── words.json
│       │   └── results.json
│       └── paul/
│           ├── words.json
│           └── results.json
│
├── src/
│   ├── components/
│   │   ├── SemanticTree
│   │   ├── SemanticNode
│   │   ├── Timer
│   │   ├── Score
│   │   └── Results
│   │
│   ├── pages/
│   │   ├── Login
│   │   ├── Game
│   │   └── Results
│   │
│   ├── services/
│   │   ├── authService
│   │   ├── userService
│   │   ├── wordService
│   │   ├── gameService
│   │   └── resultService
│   │
│   └── utils/
│
└── server/
    ├── routes/
    ├── middleware/
    └── services/
```

La structure exacte peut être adaptée au framework déjà présent dans le repository.

---

# 41. Contraintes d'implémentation pour Codex

Avant de modifier le projet :

1. analyser l'architecture existante ;
2. identifier le framework et les dépendances déjà utilisées ;
3. réutiliser au maximum les conventions existantes ;
4. éviter de recréer inutilement des composants déjà présents ;
5. ne pas introduire de dépendances lourdes sans justification.

Ensuite :

1. implémenter l'architecture de données ;
2. implémenter le provisioning automatique ;
3. implémenter l'authentification ;
4. implémenter les services de lecture/écriture JSON ;
5. implémenter le jeu ;
6. implémenter le timer ;
7. implémenter la sauvegarde ;
8. implémenter l'historique ;
9. tester le parcours complet.

---

# 42. Critères de validation

L'implémentation est considérée comme fonctionnelle si le scénario suivant fonctionne intégralement :

```text
1. J'ajoute "Thomas" dans users.json.

2. Je lance l'application.

3. L'application crée automatiquement :

   /data/users/thomas/words.json
   /data/users/thomas/results.json

4. J'ajoute plusieurs mots dans son words.json.

5. Thomas se connecte.

6. Il lance une partie.

7. Un mot est choisi aléatoirement dans SON words.json.

8. Le timer démarre à 05:00.

9. Thomas crée des associations.

10. Chaque nouveau mot crée automatiquement 3 nouvelles branches.

11. Le compteur de nœuds augmente.

12. À 00:00, les inputs sont bloqués.

13. Le score final est calculé.

14. Une entrée est ajoutée à SON results.json.

15. Thomas peut consulter son historique.

16. Aucun autre utilisateur ne peut accéder à ses données.
```




# UX

L'interface doit etre inspiré du design Netflix cool. l'interface doit être cool.
Fais du sound design.
On doit pouvoir se deplacer librement avec la souris sur le graph.
On doit pouvoir modifier un mot en cliquant sur le noeud.
Quand on est sur la hero page on peut soit lancer une nouvelle partie, soit voir les differents arbres que nous avons réaliser.
tu t'inspirera du design fais ici https://github.com/cog-ai-intheshell/pitchflix
nottement pour le choix du mots initiale tu feras de la meme manière.
