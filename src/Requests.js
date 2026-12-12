/**
 * Stockage des demandes — version multi-utilisateurs (option A, voir docs/05-marketplace.md).
 *
 * Deux espaces séparés :
 *  - PRIVÉ (propriétés de l'utilisateur) : la demande complète de l'expéditeur
 *    (id du brouillon, empreinte, relecteur, objet…). Seul l'expéditeur y a accès.
 *  - PARTAGÉ (propriétés du script) : uniquement la DÉCISION du relecteur
 *    (statut, et temporairement son commentaire / texte corrigé). Aucun contenu
 *    du mail d'origine n'y est stocké. C'est ce que lit et écrit la page web.
 *
 * Statuts de la demande (privé)  : pending | sent | changes | stale | cancelled | expired
 * Statuts de la décision (partagé) : pending | approved | changes | cancelled | expired
 */

var KEYS = { USER: 'ureq_', SHARED: 'dec_', LEGACY: 'req_' };

function newToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function isToken_(token) {
  return !!token && /^[a-f0-9]{64}$/.test(token);
}

// ---------- Espace privé (expéditeur) ----------

function saveUserRequest_(req) {
  PropertiesService.getUserProperties().setProperty(KEYS.USER + req.token, JSON.stringify(req));
}

function getUserRequest_(token) {
  if (!isToken_(token)) return null;
  var raw = PropertiesService.getUserProperties().getProperty(KEYS.USER + token);
  return raw ? JSON.parse(raw) : null;
}

function listUserRequests_() {
  var all = PropertiesService.getUserProperties().getProperties();
  return Object.keys(all)
    .filter(function (k) { return k.indexOf(KEYS.USER) === 0; })
    .map(function (k) { return JSON.parse(all[k]); })
    .sort(function (a, b) { return b.createdAt - a.createdAt; });
}

function closeUserRequest_(req, status) {
  req.status = status;
  req.closedAt = Date.now();
  saveUserRequest_(req);
  return req;
}

// ---------- Espace partagé (décisions) ----------

function saveDecision_(dec) {
  PropertiesService.getScriptProperties().setProperty(KEYS.SHARED + dec.token, JSON.stringify(dec));
}

function getDecision_(token) {
  if (!isToken_(token)) return null;
  var raw = PropertiesService.getScriptProperties().getProperty(KEYS.SHARED + token);
  if (!raw) return null;
  var dec = JSON.parse(raw);
  if (dec.status === 'pending' && Date.now() > dec.expiresAt) {
    dec.status = 'expired';
    saveDecision_(dec);
  }
  return dec;
}

/** Après traitement par l'expéditeur : on efface le texte du relecteur, on garde le statut. */
function markDecisionProcessed_(dec) {
  delete dec.newText;
  delete dec.comment;
  dec.processedAt = Date.now();
  saveDecision_(dec);
}

// ---------- Création / annulation ----------

function createRequest_(fields) {
  purgeOldRequests_();
  var now = Date.now();
  var req = {
    token: newToken_(),
    draftId: fields.draftId,
    fingerprint: fields.fingerprint,
    reviewer: fields.reviewer,
    note: fields.note || '',
    subject: fields.subject || '(sans objet)',
    to: fields.to || '',
    cc: fields.cc || '',
    sender: fields.sender,
    createdAt: now,
    expiresAt: now + CONFIG.REQUEST_TTL_DAYS * 24 * 3600 * 1000,
    status: 'pending'
  };
  // Une seule demande en attente par brouillon : la nouvelle remplace l'ancienne.
  listUserRequests_().forEach(function (old) {
    if (old.draftId === req.draftId && old.status === 'pending') cancelRequest_(old, false);
  });
  saveUserRequest_(req);
  withScriptLock_(function () {
    saveDecision_({
      token: req.token,
      sender: req.sender,
      reviewer: req.reviewer,
      createdAt: now,
      expiresAt: req.expiresAt,
      status: 'pending'
    });
  });
  return req;
}

function cancelRequest_(req, notifyReviewer) {
  closeUserRequest_(req, 'cancelled');
  withScriptLock_(function () {
    var dec = getDecision_(req.token);
    if (dec && dec.status === 'pending') {
      dec.status = 'cancelled';
      saveDecision_(dec);
    }
  });
  if (notifyReviewer) sendCancelMail_(req);
}

// ---------- Nettoyage ----------

function purgeOldRequests_() {
  var now = Date.now();
  var userLimit = now - CONFIG.PURGE_AFTER_DAYS * 24 * 3600 * 1000;
  var userProps = PropertiesService.getUserProperties();
  listUserRequests_().forEach(function (r) {
    if (r.createdAt < userLimit) userProps.deleteProperty(KEYS.USER + r.token);
  });

  // Espace partagé : limité à 500 Ko pour TOUS les utilisateurs, donc purge rapide.
  var sharedLimit = now - (CONFIG.REQUEST_TTL_DAYS + 1) * 24 * 3600 * 1000;
  withScriptLock_(function () {
    var props = PropertiesService.getScriptProperties();
    var all = props.getProperties();
    Object.keys(all).forEach(function (k) {
      if (k.indexOf(KEYS.LEGACY) === 0) { props.deleteProperty(k); return; }
      if (k.indexOf(KEYS.SHARED) !== 0) return;
      try {
        if (JSON.parse(all[k]).createdAt < sharedLimit) props.deleteProperty(k);
      } catch (err) {
        props.deleteProperty(k);
      }
    });
  });
}

function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

var STATUS_LABELS = {
  pending: 'En attente',
  sent: 'Validé et envoyé',
  changes: 'Modifications proposées',
  stale: 'Brouillon modifié entre-temps',
  cancelled: 'Annulée',
  expired: 'Expirée'
};
