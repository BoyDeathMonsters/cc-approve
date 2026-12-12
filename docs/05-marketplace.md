# 05 — Publier sur la Google Workspace Marketplace

*Rédigé le 12/12/2026, à partir des pages officielles (liens en bas).*

## 1. Le problème à régler d'abord : passer à plusieurs utilisateurs

Le prototype ne marche **que pour son propriétaire**. Pourquoi :
- La page de validation (appli web) s'exécute **en tant que le développeur**. Elle peut lire et envoyer *mes* brouillons, pas ceux d'un autre utilisateur.
- Elle lit le brouillon en direct pour l'afficher au relecteur. Pour un autre utilisateur, ce brouillon est dans *sa* boîte, inaccessible.

Ce qui reste valable : le bouton dans Gmail s'exécute **en tant que l'utilisateur** qui l'a installé. Lui peut lire et envoyer ses propres brouillons.

### Contrainte qui décide de l'architecture : l'audit CASA
- `gmail.compose` est un scope **restreint**. Il faut la vérification OAuth et, **si l'appli stocke ou transmet des données Gmail vers des serveurs**, un audit de sécurité CASA par un laboratoire agréé, **à refaire chaque année**, prévu sur « plusieurs semaines » et payant (le prix n'est pas affiché par Google).
- Google dispense d'audit les applis « clients locaux ». D'après plusieurs développeurs, une extension Apps Script **sans `script.external_request`** (donc sans `UrlFetchApp` : rien ne sort de Google) a été validée **sans audit**. ⚠️ Ces témoignages viennent de forums, pas de la doc officielle : à confirmer auprès de l'équipe de vérification.
- ➜ Règle de conception : **aucun appel réseau sortant, aucun contenu de mail stocké hors de la boîte de l'utilisateur.**

### Options pour la v2

