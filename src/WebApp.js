/**
 * Page du relecteur (application web, s'exécute en tant que le DÉVELOPPEUR).
 *
 * Elle n'a PAS accès à la boîte de l'expéditeur. Elle enregistre seulement la
 * décision dans l'espace partagé et prévient l'expéditeur, dont le module
 * fait ensuite l'envoi (voir Process.js).
 *
 * Le contenu du mail n'est jamais envoyé à cette page : l'objet et le texte
 * voyagent dans la partie du lien après « # », que le navigateur ne transmet
 * pas au serveur. La page les lit côté navigateur (google.script.url.getLocation).
 *
 * Ouvrir le lien ne fait rien : il faut cliquer (certains antivirus de messagerie
 * ouvrent les liens tout seuls).
 */

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.demo) return demoPage_(params.demo);

  var dec = getDecision_(params.t);
  if (!dec) return messagePage_('Lien invalide', "Ce lien de validation n'existe pas ou a été supprimé.", 'warning');
  if (dec.status !== 'pending') {
    return messagePage_('Déjà traité', statusMessage_(dec), dec.status === 'approved' ? 'success' : 'info');
  }
  return reviewPage_({
    token: dec.token,
    mode: params.a === 'edit' ? 'edit' : 'approve',
    sender: dec.sender,
    expiresAt: dec.expiresAt
  });
}

function reviewPage_(data) {
  data.avatarColor = avatarColor_(data.sender);
  data.expires = formatDateFr_(data.expiresAt);
  data.demo = !!data.demo;
  data.demoSubject = data.demoSubject || '';
  data.demoText = data.demoText || '';
  var t = HtmlService.createTemplateFromFile('Review');
  t.data = data;
  return t.evaluate()
    .setTitle('Valider le mail de ' + data.sender)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Appelé depuis la page : le relecteur valide. */
function approveRequest(token) {
  return decide_(token, function (dec) {
    dec.status = 'approved';
    return 'C\'est validé. ' + dec.sender + ' est prévenu et le mail partira automatiquement ' +
      '(au plus tard dans l\'heure).';
  });
}

/** Appelé depuis la page : le relecteur propose un texte corrigé et/ou un commentaire. */
function proposeChanges(token, newText, comment) {
  newText = String(newText || '').slice(0, 6000);
  comment = String(comment || '').trim().slice(0, 1500);
  if (!newText.trim() && !comment) {
    return { ok: false, message: 'Modifie le texte ou écris un commentaire avant d\'envoyer.' };
  }
  return decide_(token, function (dec) {
    dec.status = 'changes';
    dec.newText = newText;
    dec.comment = comment;
    return 'C\'est envoyé à ' + dec.sender + '. Le mail ne partira pas sans sa nouvelle relecture.';
  });
}

function decide_(token, apply) {
  try {
    var result = withScriptLock_(function () {
      var dec = getDecision_(token);
      if (!dec) return { ok: false, message: 'Lien invalide.' };
      if (dec.status !== 'pending') return { ok: false, message: statusMessage_(dec) };
      var message = apply(dec);
      dec.decidedAt = Date.now();
      saveDecision_(dec);
      return { ok: true, message: message, dec: dec };
    });
    if (result.ok) {
      sendDecisionNotice_(result.dec);
      delete result.dec;
    }
    return result;
  } catch (err) {
    console.error(err);
    return { ok: false, message: 'Erreur technique : ' + (err && err.message ? err.message : err) };
  }
}

function statusMessage_(dec) {
  switch (dec.status) {
    case 'approved': return 'Ce mail a déjà été validé. Merci !';
    case 'changes': return 'Tu as déjà proposé des modifications. ' + dec.sender + ' va te renvoyer une nouvelle version.';
    case 'cancelled': return 'Cette demande a été annulée ou remplacée par une nouvelle.';
    case 'expired': return 'Ce lien a expiré.';
    default: return 'Cette demande n\'est plus active.';
  }
}

/**
 * Pages de démonstration, sans aucune donnée réelle ni action :
 * ?demo=1 (relecture), ?demo=edit, ?demo=done, ?demo=invalid.
 */
function demoPage_(kind) {
  if (kind === 'done') return messagePage_('Déjà traité', 'Ce mail a déjà été validé. Merci !', 'success');
  if (kind === 'invalid') return messagePage_('Lien invalide', "Ce lien de validation n'existe pas ou a été supprimé.", 'warning');
  return reviewPage_({
    token: '',
    demo: true,
    mode: kind === 'edit' ? 'edit' : 'approve',
    sender: 'alex.martin@example.com',
    expiresAt: Date.now() + CONFIG.REQUEST_TTL_DAYS * 24 * 3600 * 1000,
    demoSubject: 'Point budget projet Robot Soccer',
    demoText: 'Bonjour Claire,\n\nComme convenu avec Camille, le budget matériel du projet est de 40 k€ pour mars, ' +
      'dont 12 k€ pour les capteurs.\n\nJe te joins le détail.\n\nBonne journée,\nAlex'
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

function messagePage_(title, message, kind) {
  var t = HtmlService.createTemplateFromFile('Message');
  t.data = { title: title, message: message, kind: kind || 'info' };
  return t.evaluate()
    .setTitle(title + ' · ' + CONFIG.APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
