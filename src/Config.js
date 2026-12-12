/**
 * CC Approve — configuration générale.
 *
 * WEBAPP_URL : URL de l'application web (page de validation), à renseigner dans
 * Paramètres du projet > Propriétés du script, après le premier déploiement web.
 */

var CONFIG = {
  APP_NAME: 'CC Approve',
  /** Durée de validité d'une demande, en jours. */
  REQUEST_TTL_DAYS: 7,
  /** On supprime les demandes terminées au-delà de ce délai, en jours. */
  PURGE_AFTER_DAYS: 30,
  /** Nombre de brouillons récents examinés pour retrouver celui en cours. */
  DRAFT_SCAN_LIMIT: 15,
  /** Préfixe des clés de demandes dans les propriétés du script. */
  REQ_PREFIX: 'req_',
  COLOR: '#1a73e8'
};

/** URL du déploiement web créé par clasp (la propriété du script WEBAPP_URL a priorité). */
var DEFAULT_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbwhIdNnC2yy2p44WSRxFXCfRu6m1PbBtu17m7-r5pXsgCIUkWK9GFmlG8Os0Sbf1ssIcw/exec';

function getWebAppUrl_() {
  var url = PropertiesService.getScriptProperties().getProperty('WEBAPP_URL') || DEFAULT_WEBAPP_URL;
  if (!url) {
    throw new Error(
      "L'URL de la page de validation n'est pas configurée. " +
      'Ajoute la propriété du script WEBAPP_URL (voir docs/04-installation.md).'
    );
  }
  return toDomainUrl_(url.trim(), getMyEmail_());
}

/**
 * Pour un compte d'organisation (Google Workspace), on utilise l'URL
 * /a/macros/<domaine>/ : l'URL générique renvoie une erreur 404 au relecteur
 * s'il est connecté à plusieurs comptes Google dans son navigateur.
 */
function toDomainUrl_(url, email) {
  var domain = String(email || '').split('@')[1] || '';
  if (!domain || /^(gmail|googlemail)\.com$/i.test(domain)) return url;
  return url.replace('https://script.google.com/macros/s/', 'https://script.google.com/a/macros/' + domain + '/s/');
}

/**
 * À lancer une fois depuis l'éditeur (bouton Exécuter) : déclenche l'écran
 * d'autorisation Google et vérifie la configuration.
 */
function verifierInstallation() {
  var me = getMyEmail_();
  Logger.log('Compte : ' + me);
  try {
    Logger.log('Page de validation : ' + getWebAppUrl_());
  } catch (err) {
    Logger.log('⚠️ ' + err.message);
  }
  Logger.log('Demandes enregistrées : ' + listUserRequests_().length);
}
