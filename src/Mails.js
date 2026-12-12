/**
 * Mails envoyés par CC Approve : demande au relecteur et notifications à l'expéditeur.
 * Style : Google Material 3 (mêmes couleurs que la page de validation).
 */

var MAIL_STYLE = {
  font: "'Google Sans',Roboto,Arial,sans-serif",
  text: '#1f1f1f',
  muted: '#444746',
  primary: '#0b57d0',
  outline: '#747775',
  outlineVariant: '#c4c7c5',
  surface: '#f0f4f9'
};

function sendReviewRequestMail_(req, draft, webAppUrl) {
  var S = MAIL_STYLE;
  var base = webAppUrl + (webAppUrl.indexOf('?') >= 0 ? '&' : '?') + 't=' + req.token;
  var attach = draft.attachments.length
    ? '<div style="margin-top:12px;font-size:13px;color:' + S.muted + '">Pièces jointes : ' +
      draft.attachments.map(function (a) { return escapeHtml_(a.name); }).join(', ') + '</div>'
    : '';
  var note = req.note
    ? '<div style="background:' + S.surface + ';border-radius:12px;padding:12px 16px;margin:16px 0 0">' +
      '<div style="font-size:12px;color:' + S.muted + ';margin-bottom:4px">Message de ' + escapeHtml_(req.sender) + '</div>' +
      '<div style="white-space:pre-wrap">' + escapeHtml_(req.note) + '</div></div>'
    : '';

  var html =
    wrapper_(
      '<div style="font-size:22px;line-height:28px;margin:0 0 8px">Validation demandée</div>' +
      '<div style="color:' + S.muted + '">' + escapeHtml_(req.sender) + ' aimerait ton accord avant d\'envoyer ce mail, ' +
      'où tu es en copie.</div>' +
      note +
      '<div style="margin:24px 0 8px">' +
        button_(base + '&a=approve' + contentFragment_(draft), 'Valider et envoyer', true) +
        button_(base + '&a=edit' + contentFragment_(draft), 'Proposer des modifications', false) +
      '</div>' +
      '<div style="border:1px solid ' + S.outlineVariant + ';border-radius:12px;margin-top:24px;padding:16px 20px">' +
        '<div style="font-size:16px;line-height:24px;margin-bottom:8px">' + escapeHtml_(draft.subject || '(sans objet)') + '</div>' +
        '<div style="font-size:12px;line-height:18px;color:' + S.muted + '">À : ' + escapeHtml_(draft.to || '—') + '<br>' +
        'Cc : ' + escapeHtml_(draft.cc || '—') + '</div>' +
        '<div style="border-top:1px solid ' + S.outlineVariant + ';margin:12px 0;"></div>' +
        '<div>' + stripScripts_(draft.html) + '</div>' +
        attach +
      '</div>' +
      '<div style="color:' + S.muted + ';font-size:12px;margin-top:16px">Si tu valides, ce mail part tel quel ' +
      'depuis la boîte de ' + escapeHtml_(req.sender) + '. Le lien expire dans ' + CONFIG.REQUEST_TTL_DAYS + ' jours.</div>'
    );

  sendHtmlMail_({
    to: req.reviewer,
    replyTo: req.sender,
    subject: 'Validation demandée : ' + req.subject,
    html: html
  });
}

/**
 * Partie du lien après « # » : objet + texte du mail, pour que la page du relecteur
 * les affiche sans que le serveur du développeur ne les reçoive jamais.
 */
var FRAGMENT_MAX_TEXT = 4000;

function contentFragment_(draft) {
  var payload = { s: draft.subject || '' };
  var text = draft.text || '';
  if (text.length <= FRAGMENT_MAX_TEXT) payload.x = text;
  var b64 = Utilities.base64EncodeWebSafe(JSON.stringify(payload), Utilities.Charset.UTF_8).replace(/=+$/, '');
  return '#' + b64;
}

/**
 * Prévient l'expéditeur dès que le relecteur a répondu.
 * ⚠️ Envoyé par la page web, donc DEPUIS LE COMPTE DU DÉVELOPPEUR : il ne contient
 * volontairement aucun contenu du mail (ni objet, ni texte), seulement le relecteur et la date.
 */
function sendDecisionNotice_(dec) {
  var when = Utilities.formatDate(new Date(dec.createdAt), Session.getScriptTimeZone(), "dd/MM 'à' HH:mm");
  var approved = dec.status === 'approved';
  var body = approved
    ? '<p>' + escapeHtml_(dec.reviewer) + ' a <b>validé</b> ta demande du ' + when + '.</p>' +
      '<p>Ton mail partira automatiquement dans l\'heure.</p>'
    : '<p>' + escapeHtml_(dec.reviewer) + ' a <b>proposé des modifications</b> pour ta demande du ' + when + '. ' +
      'Le mail n\'est pas parti.</p>' +
      '<p>Tu recevras le détail des changements dans l\'heure.</p>';
  body += '<p style="color:' + MAIL_STYLE.muted + '">Pour ' + (approved ? 'l\'envoyer' : 'voir le détail') +
    ' tout de suite : dans Gmail, clique sur l\'icône CC Approve dans la barre latérale droite.</p>';
  sendHtmlMail_({
    to: dec.sender,
    subject: approved ? 'Validé par ' + dec.reviewer : 'Modifications proposées par ' + dec.reviewer,
    html: wrapper_(title_(approved ? 'Ta demande est validée' : 'Modifications proposées') + body)
  });
}

