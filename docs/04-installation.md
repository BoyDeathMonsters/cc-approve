# 04 — Installer et tester le prototype (phase 1)

Le prototype s'installe **sur le compte qui envoie** les mails. Le relecteur n'a rien à installer.
Pour tester seul : installe-le sur ton compte **@gmail.com perso**, et mets ton **adresse de l'école en Cc** (ou l'inverse).

## Étape 1 — Créer le projet Apps Script

### Option A : avec clasp (recommandé : Claude pourra pousser les mises à jour)
1. Ouvre https://script.google.com/home/usersettings et **active « API Google Apps Script »**.
2. Dans un terminal, depuis le dossier `cc-approve` :
   ```powershell
   npx @google/clasp login
   ```
   (ça ouvre le navigateur : connecte-toi avec le compte qui enverra les mails)
3. Puis :
   ```powershell
   npx @google/clasp create --type standalone --title "CC Approve" --rootDir src
   ```
   ```powershell
   npx @google/clasp push --force
   ```
   ```powershell
   npx @google/clasp open-script
   ```

### Option B : copier-coller
1. Va sur https://script.google.com → **Nouveau projet** → nomme-le « CC Approve ».
2. ⚙️ Paramètres du projet → coche **« Afficher le fichier manifeste appsscript.json »**.
3. Pour chaque fichier de `src/`, crée un fichier du même nom dans l'éditeur (`.js` → fichier de script, sans l'extension ; `Review.html` → fichier HTML « Review ») et colle le contenu. Remplace le contenu de `appsscript.json`.

## Étape 2 — Autoriser
Dans l'éditeur, choisis la fonction **`verifierInstallation`** → **Exécuter** → accepte les autorisations.
Google affiche « Cette application n'est pas validée » : c'est normal, c'est ton propre script → *Paramètres avancés* → *Accéder à CC Approve*.

## Étape 3 — Déployer la page de validation
1. **Déployer → Nouveau déploiement** → type **Application Web**.
2. Exécuter en tant que : **Moi** · Qui a accès : **Tout le monde**.
3. Copie l'**URL de l'application Web** (elle se termine par `/exec`).
4. ⚙️ Paramètres du projet → **Propriétés du script** → ajouter `WEBAPP_URL` = l'URL copiée.

> Après chaque changement du code de la page (`WebApp.js`, `Review.html`, `Mails.js`…) : **Déployer → Gérer les déploiements → ✏️ → Version : nouvelle version**. Le module Gmail, lui, utilise toujours le dernier code automatiquement.

## Étape 4 — Installer le module dans Gmail
**Déployer → Tester les déploiements → Application : Gmail → Installer**. Recharge Gmail.

> **Où est le bouton ?** Dans la fenêtre de rédaction, menu **⋮** (en bas à droite, à côté de la corbeille) → **« Faire valider par la copie »**. La liste de tes demandes se trouve dans la barre latérale droite de Gmail (icône ✓).

## Étape 5 — Scénarios de test

| # | Scénario | Résultat attendu |
|---|---|---|
| T1 | Nouveau mail, À = une autre adresse à toi, Cc = adresse école. Icône CC Approve en bas de la fenêtre → choisir le relecteur, petit mot → Continuer | La carte « Vérifie le brouillon » affiche le bon objet et le début du texte |
| T2 | Envoyer la demande, fermer le brouillon | L'adresse école reçoit « Validation demandée : … » avec l'aperçu et 2 boutons |
| T3 | Cliquer « Valider et envoyer » → confirmer | Le destinataire reçoit le mail (avec l'école en Cc), tu reçois « ✅ Validé et envoyé » |
| T4 | Recliquer le lien de validation | Page « Déjà traité » |
| T5 | Nouvelle demande, puis « Proposer des modifications » : changer un mot + commentaire | Tu reçois « ✏️ Modifications proposées » avec le mot barré/ajouté ; le mail n'est pas parti |
| T6 | Nouvelle demande, puis modifier le brouillon, puis valider | Rien ne part, page « modifié entre-temps », tu reçois « ⚠️ Non envoyé » |
| T7 | Nouvelle demande, puis Annuler depuis l'icône CC Approve dans la barre latérale | Statut « Annulée », le relecteur reçoit « Demande annulée » |
| T8 | Mail avec pièce jointe, réponse dans un fil existant | Le mail validé garde la pièce jointe et reste dans le fil |
| T9 | Ouvrir le lien sur téléphone | Page lisible, boutons utilisables |
| T10 | Refaire T1–T3 en installant sur le compte **école** | Si ça bloque : noter le message exact (l'admin a peut-être restreint Apps Script) |

Note chaque résultat dans [journal.md](journal.md).

## Problèmes connus
- **Le brouillon n'est pas trouvé** : Gmail enregistre le brouillon quelques secondes après la frappe. Attendre, puis recliquer sur *Continuer*.
- **Si tu cliques quand même sur « Envoyer » dans Gmail**, le mail part sans validation (Gmail ne permet pas à un module de bloquer ce bouton). Le relecteur verra « déjà envoyé » s'il clique ensuite.
- Quotas d'un compte gratuit : environ 100 mails envoyés par jour via le script.
