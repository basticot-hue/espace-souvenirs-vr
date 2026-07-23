// Toutes les constantes ajustables de l'expérience.
// À affiner empiriquement lors des tests dans le casque.
export const CONFIG = {
  // --- Locomotion (manettes) ---
  moveSpeed: 2.0,            // m/s, déplacement au stick gauche
  snapTurnAngle: 30,         // degrés par palier (stick droit)
  snapTurnDeadzone: 0.6,     // seuil du stick pour déclencher un snap-turn
  stickDeadzone: 0.15,       // zone morte du stick de déplacement

  // --- Confort ---
  vignetteEnabled: true,     // vignette pendant le mouvement
  vignetteMaxOpacity: 0.75,
  vignetteFadeSpeed: 6.0,    // vitesse d'apparition/disparition

  // --- Téléportation (maintenir A, relâcher pour se téléporter) ---
  teleportVelocity: 8.0,     // vitesse initiale de l'arc balistique
  teleportGravity: 9.8,

  // --- Orbes-souvenirs ---
  orbRadiusMin: 0.1,         // m, tailles variées
  orbRadiusMax: 0.24,
  starColorUnvisited: 0xbdd7ff, // bleu pâle
  starColorVisited: 0xffc964,   // doré
  starHeightMin: 0.9,        // m, hauteur min des orbes
  starHeightMax: 2.2,        // m, hauteur max des orbes
  monthZoneSpread: 2.4,      // m, rayon de dispersion des orbes d'un même mois

  // --- Aperçu à l'approche ---
  previewDistance: 2.2,      // m, distance tête→orbe qui déclenche l'aperçu
  audioPreviewGain: 0.14,    // volume "tout doux" de l'aperçu sonore

  // --- Saisie ---
  grabDistance: 0.4,         // m, portée du pincement autour d'une orbe
  selectMaxDistance: 10,     // m, portée max du rayon (manettes)
  starHitRadius: 0.18,       // m, rayon minimal de la zone de saisie

  // --- Lecture immersive ---
  panelDistance: 1.3,        // m, distance d'apparition de l'écran
  panelCloseDistance: 3.0,   // m, fermeture auto si on s'éloigne de l'orbe
  audioFullGain: 0.9,        // volume de lecture pleine
};
