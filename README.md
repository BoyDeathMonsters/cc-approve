# CC Approve — « Faire valider par la personne en copie »

> Avant d'envoyer un mail, le soumettre à la personne en copie. Elle valide en un clic → le mail part exactement comme prévu. Elle corrige → je reçois ses modifications.

## Le problème

Quand j'écris un mail avec quelqu'un en copie, c'est souvent parce que je parle **en son nom** ou de **son sujet**. J'aimerais son accord avant l'envoi. Aujourd'hui dans Gmail il faut :

1. transférer le brouillon à la personne (copier-coller),
2. attendre sa réponse,
3. reporter ses corrections à la main,
4. renvoyer le vrai mail.

Gmail n'a aucune fonction native pour ça.

## La solution visée

Un bouton **« Faire valider par la copie »** dans la fenêtre de rédaction de Gmail :

```
Moi : j'écris le mail (À: client, Cc: Marie) → clic « Faire valider par Marie » + petit mot
  │
  ▼
Marie reçoit : « Florent veut ton feu vert avant d'envoyer ce mail » + aperçu
  │        [✅ Valider et envoyer]      [✏️ Proposer des modifs]
  │
  ├─ Valider  → le mail original part au client (Marie toujours en Cc), depuis MA boîte
  └─ Modifier → je reçois sa version corrigée + son commentaire, je renvoie ou j'ajuste
```

## Docs du projet

| Doc | Contenu |
|---|---|
| [docs/01-vision.md](docs/01-vision.md) | Le besoin, les utilisateurs, le parcours détaillé, ce qu'on ne fait pas |
| [docs/02-recherche.md](docs/02-recherche.md) | Ce qui existe déjà, ce que Google permet techniquement, les contraintes |
| [docs/03-architecture.md](docs/03-architecture.md) | Les options techniques comparées et le choix retenu, par phase |
| [docs/04-installation.md](docs/04-installation.md) | Installer le prototype et le tester (10 scénarios) |
| [docs/05-marketplace.md](docs/05-marketplace.md) | Passer à plusieurs utilisateurs et publier sur la Google Workspace Marketplace |
| [docs/journal.md](docs/journal.md) | Journal de développement daté (décisions, essais, problèmes) |

## Statut

🟢 **Phase 1 terminée** : le prototype marche dans le vrai Gmail (mono-utilisateur). Valider, proposer des modifications et le style Google sont testés.
🟠 **Phase 2 en cours** : version multi-utilisateurs et publication sur la **Google Workspace Marketplace** ([plan](docs/05-marketplace.md)).
