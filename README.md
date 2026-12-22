# NEXUS — Cerveau collectif
Version autonome du site : HTML, CSS, JavaScript et PDF.js local.
La base Supabase d’origine ne change pas. Aucun cours, compte, mot de passe ou jeton privé dans ce dépôt. config.js contient uniquement l’URL du projet et une clé publiable. Les documents restent dans le bucket privé, protégés par les permissions de Supabase.

## Déploiement GitHub Pages
Déposer le contenu de ce dossier à la racine d’un nouveau dépôt public nommé nexus. Dans Settings > Pages, choisir Deploy from a branch, main, / (root). Après publication, autoriser l’adresse HTTPS exacte du nouveau site dans Supabase Auth > URL Configuration, en conservant l’adresse actuelle durant les tests.

## Tests locaux
Depuis ce dossier, lancer python -m http.server 8000, ouvrir http://localhost:8000. Un serveur est nécessaire aux modules PDF.js. Ne pas publier des fichiers de cours ou d’export, ni de clés secrètes.
