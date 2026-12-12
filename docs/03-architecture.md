# 03 — Architecture

## Options comparées

| | A. Apps Script (module Gmail + appli web) | B. Extension Chrome + petit serveur | C. Module Gmail publié (scopes restreints) |
|---|---|---|---|
| Bouton dans la fenêtre de rédaction | Icône dans la barre du bas, qui ouvre un panneau | **Vrai bouton à côté de « Envoyer »** | Icône dans la barre du bas, qui ouvre un panneau |
| Lire le texte du mail | Via le brouillon enregistré (`GmailApp`) | Directement dans la page | Via le brouillon enregistré |
| Serveur à gérer | **Aucun** (hébergé par Google) | Oui (Firebase / Cloud Run) | Aucun |
| Coût | **0 €** | ~0 € au début (offres gratuites) | Audit CASA annuel (payant) |
| Marche sur mobile | Oui (les modules Gmail s'affichent sur mobile) | Non | Oui |
| Publiable pour tous | Difficile (scopes restreints) | **Oui, avec `gmail.send` seulement** | Oui mais lourd et cher |
| Temps pour un prototype | **1–2 soirées** | 1–2 semaines | — |

## Décision : on avance par phases

### Phase 1 — Prototype perso en Apps Script (option A)
But : l'utiliser **moi-même dès cette semaine** et valider l'usage réel avant d'investir.

```
Gmail (fenêtre de rédaction)
  └─ icône « CC Approve »  ──► carte : relecteur (parmi les Cc) + petit mot + [Demander la validation]
                                   │
                                   ▼
                     Apps Script (s'exécute en tant que moi)
                       1. retrouve le brouillon (dernier brouillon modifié dont À/Cc correspondent)
                       2. enregistre : id du brouillon, empreinte du contenu, relecteur, jeton secret, date
                          (PropertiesService)
                       3. envoie au relecteur un mail HTML : aperçu + 2 liens
                                   │
                                   ▼
                     Appli web Apps Script  (doGet ?t=<jeton>)
                       ├─ Valider    → vérifie que le brouillon n'a pas bougé → draft.send() → me notifie
                       └─ Modifier   → formulaire (texte modifiable + commentaire)
                                        → m'envoie la version corrigée + différences
```

Points de conception :
- **Le mail en attente reste un brouillon dans MA boîte**, et c'est lui qu'on envoie, donc la signature, les pièces jointes et le fil de discussion sont gardés à l'identique.
- **Empreinte du contenu** : si je modifie le brouillon après la demande, la validation n'envoie rien et me prévient (on n'envoie jamais une version que le relecteur n'a pas vue).
- **Jeton** aléatoire, à usage unique, qui expire au bout de 7 jours. L'appli web est en mode « s'exécute en tant que moi, accessible à tous » : c'est le jeton qui protège.
  Limite connue : quelqu'un à qui le relecteur transfère le lien peut aussi valider. Ça suffit pour un prototype.
- Retrouver le brouillon : le module ne connaît que les destinataires, pas l'id du brouillon. On prend le brouillon le plus récemment modifié dont À+Cc correspondent, et on **l'affiche dans la carte pour confirmation** (objet + début du texte) avant d'envoyer la demande.
- Quotas Apps Script pour un compte gratuit : environ 100 destinataires par jour, largement assez.

#### Ce qui a été construit (12/12/2026) — `src/`
| Fichier | Rôle |
|---|---|
| `appsscript.json` | Manifeste : déclencheur de rédaction (`draftAccess: METADATA`), page d'accueil, appli web, **scopes minimaux** (un seul restreint : `gmail.compose`) |
| `Cards.js` | Cartes Gmail : choix du relecteur + petit mot → confirmation du brouillon → demande envoyée ; liste des demandes + Annuler |
| `Gmail.js` | API Gmail (service avancé) : retrouver le brouillon, le lire, empreinte, envoyer le brouillon, envoyer un mail HTML |
| `Requests.js` | Stockage des demandes (jeton, statut, expiration, purge) |
| `Mails.js` | Mails au relecteur / à l'expéditeur, différences mot à mot |
| `WebApp.js` + `Review.html` | Page de validation : **ouvrir le lien ne fait rien**, il faut cliquer sur un bouton (certains antivirus de messagerie ouvrent les liens automatiquement). Mode démo `?demo=1` |
| `Message.html` + `Styles.html` | Pages d'état (déjà traité, lien invalide…) et feuille de style Material 3 commune |

On a choisi le service avancé Gmail plutôt que `GmailApp`, parce que `GmailApp` exige le scope le plus large (`https://mail.google.com/`). Le code reste ainsi réutilisable pour la version publiée.

### ⚠️ Constat pour la Marketplace (12/12/2026)
La page de validation « s'exécute en tant que » **la personne qui l'a déployée**. Le prototype marche donc **pour un seul expéditeur** (moi). Pour que n'importe qui puisse installer l'outil, l'envoi final doit se faire avec l'autorisation de *chaque* expéditeur, ce qui demande un **serveur** qui garde un jeton OAuth par utilisateur.
Il existe aussi deux boutiques distinctes :
- **Google Workspace Marketplace** = modules Gmail (comme le prototype). Pour lire le brouillon, il faut `gmail.compose` (restreint), donc l'audit CASA annuel.
- **Chrome Web Store** = extensions Chrome. Elles lisent le mail dans la page, donc `gmail.send` suffit, sans audit.
Choix à faire après les tests de la phase 1 (D6).

### Phase 2 — Produit publiable (option B, à confirmer après la phase 1)
- Extension Chrome (Manifest V3 + InboxSDK) : bouton « Faire valider » à côté de « Envoyer », qui lit le contenu complet.
- Serveur léger (Firebase Functions + Firestore, ou Cloud Run) : stocke le mail en attente (chiffré, supprimé après envoi), héberge la page de relecture, envoie le mail final avec **`gmail.send` seulement** (scope sensible → pas d'audit CASA).
- Questions ouvertes : comment récupérer les **pièces jointes** depuis l'extension, comment garder le **fil de discussion** (`threadId` + en-têtes `In-Reply-To`), et la gestion des signatures.

### Phase 3 — Bonus
- Boutons AMP directement dans le mail du relecteur (Gmail).
- Plusieurs relecteurs, relances automatiques, historique « validé par… ».
- Outil MCP « demander une validation » pour Claude.
- Version Outlook (Office Add-in).

## Registre des décisions
| # | Date | Décision | Pourquoi |
|---|---|---|---|
| D1 | 2026-12-12 | Pas de MCP pour le produit | Le MCP connecte une IA à des outils, il n'ajoute pas d'interface dans Gmail |
| D2 | 2026-12-12 | Le relecteur n'installe rien : il reçoit un mail avec des liens | Ça marche avec toutes les messageries, sans friction |
| D3 | 2026-12-12 | Phase 1 en Apps Script, pour mon usage perso | Gratuit, sans serveur, prototype en 1–2 soirées, valide l'usage |
| D4 | 2026-12-12 | Publication visée avec `gmail.send` seulement | Évite l'audit CASA lié aux scopes restreints |
| D5 | 2026-12-12 | On envoie le brouillon d'origine, protégé par une empreinte du contenu | Mail final identique, et jamais de version non relue |
| D6 | 2026-12-12 | Objectif final : publication sur une boutique (pas de proposition à Google). Boutique à trancher après la phase 1 : Workspace Marketplace (module, audit CASA) ou Chrome Web Store (extension, sans audit) | Voir « Constat pour la Marketplace » |
| D7 | 2026-12-12 | Service avancé Gmail + scopes déclarés à la main | Un seul scope restreint au lieu de l'accès complet à la boîte |
| D8 | 2026-12-12 | Le lien du relecteur ouvre une page, la validation demande un clic + confirmation | Les antivirus de messagerie ouvrent parfois les liens tout seuls |
| D9 | 2026-12-12 | Cible : **Google Workspace Marketplace**, publication publique depuis le compte perso. Architecture v2 proposée : option A « 100 % Apps Script, sans appel réseau sortant » (voir [05-marketplace](05-marketplace.md)), en attente de validation | Probablement pas d'audit CASA, aucun serveur à payer |
