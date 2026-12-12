/**
 * Traitement des décisions, CÔTÉ EXPÉDITEUR (s'exécute en tant que lui).
 *
 * La page du relecteur s'exécute en tant que le développeur : elle ne peut pas
 * envoyer le brouillon de l'expéditeur. Elle se contente de noter la décision
 * dans l'espace partagé. C'est ici, avec les droits de l'expéditeur, qu'on agit :
 *  - automatiquement, par un déclencheur horaire (limite des modules : 1 fois/heure),
 *  - tout de suite, quand l'expéditeur ouvre CC Approve dans Gmail.
 */

var TRIGGER_HANDLER = 'processDecisions';

/** Point d'entrée du déclencheur horaire. @return {number} nombre de demandes traitées. */
function processDecisions() {
  var lock = LockService.getUserLock();
  if (!lock.tryLock(10000)) return 0;
  var handled = 0;
  try {
    listUserRequests_().forEach(function (req) {
      if (req.status !== 'pending') return;
      try {
        if (processOne_(req)) handled++;
      } catch (err) {
        console.error('Traitement de ' + req.token + ' : ' + err);
      }
    });
    if (!listUserRequests_().some(function (r) { return r.status === 'pending'; })) removeTrigger_();
  } finally {
    lock.releaseLock();
  }
  return handled;
}

/** @return {boolean} vrai si la demande a changé d'état. */
function processOne_(req) {
  var dec = getDecision_(req.token);

  if (!dec || dec.status === 'cancelled') {
    closeUserRequest_(req, 'cancelled');
    return true;
  }
  if (dec.status === 'expired' || (dec.status === 'pending' && Date.now() > req.expiresAt)) {
    closeUserRequest_(req, 'expired');
    return true;
  }
  if (dec.status === 'pending') return false;

  var draft = tryLoadDraft_(req.draftId);

  if (dec.status === 'approved') {
    if (!draft) {
      // Brouillon envoyé ou supprimé à la main entre-temps.
      closeUserRequest_(req, 'cancelled');
    } else if (draftFingerprint_(draft) !== req.fingerprint) {
      closeUserRequest_(req, 'stale');
      sendStaleMail_(req);
    } else {
      sendDraft_(req.draftId);
      closeUserRequest_(req, 'sent');
    }
  } else if (dec.status === 'changes') {
    sendChangesMail_(req, draft ? draft.text : '', dec.newText || '', dec.comment || '');
    closeUserRequest_(req, 'changes');
  }
  withScriptLock_(function () { markDecisionProcessed_(dec); });
  return true;
}

/**
 * Le déclencheur horaire est un BONUS : si l'autorisation « script.scriptapp » manque
 * (refusée par l'utilisateur ou bloquée par l'admin), on continue sans lui ; les
 * réponses sont alors traitées à l'ouverture de CC Approve dans Gmail.
 * @return {boolean} vrai si le déclencheur existe.
 */
function ensureTrigger_() {
  try {
    var exists = ScriptApp.getProjectTriggers().some(function (t) {
      return t.getHandlerFunction() === TRIGGER_HANDLER;
    });
    if (!exists) ScriptApp.newTrigger(TRIGGER_HANDLER).timeBased().everyHours(1).create();
    return true;
  } catch (err) {
    console.warn('Déclencheur horaire indisponible : ' + err);
    return false;
  }
}

function removeTrigger_() {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === TRIGGER_HANDLER) ScriptApp.deleteTrigger(t);
    });
  } catch (err) {
    console.warn('Suppression du déclencheur impossible : ' + err);
  }
}