| | A. 100 % Apps Script, « local » | B. Apps Script + jeton OAuth par utilisateur | C. Serveur (Cloud Run + base) |
|---|---|---|---|
| Envoi après validation | **Automatique en moins d'1 h** (déclencheur horaire chez l'expéditeur) **+ bouton « Envoyer maintenant »** dans la notification | Immédiat | Immédiat |
| Appels réseau sortants | Aucun | Oui (`UrlFetchApp`) | Oui |
| Audit CASA | **Probablement pas** | Probablement | Oui |
| Coût / complexité | Faible | Moyen | Élevé (serveur à payer et à sécuriser) |
| Contenu du mail stocké chez le développeur | Non | Non (mais des jetons d'accès, oui) | Oui |

**Recommandation : A.** On publie vite et gratuitement. On pourra passer à B/C plus tard si les utilisateurs demandent l'envoi instantané.

### Fonctionnement de l'option A

```
Expéditeur (module Gmail, s'exécute en tant que lui)
  1. Demande → mail au relecteur avec l'APERÇU COMPLET du mail (comme aujourd'hui)
  2. Enregistre dans SES propriétés : jeton → id du brouillon, empreinte
  3. Enregistre dans les propriétés partagées du script : jeton → { expéditeur, statut: en attente }
     (aucun contenu de mail, seulement un statut)

Relecteur (page web, s'exécute en tant que le développeur, sans accès aux mails)
  4. Clique sur Valider → la page enregistre : jeton → statut « validé »
     Clique sur Modifier → la page enregistre le commentaire et le texte corrigé saisis par le relecteur
     (la page n'affiche plus le mail : l'aperçu est déjà dans le mail reçu)

Expéditeur
  5a. Toutes les heures, son déclencheur lit les statuts de SES jetons → envoie les brouillons validés
  5b. Ou tout de suite : la notification « Marie a validé » contient un bouton « Envoyer maintenant »
      → 2e déploiement web, en mode « s'exécute en tant que l'utilisateur qui y accède » → envoie son brouillon
```

> **État au 12/12/2026** : option A codée et testée en vrai sur le compte école (voir le [journal](journal.md)). Points 2, 4 et 5 ci-dessous : ✅. Point 3 (déclencheur) : bloqué sur le compte école (autorisation jamais accordée) ; rendu facultatif, à revérifier sur un compte @gmail.com. Point 1 : abandonné, l'envoi immédiat se fait à l'ouverture de CC Approve dans Gmail.

Points à vérifier par un prototype (dans cet ordre) :
1. Une appli web en mode « utilisateur qui y accède », dans le même projet, réutilise-t-elle l'autorisation donnée à l'installation du module ?
2. Les propriétés partagées du script sont-elles bien lues et écrites par tous les utilisateurs du module ? La limite est de 500 Ko au total : il faudra purger les demandes terminées, ou passer à une feuille Google du développeur.
3. Le déclencheur horaire, créé par le module chez chaque utilisateur (au plus 1 par heure, c'est la limite pour les modules).
4. La notification à l'expéditeur : qui l'envoie, puisque la page relecteur s'exécute en tant que le développeur ? Piste : la page ne fait que noter le statut, et c'est le déclencheur de l'expéditeur qui lui envoie la notification.
5. **Préremplir le texte en mode « modifier » sans que le contenu passe par le développeur** : le lien du mail contient le texte encodé **après le `#`** (`…/exec?t=…&a=edit#<texte>`). Le navigateur n'envoie jamais cette partie au serveur. La page la lit côté navigateur avec `google.script.url.getLocation()`. Seul le texte corrigé par le relecteur est renvoyé, puis l'expéditeur calcule les différences avec son brouillon. Taille à tester (mails longs).

## 2. Démarches de publication (dans l'ordre)

1. **Compte développeur** : utiliser le compte **@gmail.com perso** plutôt que celui de l'école, qui disparaîtra à la fin des études et que l'admin peut restreindre. Un compte @gmail.com ne peut publier qu'en **public**, et c'est ce qu'on veut.
2. **Projet Google Cloud standard** : le projet par défaut d'Apps Script ne peut pas servir à publier. Créer un projet Cloud, puis l'associer au script (Paramètres du projet → Projet Google Cloud).
3. **Écran de consentement OAuth** : nom = « CC Approve » (le même que la fiche boutique), type **Externe**, statut **En production**, liste exacte des scopes, logo, e-mail d'assistance, **domaines autorisés** (vérifiés dans Search Console).
4. **Vérification de la marque** (2-3 jours ouvrés), puis **vérification OAuth** des scopes restreints (« plusieurs semaines » possibles) avec une **vidéo de démo** non répertoriée sur YouTube.
5. **Google Workspace Marketplace SDK** : activer le SDK, puis configurer l'appli (visibilité **Publique**, ⚠️ définitive), l'ID de déploiement du module, les scopes et les infos développeur.
6. **Fiche boutique** : nom (50 caractères max, sans « Google »), description courte (200), description longue, icônes 32×32 et 128×128 (carrées, fond transparent), bannière 220×140, 1 à 10 captures en 1280×800, liens : **conditions d'utilisation, politique de confidentialité, assistance** (et site du développeur).
7. **Soumettre** → examen par l'équipe Marketplace (« quelques jours »). Pas de frais d'inscription mentionnés.

## 3. Ce qu'il faut produire

| Élément | Statut |
|---|---|
| Architecture v2 multi-utilisateurs (option A) | À coder après validation du choix |
| Site public : accueil + confidentialité + conditions + assistance | À faire (GitHub Pages, domaine `boydeathmonsters.github.io` à vérifier dans Search Console) |
| Icônes 32/128, bannière 220×140 | À faire |
| Captures 1280×800 | Avec le mode démo `?demo=1` + le panneau Gmail |
| Vidéo de démo (YouTube non répertoriée) | À faire à la fin |
| Projet Cloud + écran de consentement + SDK | Florent (dans son compte), guidé pas à pas |

## Sources
- [Publier une appli](https://developers.google.com/workspace/marketplace/how-to-publish) · [Examen des applis](https://developers.google.com/workspace/marketplace/about-app-review) · [Fiche boutique](https://developers.google.com/workspace/marketplace/create-listing) · [Configurer le SDK](https://developers.google.com/workspace/marketplace/enable-configure-sdk) · [Publier un module](https://developers.google.com/workspace/add-ons/how-tos/publish-add-on-overview)
- [Vérification des scopes restreints](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- Retours de développeurs sur l'audit et Apps Script : [1](https://groups.google.com/g/google-apps-script-community/c/-A00Ngimg1A) · [2](https://groups.google.com/g/google-apps-script-community/c/LODyY26RhnA) · [3](https://groups.google.com/g/google-apps-script-community/c/NiilOIJABE4) · [4](https://discuss.google.dev/t/security-assessment-requirements-for-an-apps-script-sheets-editor-add-on-using-the-restricted-drive-scope/411343)
