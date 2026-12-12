/**
 * Interface dans Gmail (cartes du module complémentaire).
 *
 * Parcours : onCompose (choix du relecteur + petit mot)
 *         -> onFindDraft (retrouve le brouillon, demande confirmation)
 *         -> onSendRequest (crée la demande et écrit au relecteur)
 */

// ---------- Fenêtre de rédaction ----------

function onCompose(e) {
  var g = (e && e.gmail) || {};
  var to = g.toRecipients || [];
  var cc = parseAddresses_(g.ccRecipients || []);
  var bcc = g.bccRecipients || [];

  var card = CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('Faire valider par la copie'));
  var section = CardService.newCardSection();

  if (!cc.length) {
    section.addWidget(CardService.newTextParagraph().setText(
      "Ajoute en <b>Cc</b> la personne qui doit valider ton mail, puis rouvre ce panneau."));
    return card.addSection(section).build();
  }

  var radio = CardService.newSelectionInput()
    .setType(CardService.SelectionInputType.RADIO_BUTTON)
    .setTitle('Qui doit valider ?')
    .setFieldName('reviewer');
  cc.forEach(function (addr, i) { radio.addItem(addr, addr, i === 0); });
  section.addWidget(radio);

  section.addWidget(CardService.newTextInput()
    .setFieldName('note')
    .setTitle('Petit mot (facultatif)')
    .setHint('Ex. : je cite ton chiffre au 2e paragraphe, ça te va ?')
    .setMultiline(true));

  section.addWidget(CardService.newTextButton()
    .setText('Continuer')
    .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
    .setOnClickAction(CardService.newAction()
      .setFunctionName('onFindDraft')
      .setParameters({
        to: JSON.stringify(to),
        cc: JSON.stringify(cc),
        bcc: JSON.stringify(bcc)
      })));

  return card.addSection(section).build();
}

function onFindDraft(e) {
  var p = e.parameters;
  var reviewer = formValue_(e, 'reviewer');
  var note = formValue_(e, 'note');
  if (!reviewer) return notify_('Choisis la personne qui doit valider.');

  var draftId = findDraftByRecipients_(JSON.parse(p.to), JSON.parse(p.cc));
  if (!draftId) {
    return notify_("Gmail n'a pas encore enregistré ton brouillon. Attends 2-3 secondes et réessaie.");
  }
  var draft = loadDraft_(draftId);

  var section = CardService.newCardSection()
    .addWidget(CardService.newDecoratedText().setTopLabel('Objet').setText(draft.subject || '(sans objet)').setWrapText(true))
    .addWidget(CardService.newDecoratedText().setTopLabel('À').setText(draft.to || '—').setWrapText(true))
    .addWidget(CardService.newDecoratedText().setTopLabel('Cc').setText(draft.cc || '—').setWrapText(true))
    .addWidget(CardService.newDecoratedText().setTopLabel('Début du texte').setText(excerpt_(draft.text, 160)).setWrapText(true));
  if (draft.attachments.length) {
    section.addWidget(CardService.newDecoratedText().setTopLabel('Pièces jointes')
      .setText(draft.attachments.map(function (a) { return a.name; }).join(', ')).setWrapText(true));
  }
  section.addWidget(CardService.newTextParagraph().setText(
    'Si ce n\'est pas le bon brouillon, attends que Gmail l\'enregistre et reviens en arrière.'));
  section.addWidget(CardService.newTextButton()
    .setText('Envoyer la demande à ' + reviewer)
    .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
    .setOnClickAction(CardService.newAction()
      .setFunctionName('onSendRequest')
      .setParameters({ draftId: draftId, reviewer: reviewer, note: note || '' })));

  var card = CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('Vérifie le brouillon'))
    .addSection(section)
    .build();
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().pushCard(card))
    .build();
}