function sendChangesMail_(req, originalText, newText, comment) {
  var S = MAIL_STYLE;
  var box = 'border:1px solid ' + S.outlineVariant + ';border-radius:12px;padding:12px 16px;white-space:pre-wrap;line-height:1.5';
  var h = function (t) { return '<div style="font-size:14px;font-weight:500;margin:24px 0 8px">' + t + '</div>'; };
  var parts = title_('Modifications proposées') +
    '<p>' + escapeHtml_(req.reviewer) + ' propose des modifications pour « ' + escapeHtml_(req.subject) +
    ' ». Le mail <b>n\'est pas parti</b> : ton brouillon t\'attend.</p>';
  if (comment) {
    parts += h('Commentaire') +
      '<div style="background:' + S.surface + ';border-radius:12px;padding:12px 16px;white-space:pre-wrap">' +
      escapeHtml_(comment) + '</div>';
  }
  if (newText && normalizeSpaces_(newText) !== normalizeSpaces_(originalText)) {
    parts += h('Changements') +
      '<div style="font-size:12px;color:' + S.muted + ';margin:0 0 8px">' +
      '<del style="background:#fce8e6;color:#a50e0e">supprimé</del> &nbsp; ' +
      '<ins style="background:#e6f4ea;color:#0d652d;text-decoration:none">ajouté</ins></div>' +
      '<div style="' + box + '">' + diffHtml_(originalText, newText) + '</div>' +
      h('Version complète proposée') +
      '<div style="' + box + '">' + escapeHtml_(newText) + '</div>';
  }
  parts += '<p style="margin-top:24px">Ouvre ton brouillon, fais les ajustements, puis envoie-le ou refais une demande de validation.</p>';
  sendHtmlMail_({
    to: req.sender,
    replyTo: req.reviewer,
    subject: 'Modifications proposées : ' + req.subject,
    html: wrapper_(parts)
  });
}

function sendStaleMail_(req) {
  sendHtmlMail_({
    to: req.sender,
    subject: 'Non envoyé : ' + req.subject,
    html: wrapper_(title_('Mail non envoyé') +
      '<p>' + escapeHtml_(req.reviewer) + ' a voulu valider « ' + escapeHtml_(req.subject) +
      ' », mais ton brouillon a été modifié depuis la demande. Par sécurité, <b>rien n\'est parti</b>.</p>' +
      '<p>Refais une demande de validation pour la nouvelle version, ou envoie-le toi-même.</p>')
  });
}

function sendCancelMail_(req) {
  sendHtmlMail_({
    to: req.reviewer,
    replyTo: req.sender,
    subject: 'Demande annulée : ' + req.subject,
    html: wrapper_(title_('Demande annulée') +
      '<p>' + escapeHtml_(req.sender) + ' a annulé sa demande de validation pour « ' +
      escapeHtml_(req.subject) + ' ». Tu n\'as rien à faire.</p>')
  });
}

// ---------- Mise en page ----------

function wrapper_(inner) {
  var S = MAIL_STYLE;
  return '<div style="font-family:' + S.font + ';color:' + S.text + ';max-width:600px;font-size:14px;line-height:20px">' +
    inner +
    '<div style="color:' + S.muted + ';font-size:12px;margin-top:32px;padding-top:12px;border-top:1px solid ' +
    S.outlineVariant + '">Envoyé avec ' + CONFIG.APP_NAME + '</div></div>';
}

function title_(text) {
  return '<div style="font-size:22px;line-height:28px;margin:0 0 12px">' + escapeHtml_(text) + '</div>';
}

/** Bouton « pilule » Material 3 : plein (principal) ou contour (secondaire). */
function button_(href, label, filled) {
  var S = MAIL_STYLE;
  var style = filled
    ? 'background:' + S.primary + ';color:#ffffff;border:1px solid ' + S.primary + ';'
    : 'background:#ffffff;color:' + S.primary + ';border:1px solid ' + S.outline + ';';
  return '<a href="' + escapeHtml_(href) + '" style="display:inline-block;' + style +
    'text-decoration:none;padding:10px 24px;border-radius:20px;font-family:' + S.font +
    ';font-size:14px;font-weight:500;line-height:20px;margin:0 8px 8px 0">' + escapeHtml_(label) + '</a>';
}

// ---------- Texte ----------

function escapeHtml_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function stripScripts_(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

function htmlToText_(html) {
  return String(html || '')
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeSpaces_(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

/** Différence mot à mot (plus longue sous-séquence commune), rendue en HTML. */
function diffHtml_(a, b) {
  var A = String(a || '').split(/(\s+)/);
  var B = String(b || '').split(/(\s+)/);
  if (A.length * B.length > 4e6) {
    return '<i>Texte trop long pour afficher les différences : voir la version complète ci-dessous.</i>';
  }
  var n = A.length, m = B.length, i, j;
  var L = [];
  for (i = 0; i <= n; i++) L.push(new Uint16Array(m + 1));
  for (i = n - 1; i >= 0; i--) {
    for (j = m - 1; j >= 0; j--) {
      L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }
  var out = [];
  i = 0; j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push(escapeHtml_(A[i])); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) { out.push(del_(A[i++])); }
    else { out.push(ins_(B[j++])); }
  }
  while (i < n) out.push(del_(A[i++]));
  while (j < m) out.push(ins_(B[j++]));
  return out.join('');
}

function del_(t) {
  return /^\s+$/.test(t) ? '' : '<del style="background:#fce8e6;color:#a50e0e">' + escapeHtml_(t) + '</del>';
}

function ins_(t) {
  return /^\s+$/.test(t) ? escapeHtml_(t)
    : '<ins style="background:#e6f4ea;color:#0d652d;text-decoration:none">' + escapeHtml_(t) + '</ins>';
}
