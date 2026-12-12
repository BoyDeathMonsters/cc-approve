# 02 — Recherche (12/12/2026)

## A. Est-ce que ça existe déjà ?

| Outil | Ce qu'il fait | Pourquoi ce n'est pas notre besoin |
|---|---|---|
| **Gmail natif** | Rien. Pas de validation avant envoi. | — |
| **Hiver** (extension Gmail payante) | Fonction « Approvals » : demander la validation d'un manager avant une réponse sensible. [hiverhq.com](https://hiverhq.com/features/shared-drafts) · [aide](https://help.hiverhq.com/collaborate/shared-drafts) | Pensé pour les boîtes partagées du service client. Le relecteur doit être dans l'équipe Hiver (compte payant). |
| **Front** | Brouillons partagés + commentaires @mention. [aide Front](https://help.front.com/en/articles/2216) | Pas de vrai bouton valider/refuser, tout le monde doit être sur Front. |
| **Missive**, **Spark**, **Zoho Mail** | Brouillons partagés entre coéquipiers. [Missive](https://missiveapp.com/docs/core-features/conversations/drafts) · [Spark](https://sparkmailapp.com/help/spark-for-teams/shared-drafts-spark) · [Zoho](https://www.zoho.com/mail/email-and-folder-sharing.html) | Autre client mail, et le relecteur doit l'utiliser aussi. |
| **Outils de validation pour agents IA** (ex. [comail](https://comail.io/use-cases/email-review)) | Un humain valide un mail écrit par une IA. | Le relecteur est l'utilisateur lui-même, pas la personne en copie. |

**Conclusion : la brique « faire valider » existe dans les outils d'équipe payants. Mais aucun outil ne fait « la personne en Cc valide depuis sa propre messagerie, sans compte, en 1 clic, puis ça part tout seul ».** Le concept a sa place, et il est assez simple pour qu'on puisse le construire.

## B. Ce que Google permet techniquement

On n'a **pas besoin du code source de Gmail**. Google ouvre deux portes officielles et une non officielle.

### 1. Module complémentaire Gmail (« Google Workspace Add-on ») — officiel
- Ajoute une icône dans la fenêtre de rédaction (déclencheur `composeTrigger`). [Doc compose](https://developers.google.com/workspace/add-ons/gmail/extending-compose-ui) · [Gmail actions](https://developers.google.com/workspace/add-ons/gmail/gmail-actions)
- **Lecture du brouillon en cours :** avec `draftAccess: METADATA`, le module ne reçoit **que les destinataires** (`toRecipients`, `ccRecipients`, `bccRecipients`). **Ni le texte, ni l'objet, ni l'identifiant du brouillon.** Scope : `gmail.addons.current.message.metadata`.
- **Écriture dans le brouillon :** il peut insérer du texte, changer l'objet et les destinataires (`UpdateDraftActionResponse`).
- **Ne peut pas** fermer la fenêtre de rédaction ni déclencher l'envoi.
- ➜ Pour récupérer le texte, il faut lire le brouillon enregistré via le service Gmail (scope plus large, voir C).
- Se publie sur la **Google Workspace Marketplace**. S'écrit en **Apps Script** (gratuit, hébergé par Google, sans serveur).

### 2. Extension Chrome — non officielle mais très répandue
- Injecte un vrai bouton à côté de « Envoyer » et lit **tout** le contenu de la fenêtre (texte, destinataires, objet). C'est ce que font Streak, Mixmax, Boomerang, Mailtrack.
- La bibliothèque **InboxSDK** (de Streak) fournit une API stable pour ça (`registerComposeViewHandler`, `addButton`, `getHTMLContent`).
- Inconvénients : Chrome/Edge sur ordinateur uniquement (pas l'appli mobile), et ça peut casser quand Google change l'interface.

### 3. API Gmail (côté serveur)
- Sert à envoyer le mail final depuis la boîte de l'utilisateur, après validation.

### 4. Mail interactif pour le relecteur
- **AMP for Email** permet des boutons qui agissent directement dans Gmail, sans quitter le mail. Toujours documenté ([doc](https://developers.google.com/workspace/gmail/ampemail)), mais il faut faire enregistrer l'expéditeur chez Google, et seuls Gmail et quelques autres l'affichent.
- ➜ Plus simple et universel : **des liens** vers une petite page web (fonctionne dans toutes les messageries). On garde AMP pour plus tard, comme bonus.

## C. Contraintes de sécurité Google (OAuth) — le point qui décide de l'architecture

Source : [liste des scopes Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes) · [vérification des scopes restreints](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification) · [FAQ](https://support.google.com/cloud/answer/13463817)

| Scope | Niveau | Conséquence si on publie l'outil |
|---|---|---|
| `gmail.send` (envoyer seulement) | **Sensible** | Vérification par Google (dossier, vidéo de démo), **sans audit de sécurité** |
| `gmail.compose` (lire/écrire les brouillons) | **Restreint** | Vérification + **audit de sécurité CASA** chaque année (payant, plusieurs semaines) |
| `mail.google.com` / `gmail.readonly` / `gmail.modify` | **Restreint** | Idem |

- **Pour mon usage perso**, aucune vérification n'est nécessaire : un script Apps Script à mon nom peut tout faire (Google affiche juste un avertissement « appli non vérifiée » la première fois).
- **Pour publier l'outil**, il faut viser **`gmail.send` uniquement**. Donc récupérer le contenu du mail autrement que par l'API → c'est l'avantage de l'extension Chrome, qui lit le texte directement dans la page.

## D. Et le MCP ?

Le MCP (Model Context Protocol) sert à **connecter une IA (Claude) à des outils**. Ça ne met pas de bouton dans Gmail, donc ce n'est **pas la bonne brique pour ce produit**.
Bonus possible plus tard : un outil MCP « demander une validation » pour que Claude puisse aussi lancer ce circuit quand il rédige un mail pour moi.

## E. « Proposer l'idée à Google »

- Google a une politique stricte sur les **idées non sollicitées** : envoyer l'idée par mail ne mène presque jamais à rien (questions juridiques de propriété).
- Ce qui marche vraiment :
  1. **Publier soi-même** l'outil sur la Google Workspace Marketplace et avoir des utilisateurs (c'est la meilleure preuve, et une très bonne ligne de CV).
  2. Remonter le besoin via le bouton *Envoyer des commentaires* de Gmail, ou l'Issue Tracker Google Workspace.
  3. Si l'outil marche : candidatures, concours étudiants, ou bien Google rachète / copie la fonction (ça arrive souvent avec les extensions Gmail populaires).