function onSendRequest(e) {
  var p = e.parameters;
  var webAppUrl;
  try {
    webAppUrl = getWebAppUrl_();
  } catch (err) {
    return notify_(err.message);
  }

  var draft = tryLoadDraft_(p.draftId);
  if (!draft) return notify_("Ce brouillon n'existe plus (envoyé ou supprimé).");

  // Le déclencheur horaire est facultatif (autorisation parfois refusée ou bloquée par l'admin).
  var autoSend = ensureTrigger_();

  var req = createRequest_({
    draftId: draft.id,
    fingerprint: draftFingerprint_(draft),
    reviewer: p.reviewer,
    note: p.note,
    subject: draft.subject,
    to: draft.to,
    cc: draft.cc,
    sender: getMyEmail_()
  });
  sendReviewRequestMail_(req, draft, webAppUrl);

  var card = CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('Demande envoyée'))
    .addSection(CardService.newCardSection()
      .addWidget(CardService.newTextParagraph().setText(
        '<b>' + escapeHtml_(p.reviewer) + '</b> a reçu ton mail pour validation.'))
      .addWidget(CardService.newTextParagraph().setText(
        '<b>Ferme ce brouillon sans cliquer sur « Envoyer ».</b> Dès qu\'il sera validé, tu seras prévenu par mail. ' +
        (autoSend
          ? 'Il partira tout seul dans l\'heure, ou tout de suite si tu ouvres CC Approve dans la barre latérale.'
          : 'Pour l\'envoyer, ouvre alors CC Approve dans la barre latérale de Gmail (icône à droite).')))
      .addWidget(CardService.newTextParagraph().setText(
        'Si tu modifies le brouillon avant la validation, il ne partira pas : il faudra refaire une demande.')))
    .build();
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(card))
    .build();
}

// ---------- Page d'accueil (icône dans la barre latérale) ----------

function onHomepage() {
  // Ouvrir CC Approve traite tout de suite les réponses reçues (sans attendre le déclencheur horaire).
  // (Un déclencheur d'accueil doit renvoyer une carte, pas une notification.)
  processDecisions();
  return buildHomeCard_();
}

function onRefresh() {
  var handled = processDecisions();
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(buildHomeCard_()))
    .setNotification(CardService.newNotification().setText(
      handled ? handled + ' réponse(s) traitée(s).' : 'Aucune nouvelle réponse.'))
    .build();
}

function buildHomeCard_() {
  var card = CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('Mes demandes de validation'));
  var reqs = listUserRequests_().slice(0, 20);
  var section = CardService.newCardSection();

  if (!reqs.length) {
    section.addWidget(CardService.newTextParagraph().setText(
      'Aucune demande pour l\'instant.<br><br>Pour en créer une : écris un mail avec la personne en <b>Cc</b>, ' +
      'puis, dans la fenêtre de rédaction, menu <b>⋮</b> → <b>Faire valider par la copie</b>.'));
    return card.addSection(section).build();
  }

  section.addWidget(CardService.newTextButton().setText('Actualiser')
    .setOnClickAction(CardService.newAction().setFunctionName('onRefresh')));

  reqs.forEach(function (r) {
    var item = CardService.newDecoratedText()
      .setTopLabel((STATUS_LABELS[r.status] || r.status) + ' · ' + formatDate_(r.createdAt))
      .setText(r.subject)
      .setBottomLabel('Relecteur : ' + r.reviewer)
      .setWrapText(true);
    if (r.status === 'pending') {
      item.setButton(CardService.newTextButton().setText('Annuler')
        .setOnClickAction(CardService.newAction()
          .setFunctionName('onCancelRequest')
          .setParameters({ token: r.token })));
    }
    section.addWidget(item);
  });
  return card.addSection(section).build();
}

function onCancelRequest(e) {
  var req = getUserRequest_(e.parameters.token);
  if (req && req.status === 'pending') cancelRequest_(req, true);
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(buildHomeCard_()))
    .setNotification(CardService.newNotification().setText('Demande annulée. Ton brouillon est toujours là.'))
    .build();
}

// ---------- Utilitaires ----------

function formValue_(e, name) {
  var ce = e.commonEventObject && e.commonEventObject.formInputs && e.commonEventObject.formInputs[name];
  if (ce && ce.stringInputs && ce.stringInputs.value && ce.stringInputs.value.length) {
    return ce.stringInputs.value[0];
  }
  return (e.formInput && e.formInput[name]) || '';
}

function notify_(text) {
  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText(text))
    .build();
}

function excerpt_(text, max) {
  var t = (text || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : (t || '(vide)');
}

function formatDate_(ms) {
  return Utilities.formatDate(new Date(ms), Session.getScriptTimeZone(), 'dd/MM HH:mm');
}
