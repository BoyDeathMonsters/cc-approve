# Journal de développement

## 2026-12-12 — Cadrage

**Fait**
- Formulé le besoin : faire valider un mail par la personne en Cc avant l'envoi réel ([01-vision](01-vision.md)).
- Recherche ([02-recherche](02-recherche.md)) :
  - Gmail n'a rien de natif. Hiver propose des « Approvals », mais pour les équipes de support et avec un compte payant pour tout le monde.
  - Le module Gmail officiel ne lit que les destinataires du brouillon en cours, pas le texte.
  - `gmail.send` est un scope sensible (pas d'audit), `gmail.compose` est restreint (audit CASA).
- Choisi une approche par phases ([03-architecture](03-architecture.md)) : prototype Apps Script, puis extension Chrome + serveur si l'usage se confirme.

**Questions ouvertes**
- Compte Gmail utilisé : @gmail.com perso ou compte d'école Google Workspace ? (L'admin de l'école peut bloquer Apps Script ou les modules.)
- Nom du produit (« CC Approve » pour l'instant).

## 2026-12-12 — Phase 1 : prototype Apps Script écrit

**Décidé avec Florent**
- Tests sur **les deux comptes** (perso @gmail.com + école), en s'envoyant des mails à soi-même en Cc.
- Pas de proposition à Google : objectif **publication sur une boutique**.

**Fait**
- Code dans `src/` (voir le tableau dans [03-architecture](03-architecture.md)) : bouton dans la fenêtre de rédaction, confirmation du brouillon, mail au relecteur, page de validation (valider / proposer des modifs avec différences surlignées), notifications, annulation, expiration à 7 jours, protection contre les modifications après la demande.
- Vérifs locales : syntaxe OK sur tous les fichiers ; fonctions de texte testées dans Node (extraction des adresses, différences mot à mot, conversion HTML → texte, nettoyage des scripts).
- Guide d'installation et 10 scénarios de test : [04-installation](04-installation.md).
- Constat : le prototype marche pour un seul expéditeur, la version multi-utilisateurs demandera un serveur (D6).

**Pas encore vérifié** (il faut le vrai Gmail)
- Les fonctions qui appellent Google (cartes, API Gmail, page web) n'ont pas encore tourné : scénarios T1 à T10.

**Prochaine étape**
- Florent installe sur son compte perso (clasp ou copier-coller), puis on passe les scénarios T1 à T10 ensemble.

## 2026-12-12 — Installation sur le compte école

- clasp connecté au **compte école** (pas le perso comme prévu) : on teste d'abord là, avec l'adresse perso comme relecteur.
- `clasp create` a écrasé `appsscript.json` avec le manifeste par défaut : manifeste restauré avant le `push`. **À retenir pour la prochaine création de projet.**
- Projet Apps Script créé et code poussé. Page de validation déployée (déploiement versionné, URL inscrite dans `DEFAULT_WEBAPP_URL` de `Config.js`).
- Avant l'autorisation, la page répondait 403. Après l'autorisation (`verifierInstallation`) et l'installation du module de test dans Gmail : la page répond **sans connexion** (« Lien invalide » pour un faux jeton). **L'école n'empêche donc pas un relecteur extérieur d'ouvrir la page.**
- Mise à jour de la page : `clasp push`, puis `clasp update-deployment <id>`.

**Suite** : scénarios T1 à T10 dans le vrai Gmail.

## 2026-12-12 — Premiers tests réels et style Google

**Tests réels (compte école, relecteur = soi-même)**
- Le bouton ne se voyait pas : Gmail range les modules de rédaction dans le menu **⋮** de la fenêtre de rédaction (« Faire valider par la copie »). Ce n'est pas un bug, mais c'est à expliquer dans l'onboarding.
- **Bug 1** : « Le script n'est pas autorisé ». Il manquait les scopes `gmail.addons.current.action.compose` et `script.locale` (ce dernier est exigé par `useLocaleFromApp`). Corrigé, puis nouvelle autorisation par Florent.
- Florent a ensuite testé lui-même : **validation et modifications OK**.
- Re-tests par Claude via Chrome après le restyle : parcours « valider » (Test 2) et « proposer des modifications » avec différences et commentaire (Test 3) OK ; page « Déjà traité » OK ; affichage mobile (375 px) OK.

**Style**
- Retour de Florent : la page « faisait trop IA ». Refaite en **Material 3 / style Gmail** : barre du haut, puce d'état, avatar, boutons en pilule, champs « outlined », couleurs Google, pas d'émojis. `Styles.html` est partagé entre `Review.html` et la nouvelle `Message.html`.
- Les mails (demande, notifications) et le panneau Gmail ont été alignés sur ce style.
- La confirmation par `confirm()` du navigateur est remplacée par une confirmation en deux clics dans la page.
- Mode démo de la page : `?demo=1`, `?demo=edit`, `?demo=done`, `?demo=invalid`. Aucune donnée réelle : il sert aux tests d'affichage et aux futures captures pour la boutique.

**Bug 2 (corrigé)** : l'URL générique `/macros/s/…` renvoie **404** si le relecteur est connecté à plusieurs comptes Google. Pour un expéditeur Workspace, les liens utilisent maintenant `/a/macros/<domaine>/s/…`, qui marche aussi sans connexion (`toDomainUrl_` dans `Config.js`).

**Reste à faire**
- Tester sur le compte **@gmail.com perso** (URL générique, d'où le risque du bug 2 pour les relecteurs multi-comptes : à vérifier).
- Pièce jointe + réponse dans un fil existant (T8).
- Supprimer les brouillons de test « Test CC Approve 1/3 » restés dans Brouillons.

## 2026-12-12 — v2 multi-utilisateurs (option A)

**Décidé avec Florent** : option A, 100 % Apps Script, sans appel réseau sortant (voir [05-marketplace](05-marketplace.md)).

**Fait**
- Stockage séparé : demande complète dans les **propriétés de l'utilisateur** (privé), seulement la **décision** dans les propriétés du script (partagé, sans contenu du mail).
- La page relecteur ne lit plus la boîte de l'expéditeur. Elle enregistre la décision et envoie une **notification immédiate sans contenu** (depuis le compte du développeur).
- L'envoi se fait **côté expéditeur** (`Process.js`), par un déclencheur horaire ou à l'ouverture de CC Approve dans la barre latérale (bouton « Actualiser »).
- Objet et texte transmis à la page **après le `#`** du lien : ils ne passent jamais par le serveur. Vérifié en vrai : Gmail conserve le `#` et les accents s'affichent bien.
- Simulation locale (Node, faux services Google, deux comptes) : 9 scénarios OK.

**Test réel (compte école)**
- Demande, page relecteur, validation, notification « Validé par… » sans contenu, puis **envoi du mail à l'ouverture de CC Approve** : OK.
- Les demandes remplacées apparaissent bien comme « Annulée ».

**Bugs trouvés**
- **Demande à moitié créée** : le mail au relecteur partait avant la création du déclencheur, qui échouait. Corrigé : le déclencheur est créé d'abord, et il est devenu facultatif.
- **Autorisation `script.scriptapp` jamais accordée sur le compte école** malgré plusieurs validations (journal : « Vous n'êtes pas autorisé à appeler ScriptApp.getProjectTriggers »). La doc officielle autorise pourtant les déclencheurs horaires dans les modules Workspace (1 fois par heure au plus). Cause probable : une règle de l'admin ICAM, ou une case décochée à l'écran d'autorisation.
  → Le déclencheur est devenu **facultatif** : sans lui, l'envoi se fait à l'ouverture de CC Approve, et le texte affiché à l'expéditeur s'adapte.

**Suite**
- Passer le développement sur le **compte @gmail.com perso** (nouveau projet Apps Script) et y vérifier le déclencheur horaire.
- Puis : projet Google Cloud, écran de consentement, site (accueil, confidentialité, conditions).
