# 01 — Vision et parcours utilisateur

## Pour qui

- **L'expéditeur** (moi) : écrit un mail qui engage ou concerne une personne en copie (responsable, collègue, prof, binôme de projet).
- **Le relecteur** : la personne en copie. Elle doit pouvoir valider **sans rien installer**, depuis n'importe quelle messagerie (Gmail, Outlook, téléphone).

> Règle d'or : seul l'expéditeur installe quelque chose. Le relecteur reçoit un simple mail avec des boutons.

## Parcours détaillé

### 1. Demande de validation (expéditeur)
1. J'écris mon mail normalement dans Gmail (À, Cc, objet, texte, pièces jointes).
2. Je clique sur **« Faire valider »** (à côté de « Envoyer »).
3. Un petit panneau s'ouvre :
   - choix du relecteur parmi les personnes en Cc (cochée par défaut s'il n'y en a qu'une),
   - champ « Petit mot » (ex. « Je cite ton chiffre du 3e paragraphe, c'est ok ? »),
   - option : *envoyer automatiquement si validé* (par défaut OUI) / *me prévenir seulement*.
4. Le mail est **mis en attente** (il n'est pas envoyé au destinataire) et un mail de demande part au relecteur.

### 2. Relecture (relecteur)
Il reçoit un mail :
- en-tête : « Florent te demande de valider ce mail avant envoi » + le petit mot,
- aperçu fidèle du mail (À, Cc, objet, texte, noms des pièces jointes),
- deux boutons : **Valider et envoyer** / **Proposer des modifications**.

« Proposer des modifications » ouvre une page web avec le texte modifiable + un champ commentaire.

### 3. Résultat (expéditeur)
- **Validé** → le mail original part depuis ma boîte, exactement comme écrit, le relecteur toujours en Cc. Je reçois une notif « ✅ Marie a validé, mail envoyé ».
- **Modifications** → je reçois un mail avec la version corrigée (les différences surlignées) + le commentaire. Le brouillon est mis à jour avec sa version, je relis et j'envoie (ou je redemande une validation).
- **Pas de réponse** → relance optionnelle au bout de X heures, et je peux toujours envoyer moi-même ou annuler.

## Ce qu'on ne fait PAS (au moins au début)
- Plusieurs relecteurs en chaîne (A puis B).
- Validation par des personnes qui ne sont pas en copie (possible plus tard, mais ce n'est pas le besoin).
- Édition collaborative en temps réel (c'est ce que font Front/Missive, autre produit).
- Autres messageries que Gmail côté expéditeur.

## Critères de succès
- Demander une validation prend **moins de 10 secondes** de plus qu'un envoi normal.
- Le relecteur valide en **1 clic** sans compte ni installation.
- Le mail final est **identique** à celui que j'ai écrit (mise en forme, signature, pièces jointes, fil de discussion).
- Aucun mail ne part sans validation ou sans action explicite de ma part.
