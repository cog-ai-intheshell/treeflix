# Semantic Tree

Application web autonome d'associations sémantiques chronométrées.

## Lancer

```bash
python3 server.py
```

Puis ouvrir `http://127.0.0.1:8000`. L'identifiant de démonstration est **Augustin**.

## Ajouter un utilisateur

1. Ajouter simplement `id` et `username` dans `data/users.json`.
2. Relancer le serveur : le dossier, `words.json` et `results.json` sont créés sans écraser les fichiers existants.

Vérifier les données sans démarrer le serveur avec `python3 server.py --check`.
