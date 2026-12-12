/**
 * Page de validation (application web, s'exécute en tant que l'expéditeur).
 *
 * Important : ouvrir le lien n'envoie RIEN. Il faut cliquer sur un bouton de la
 * page. Certains antivirus de messagerie ouvrent automatiquement les liens des
 * mails : un lien qui validerait directement serait dangereux.
 */

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.demo) return demoPage_(params.demo);

  var token = params.t;
  var mode = params.a === 'edit' ? 'edit' : 'approve';
  var req = getRequest_(token);

  if (!req) return messagePage_('Lien invalide', "Ce lien de validation n'existe pas ou a été supprimé.", 'warning');
  if (req.status !== 'pending') {
    return messagePage_('Déjà traité', statusMessage_(req), req.status === 'sent' ? 'success' : 'info');
  }

  var check = checkDraft_(req);
  if (!check.ok) return messagePage_('Validation impossible', check.message, 'warning');

  return reviewPage_({
    token: req.token,
    mode: mode,
    sender: req.sender,
    note: req.note,
    subject: check.draft.subject || '(sans objet)',
    to: check.draft.to,
    cc: check.draft.cc,
    attachments: check.draft.attachments.map(function (a) { return a.name; }),
    html: stripScripts_(check.draft.html),
    text: check.draft.text,
    expiresAt: req.expiresAt
  });
}

function reviewPage_(data) {
  data.avatarColor = avatarColor_(data.sender);
  data.expires = formatDateFr_(data.expiresAt);
  var t = HtmlService.createTemplateFromFile('Review');
  t.data = data;
  return t.evaluate()
    .setTitle('Valider le mail de ' + data.sender)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Pages de démonstration, sans aucune donnée réelle ni action :
 * ?demo=1 (relecture), ?demo=edit, ?demo=done, ?demo=invalid.
 * Sert à tester l'affichage et à faire les captures pour la boutique.
 */
function demoPage_(kind) {
  if (kind === 'done') return messagePage_('Déjà traité', 'Ce mail a déjà été validé et envoyé. Merci !', 'success');
  if (kind === 'invalid') return messagePage_('Lien invalide', "Ce lien de validation n'existe pas ou a été supprimé.", 'warning');
  return reviewPage_({
    token: '',
    demo: true,
    mode: kind === 'edit' ? 'edit' : 'approve',
    sender: 'alex.martin@example.com',
    note: 'Je cite ton chiffre au 2e paragraphe, ça te va ?',
    subject: 'Point budget projet Robot Soccer',
    to: 'Claire Dubois <claire.dubois@example.com>',
    cc: 'Camille Bernard <camille.bernard@example.com>',
    attachments: ['Budget_v3.xlsx'],
    html: '<div>Bonjour Claire,</div><div><br></div><div>Comme convenu avec Camille, le budget matériel ' +
      'du projet est de <b>40 k€</b> pour mars, dont 12 k€ pour les capteurs.</div><div><br></div>' +
      '<div>Je te joins le détail.</div><div><br></div><div>Bonne journée,</div><div>Alex</div>',
    text: 'Bonjour Claire,\n\nComme convenu avec Camille, le budget matériel du projet est de 40 k€ pour mars, ' +
      'dont 12 k€ pour les capteurs.\n\nJe te joins le détail.\n\nBonne journée,\nAlex',
    expiresAt: Date.now() + CONFIG.REQUEST_TTL_DAYS * 24 * 3600 * 1000
  });
}

/** Insère le contenu d'un fichier HTML du projet (utilisé dans les modèles). */
function include_(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** Couleur d'avatar stable selon l'adresse, dans la palette Google. */
function avatarColor_(email) {
  var colors = ['#1a73e8', '#d93025', '#188038', '#e37400', '#a142f4', '#007b83', '#c5221f', '#3367d6'];
  var h = 0;
  String(email || '').split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
  return colors[h % colors.length];
}

function formatDateFr_(ms) {
  var months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
    'septembre', 'octobre', 'novembre', 'décembre'];
  var d = new Date(ms);
  var tz = Session.getScriptTimeZone();
  return Number(Utilities.formatDate(d, tz, 'd')) + ' ' + months[Number(Utilities.formatDate(d, tz, 'M')) - 1];
}

/** Appelé depuis la page : valide et envoie le brouillon. */
function approveRequest(token) {
  return withLock_(function () {
    var req = getRequest_(token);
    if (!req) return { ok: false, message: 'Lien invalide.' };
    if (req.status !== 'pending') return { ok: false, message: statusMessage_(req) };
    var check = checkDraft_(req);
    if (!check.ok) return { ok: false, message: check.message };

    sendDraft_(req.draftId);
    closeRequest_(req, 'sent');
    sendApprovedMail_(req);
    return { ok: true, message: 'Merci ! Le mail est parti, et ' + req.sender + ' a été prévenu.' };
  });
}

/** Appelé depuis la page : renvoie à l'expéditeur la version corrigée et/ou un commentaire. */
function proposeChanges(token, newText, comment) {
  return withLock_(function () {
    var req = getRequest_(token);
    if (!req) return { ok: false, message: 'Lien invalide.' };
    if (req.status !== 'pending') return { ok: false, message: statusMessage_(req) };
    newText = String(newText || '').slice(0, 50000);
    comment = String(comment || '').slice(0, 5000).trim();

    var draft = tryLoadDraft_(req.draftId);
    var original = draft ? draft.text : '';
    var changed = normalizeSpaces_(newText) !== normalizeSpaces_(original);
    if (!changed && !comment) {
      return { ok: false, message: 'Modifie le texte ou écris un commentaire avant d\'envoyer.' };
    }
    closeRequest_(req, 'changes');
    sendChangesMail_(req, original, changed ? newText : '', comment);
    return { ok: true, message: 'C\'est envoyé à ' + req.sender + '. Le mail ne partira pas sans sa nouvelle relecture.' };
  });
}

/** Vérifie que le brouillon existe toujours et n'a pas changé depuis la demande. */
function checkDraft_(req) {
  var draft = tryLoadDraft_(req.draftId);
  if (!draft) {
    closeRequest_(req, 'cancelled');
    return { ok: false, message: req.sender + ' a déjà envoyé ou supprimé ce mail. Tu n\'as plus rien à faire.' };
  }
  if (draftFingerprint_(draft) !== req.fingerprint) {
    closeRequest_(req, 'stale');
    sendStaleMail_(req);
    return {
      ok: false,
      message: req.sender + ' a modifié son mail depuis la demande. Par sécurité rien n\'est parti, ' +
        'et il ou elle va te renvoyer la nouvelle version.'
    };
  }
  return { ok: true, draft: draft };
}

function statusMessage_(req) {
  switch (req.status) {
    case 'sent': return 'Ce mail a déjà été validé et envoyé. Merci !';
    case 'changes': return 'Tu as déjà proposé des modifications. ' + req.sender + ' va te renvoyer une nouvelle version.';
    case 'stale': return req.sender + ' a modifié son mail depuis la demande : une nouvelle demande va arriver.';
    case 'cancelled': return 'Cette demande a été annulée ou remplacée.';
    case 'expired': return 'Ce lien a expiré.';
    default: return 'Cette demande n\'est plus active.';
  }
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } catch (err) {
    console.error(err);
    return { ok: false, message: 'Erreur technique : ' + (err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

function messagePage_(title, message, kind) {
  var t = HtmlService.createTemplateFromFile('Message');
  t.data = { title: title, message: message, kind: kind || 'info' };
  return t.evaluate()
    .setTitle(title + ' · ' + CONFIG.APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
