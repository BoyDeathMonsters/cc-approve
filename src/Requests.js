/**
 * Stockage des demandes de validation (propriétés du script).
 * On ne stocke pas le contenu du mail : seulement l'id du brouillon,
 * son empreinte et les infos d'affichage.
 *
 * Statuts : pending | sent | changes | stale | cancelled | expired
 */

function newToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function saveRequest_(req) {
  PropertiesService.getScriptProperties().setProperty(CONFIG.REQ_PREFIX + req.token, JSON.stringify(req));
}

function getRequest_(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  var raw = PropertiesService.getScriptProperties().getProperty(CONFIG.REQ_PREFIX + token);
  if (!raw) return null;
  var req = JSON.parse(raw);
  if (req.status === 'pending' && Date.now() > req.expiresAt) {
    req.status = 'expired';
    saveRequest_(req);
  }
  return req;
}

function listRequests_() {
  var all = PropertiesService.getScriptProperties().getProperties();
  return Object.keys(all)
    .filter(function (k) { return k.indexOf(CONFIG.REQ_PREFIX) === 0; })
    .map(function (k) { return JSON.parse(all[k]); })
    .sort(function (a, b) { return b.createdAt - a.createdAt; });
}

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
  listRequests_().forEach(function (old) {
    if (old.draftId === req.draftId && old.status === 'pending') {
      old.status = 'cancelled';
      old.closedAt = now;
      saveRequest_(old);
    }
  });
  saveRequest_(req);
  return req;
}

function closeRequest_(req, status, extra) {
  req.status = status;
  req.closedAt = Date.now();
  Object.keys(extra || {}).forEach(function (k) { req[k] = extra[k]; });
  saveRequest_(req);
  return req;
}

function purgeOldRequests_() {
  var limit = Date.now() - CONFIG.PURGE_AFTER_DAYS * 24 * 3600 * 1000;
  var props = PropertiesService.getScriptProperties();
  listRequests_().forEach(function (r) {
    if (r.createdAt < limit) props.deleteProperty(CONFIG.REQ_PREFIX + r.token);
  });
}

var STATUS_LABELS = {
  pending: 'En attente',
  sent: 'Validé et envoyé',
  changes: 'Modifications proposées',
  stale: 'Brouillon modifié entre-temps',
  cancelled: 'Annulée',
  expired: 'Expirée'
};
