/**
 * Accès à Gmail via le service avancé (API Gmail) avec le seul scope
 * gmail.compose : lire/envoyer les brouillons et envoyer des mails.
 */

var _myEmail = null;

function getMyEmail_() {
  if (!_myEmail) _myEmail = Gmail.Users.getProfile('me').emailAddress;
  return _myEmail;
}

/** Extrait les adresses (en minuscules) d'une liste du type "Nom <a@b.fr>, c@d.fr". */
function parseAddresses_(value) {
  if (!value) return [];
  var list = Array.isArray(value) ? value.join(',') : String(value);
  var found = list.match(/[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
  var seen = {};
  return found
    .map(function (a) { return a.toLowerCase(); })
    .filter(function (a) { return seen[a] ? false : (seen[a] = true); });
}

function sameSet_(a, b) {
  if (a.length !== b.length) return false;
  var s = {};
  a.forEach(function (x) { s[x] = true; });
  return b.every(function (x) { return s[x]; });
}

function headerValue_(headers, name) {
  var lower = name.toLowerCase();
  for (var i = 0; i < (headers || []).length; i++) {
    if (headers[i].name.toLowerCase() === lower) return headers[i].value;
  }
  return '';
}

/**
 * Retrouve le brouillon en cours de rédaction : le plus récent dont les
 * destinataires À et Cc correspondent à ceux de la fenêtre de rédaction.
 * @return {?string} id du brouillon, ou null.
 */
function findDraftByRecipients_(to, cc) {
  var wantTo = parseAddresses_(to);
  var wantCc = parseAddresses_(cc);
  var res = Gmail.Users.Drafts.list('me', { maxResults: CONFIG.DRAFT_SCAN_LIMIT });
  var drafts = (res && res.drafts) || [];
  var best = null;
  drafts.forEach(function (d) {
    var full = Gmail.Users.Drafts.get('me', d.id, {
      format: 'metadata',
      metadataHeaders: ['To', 'Cc']
    });
    var h = full.message.payload.headers;
    if (sameSet_(parseAddresses_(headerValue_(h, 'To')), wantTo) &&
        sameSet_(parseAddresses_(headerValue_(h, 'Cc')), wantCc)) {
      var date = Number(full.message.internalDate || 0);
      if (!best || date > best.date) best = { id: d.id, date: date };
    }
  });
  return best ? best.id : null;
}

/** Décode un champ "data" de l'API Gmail (chaîne base64url ou tableau d'octets). */
function decodeData_(data) {
  if (!data) return '';
  var bytes = Array.isArray(data) ? data : Utilities.base64DecodeWebSafe(data);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

/**
 * Charge un brouillon complet et le résume.
 * @return {{id, messageId, threadId, from, to, cc, bcc, subject, text, html, attachments}}
 */
function loadDraft_(draftId) {
  var d = Gmail.Users.Drafts.get('me', draftId, { format: 'full' });
  var msg = d.message;
  var h = msg.payload.headers;
  var out = {
    id: d.id,
    messageId: msg.id,
    threadId: msg.threadId,
    from: headerValue_(h, 'From'),
    to: headerValue_(h, 'To'),
    cc: headerValue_(h, 'Cc'),
    bcc: headerValue_(h, 'Bcc'),
    subject: headerValue_(h, 'Subject'),
    text: '',
    html: '',
    attachments: []
  };
  (function walk(part) {
    if (!part) return;
    if (part.filename) {
      out.attachments.push({ name: part.filename, size: (part.body && part.body.size) || 0 });
    } else if (part.mimeType === 'text/plain' && !out.text) {
      out.text = decodeData_(part.body && part.body.data);
    } else if (part.mimeType === 'text/html' && !out.html) {
      out.html = decodeData_(part.body && part.body.data);
    }
    (part.parts || []).forEach(walk);
  })(msg.payload);
  if (!out.text && out.html) out.text = htmlToText_(out.html);
  if (!out.html && out.text) out.html = escapeHtml_(out.text).replace(/\n/g, '<br>');
  return out;
}

/** Empreinte du contenu : sert à détecter une modification après la demande. */
function draftFingerprint_(draft) {
  var basis = JSON.stringify({
    to: parseAddresses_(draft.to).sort(),
    cc: parseAddresses_(draft.cc).sort(),
    bcc: parseAddresses_(draft.bcc).sort(),
    subject: (draft.subject || '').trim(),
    text: (draft.text || '').replace(/\s+/g, ' ').trim(),
    attachments: draft.attachments.map(function (a) { return a.name + ':' + a.size; }).sort()
  });
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, basis, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(digest);
}

/** @return {?object} le brouillon, ou null s'il n'existe plus (envoyé ou supprimé). */
function tryLoadDraft_(draftId) {
  try {
    return loadDraft_(draftId);
  } catch (err) {
    if (/not found|404|Requested entity/i.test(String(err))) return null;
    throw err;
  }
}

function sendDraft_(draftId) {
  return Gmail.Users.Drafts.send({ id: draftId }, 'me');
}

/** Encode un en-tête en UTF-8 (RFC 2047) pour les accents et émojis. */
function encodeHeader_(value) {
  return '=?UTF-8?B?' + Utilities.base64Encode(value, Utilities.Charset.UTF_8) + '?=';
}

/** Envoie un mail HTML depuis la boîte de l'utilisateur. */
function sendHtmlMail_(opts) {
  var lines = [
    'To: ' + opts.to,
    'Subject: ' + encodeHeader_(opts.subject),
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64'
  ];
  if (opts.replyTo) lines.splice(1, 0, 'Reply-To: ' + opts.replyTo);
  var body = Utilities.base64Encode(opts.html, Utilities.Charset.UTF_8).replace(/.{76}/g, '$&\r\n');
  var mime = lines.join('\r\n') + '\r\n\r\n' + body;
  return Gmail.Users.Messages.send({ raw: Utilities.base64EncodeWebSafe(mime, Utilities.Charset.UTF_8) }, 'me');
}
