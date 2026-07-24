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

  // --- Téléportation (maintenir la gâchette avant, relâcher pour y aller) ---
  teleportVelocity: 8.0,     // vitesse initiale de l'arc balistique
  teleportGravity: 9.8,

  // --- Orbes-souvenirs (taille "objet tenu en main") ---
  orbRadiusMin: 0.045,       // m — ~9 à 13 cm de diamètre
  orbRadiusMax: 0.065,
  starColorUnvisited: 0xbdd7ff, // bleu pâle
  starColorVisited: 0xffc964,   // doré
  starHeightMin: 0.9,        // m, hauteur min des orbes
  starHeightMax: 1.7,        // m, à portée de main
  monthZoneSpread: 2.4,      // m, rayon de dispersion des orbes d'un même mois

  // --- Saisie au grip ---
  grabDistance: 0.3,         // m, portée de la main autour d'une orbe
  heldPreviewWidth: 0.3,     // m, largeur de l'aperçu flottant pendant la tenue
  audioPreviewGain: 0.14,    // volume "tout doux" de l'aperçu sonore tenu

  // --- Lancer ---
  throwMinUpVelocity: 1.2,   // m/s vertical minimal pour un lancer franc
  throwMinSpeed: 1.6,        // m/s vitesse totale minimale
  throwBoost: 1.6,           // amplification de la vitesse mesurée (sensation)
  throwGravity: 5.5,         // gravité douce pendant le vol de l'orbe

  // --- Écran ciel ---
  skyScreenWidth: 11,        // m, largeur de l'écran (4:3)
  skyScreenDistance: 24,     // m, distance horizontale au joueur au lancer
  skyScreenHeight: 13,       // m, altitude du centre de l'écran
  skyScreenRiseDuration: 1.4, // s, montée depuis l'apex du lancer
  audioFullGain: 0.9,        // volume constant de l'écran ciel (non spatialisé)

  // --- Mondes par année ---
  worldEdgeRadius: 19,       // m, distance au centre qui déclenche la transition
  worldEntryRadius: 13,      // m, où l'on apparaît en arrivant dans une année
  worldFadeDuration: 0.45,   // s, fondu au noir de la transition

  // --- Menu d'années (bouton A / touche M) ---
  menuWidth: 1.1,            // m, largeur du panneau
  menuDistance: 1.4,         // m, distance d'apparition face à l'utilisateur
  menuRayLength: 3.0,        // m, longueur du rayon de visée quand rien n'est visé

  // --- Calage des mains sur la manette (espace "grip" WebXR) ---
  // ATTENTION : l'espace grip n'a pas la même orientation que l'espace caméra.
  // Ces valeurs ne peuvent se valider qu'en casque. Surchargeables sans rebuild
  // via l'URL : ?handrot=rx,ry,rz&handpos=x,y,z (rotations en degrés).
  handGripPosition: [0, -0.015, 0.04],
  handGripRotationDeg: [-67, 0, 180],

  // --- Mode desktop (tests hors casque) ---
  desktopGrabRange: 3.0,     // m, portée de saisie au clic
};
