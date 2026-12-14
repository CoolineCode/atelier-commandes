# Appli de commandes – L'Atelier des Rêves

Appli de prise de commandes de la pâtisserie d'Ophélie (L'Atelier des Rêves, Leers, Nord), clients particuliers et professionnels. Ophélie est la seule utilisatrice, surtout sur tablette. Coline développe l'appli bénévolement et valide chaque mise en production.

Réponds en français, dans des termes simples : Coline est cheffe de projet cybersécurité, pas développeuse à plein temps. Dans l'interface, écris pour Ophélie (pâtissière), pas pour un informaticien.

## Technique

- HTML, CSS et JavaScript sans framework ni étape de build : `index.html`, `style.css`, `script.js` (un seul fichier, routeur par `#/…`).
- Données : Supabase (Postgres, Auth, règles RLS), région UE. Hébergement : GitHub Pages (dépôt **public**).
- `config.js` : `MODE: 'supabase'` en production, `'demo'` pour tester avec des données d'exemple dans le navigateur. Ne jamais commiter `MODE: 'demo'`.
- Bibliothèques figées dans `vendor/` (supabase-js, exceljs). Pas de CDN, pas de nouvelle dépendance sans en parler.
- `supabase/schema.sql` : base complète (installation neuve). `supabase/migrations/` : modifications datées de la base existante. `supabase/functions/` : envoi des emails (pas encore déployé, Brevo pas configuré). Le modèle d'email `_shared/email-template.js` sert aussi à l'aperçu dans l'appli.

## Fonctionnement métier (ne pas casser)

- Commandes : client, date et créneau de retrait, gâteaux, message, allergies, notes, statut (Reçue → En préparation → Prête → Retirée, ou Annulée). Capacités par jour et par créneau, jours de fermeture, temps forts (Noël, galette, Pâques).
- Retrait **uniquement à la boutique** (le retrait à domicile a été abandonné ; la colonne `lieu_retrait` reste, toujours « boutique »).
- **Email client obligatoire** : confirmation de commande par email ; tant que Brevo n'est pas configuré, l'email prérempli s'ouvre dans la messagerie de la tablette. Rappel 2 jours avant le retrait, à partir de 11 h 30 : préparé, désactivé.
- **Acompte** : montant et moyen saisis à la main. **Reste à payer** = total TTC − acompte (0 si payée), affiché partout : journée, fiche, encaissement, export, emails. Moyens de paiement indiqués au client : carte bancaire ou espèces.
- **Parts par recette** : Ophélie réalise des parts d'une recette (ex. 200 parts de fraisier pour le 22 au 24/12), puis monte des gâteaux de **tailles fixes** (4, 6, 8… parts). Les tailles d'une même recette puisent dans les mêmes parts. Affichage : parts commandées / réalisées, détail par taille, reste. Une commande qui dépasse déclenche une alerte : Ophélie enregistre ou non.
- **Tailles par type de gâteau** (Catalogue > Tailles par type) : la taille d'un gâteau se choisit dans la liste de son type.
- **Les individuels ne comptent pas dans les parts** : ils se comptent à l'unité dans « À produire ».

## Règles de travail

- Toujours sur une branche, jamais directement sur `main`. Coline relit et fusionne la demande de fusion elle-même.
- Petites modifications ciblées. Explique ce qui change pour Ophélie avant de modifier.
- À chaque version publiée, changer le numéro (format `AAAA-MM-JJ.n`) aux **5 endroits** : `APP_VERSION` dans `script.js`, `version.json`, et les 3 `?v=` de `index.html`. La tablette affiche alors « Nouvelle version disponible ».
- Tester en mode démo avant de proposer : passer `MODE: 'demo'` dans `config.js` en local uniquement, ouvrir l'appli avec Live Server (VS Code) ou `python3 -m http.server 8765`, puis remettre `MODE: 'supabase'`. Vérifier aussi l'affichage sur une largeur de tablette.
- Mettre à jour `README.md` quand une fonctionnalité change.

## Base de données (production)

- Ne jamais modifier la base de production toi-même. Une modification = un nouveau fichier `supabase/migrations/AAAAMMJJ_description.sql` + la même chose dans `schema.sql`. Coline le lance dans *Supabase > SQL Editor* **avant** de fusionner l'appli.
- Migrations **additives** et rejouables (`if not exists`), compatibles avec la version de l'appli encore en ligne. Pas de `drop` ni de suppression de données sans accord explicite.
- Toute nouvelle table : RLS activé, politique `admin_all` avec `private.is_admin()`, `revoke all … from anon`, droits explicites pour `authenticated`. Fonctions : `security invoker` et `set search_path = ''`.

## Sécurité et données personnelles

- **Aucune clé secrète dans le dépôt** (il est public) : ni `service_role`, ni `sb_secret_`, ni clé Brevo ou SumUp. `config.js` ne contient que la clé publique (`sb_publishable_`). Les secrets vont dans *Supabase > Edge Functions > Secrets*, saisis par la propriétaire du compte.
- Tout texte inséré dans le HTML passe par `esc()`. Pas d'`innerHTML` avec une donnée non échappée, pas de script en ligne, pas d'`eval`.
- Ne jamais lire, copier ni afficher de vraies données clients : pas de sauvegarde JSON ni d'export CSV dans le dépôt ou dans la conversation. Pour tester, utiliser le mode démo.
- RGPD : les allergies sont des données de santé (à ne garder que pour la commande). Données minimales, pas de nouveau champ personnel sans raison.

## Chantiers en attente

- Correctifs du pentest du 10/12/2026 : export CSV (neutraliser les cellules commençant par `=`, `+`, `-`, `@`), politique de sécurité du contenu (CSP), retrait du droit TRUNCATE, limite de taille à l'import Excel, adresse par défaut en 59115.
- RGPD : supprimer / anonymiser un client, purge automatique (allergies après le retrait, clients inactifs après 3 ans), allergies retirées des emails, mention d'information en bas des emails, déconnexion après inactivité, police hébergée avec l'appli (au lieu de Google Fonts).
- Plus tard : envoi automatique des emails (nom de domaine + Brevo), acompte en ligne SumUp, site internet.
