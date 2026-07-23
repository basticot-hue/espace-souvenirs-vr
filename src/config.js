// Toutes les constantes ajustables de l'expérience.
// À affiner empiriquement lors des tests dans le casque.
export const CONFIG = {
  // --- Locomotion ---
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

  // --- Sélection des étoiles ---
  selectMaxDistance: 10,     // m, portée max du rayon de sélection
  starHitRadius: 0.16,       // m, rayon de la zone cliquable autour d'une étoile

  // --- Panneau souvenir ---
  panelDistance: 1.25,       // m, distance d'apparition face à l'utilisateur
  panelCloseDistance: 3.0,   // m, fermeture auto si on s'éloigne de l'étoile
  panelGazeCloseAngle: 70,   // degrés hors-axe avant de compter comme "regarde ailleurs"
  panelGazeCloseDelay: 2.5,  // s de regard détourné avant fermeture

  // --- Étoiles ---
  starRadius: 0.05,          // m, rayon visuel de la sphère
  starColorUnvisited: 0xbdd7ff, // bleu pâle
  starColorVisited: 0xffc964,   // doré
  clusterSpread: 0.55,       // m, rayon du nuage d'étoiles d'un même jour

  // --- Chemin de vie (bloc 3 : à recaler sur les vraies données) ---
  pathBaseStep: 1.6,         // m, distance minimale entre deux clusters
  pathLogFactor: 1.1,        // facteur multiplicatif du log de l'écart en jours
  pathMeander: 0.5,          // amplitude du serpentement (radians max de virage par pas)
  starHeightMin: 0.9,        // m, hauteur min des étoiles
  starHeightMax: 2.1,        // m, hauteur max des étoiles
};
