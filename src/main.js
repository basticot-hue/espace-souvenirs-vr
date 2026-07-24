import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { CONFIG } from './config.js';
import { mostPopulatedYear } from './testData.js';
import { WorldManager } from './worldManager.js';
import { YearMenu } from './yearMenu.js';
import { SkyScreen } from './skyScreen.js';
import { Interaction } from './interaction.js';
import { Locomotion } from './locomotion.js';
import { FallbackControls } from './fallbackControls.js';
import { AudioManager } from './media.js';
import { loadMemories, persistVisited } from './memoriesSource.js';
import { initAccount } from './account.js';

// --- Rendu ---
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
document.getElementById('app').appendChild(renderer.domElement);
document.getElementById('vr-button').appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 400);

// Rig joueur : déplacer ce groupe déplace l'utilisateur (room-scale natif dedans)
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// L'audio se débloque au premier geste (clic sur la page ou sur "Enter VR")
const audioManager = new AudioManager();
document.body.addEventListener('pointerdown', () => audioManager.unlock(), { capture: true });
renderer.xr.addEventListener('sessionstart', () => audioManager.unlock());

// --- Mondes par année ---
// Souvenirs réels (Supabase) si connecté, sinon données de test.
const { source, memories } = await loadMemories();
initAccount(source, memories.length);
const worldManager = new WorldManager(scene, camera, rig, memories, audioManager, null, null);
worldManager.loadYear(mostPopulatedYear(memories));

// --- Écran ciel + logique de lancer ---
const skyScreen = new SkyScreen(scene, camera, audioManager);

function handleRelease(orb, velocity) {
  // L'orbe a été consultée (agrippée puis relâchée) → persiste « visité »
  if (source === 'supabase') persistVisited(orb.memory);
  const isThrow =
    velocity.y >= CONFIG.throwMinUpVelocity && velocity.length() >= CONFIG.throwMinSpeed;
  if (isThrow) {
    orb.launch(
      velocity.clone().multiplyScalar(CONFIG.throwBoost),
      (thrownOrb, apex) => skyScreen.showFrom(thrownOrb, apex)
    );
  } else {
    orb.returnHome();
  }
}

// --- Menu d'années ---
const yearMenu = new YearMenu(scene, camera, (year) => worldManager.jumpTo(year));

// --- Entrées ---
const interaction = new Interaction(renderer, rig, worldManager.orbField, handleRelease);
const locomotion = new Locomotion(rig, camera);
locomotion.addToScene(scene);
const fallback = new FallbackControls(
  renderer, rig, camera, worldManager.orbField,
  (orb, anchor) => orb.grabBy(anchor),
  handleRelease,
  yearMenu
);

worldManager.onYearChanged = (year) => {
  document.getElementById('year-label').textContent =
    `${year} · ${worldManager.currentBiome.name}`;
  interaction.setOrbField(worldManager.orbField);
  fallback.setOrbField(worldManager.orbField);
};
worldManager.onBeforeSwitch = () => {
  interaction.forceRelease();
  fallback.forceRelease();
  skyScreen.clear();
  yearMenu.close();
};
document.getElementById('year-label').textContent =
  `${worldManager.currentYear} · ${worldManager.currentBiome.name}`;

// Sélection dans le menu à la gâchette (VR)
for (const { controller } of interaction.controllers) {
  controller.addEventListener('selectstart', () => {
    if (yearMenu.isOpen) yearMenu.select();
  });
}
// Ouverture du menu : touche M au clavier (desktop)
document.addEventListener('keydown', (event) => {
  if (event.code === 'KeyM') {
    yearMenu.toggle(worldManager.years, worldManager.currentYear);
  }
});

if (import.meta.env.DEV) {
  window.__scene = scene; // inspection en dev uniquement
  window.__wm = worldManager; // ex. __wm.loadYear(2013) pour prévisualiser un biome
}

// Harnais de réglage des mains (dev uniquement) : ?hands dans l'URL affiche
// les deux mains devant la caméra, ouverture/fermeture en boucle.
let debugHands = null;
if (import.meta.env.DEV && location.search.includes('hands')) {
  const { createHandModel } = await import('./handModel.js');
  debugHands = [createHandModel('left'), createHandModel('right')];
  debugHands[0].group.position.set(-0.12, -0.1, -0.45);
  debugHands[1].group.position.set(0.12, -0.1, -0.45);
  for (const hand of debugHands) camera.add(hand.group);
  window.__debugHands = debugHands;
  window.__debugGrip = null; // true/false pour forcer la pose, null = cycle auto
}

// --- Boucle ---
const clock = new THREE.Clock();
const headPosition = new THREE.Vector3();
const menuRaycaster = new THREE.Raycaster();
let menuButtonPrev = false;

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const presenting = renderer.xr.isPresenting;

  fallback.enabled = !presenting;
  if (presenting) {
    const session = renderer.xr.getSession();

    // Bouton A (droite, xr-standard index 4) : ouvrir/fermer le menu d'années.
    // A est libre depuis que la téléportation est passée sur la gâchette avant.
    let menuButton = false;
    for (const source of session.inputSources) {
      if (source.handedness === 'right' && source.gamepad) {
        menuButton = !!source.gamepad.buttons[4]?.pressed;
      }
    }
    if (menuButton && !menuButtonPrev) {
      yearMenu.toggle(worldManager.years, worldManager.currentYear);
    }
    menuButtonPrev = menuButton;

    locomotion.update(dt, session, (handedness) =>
      interaction.controllers.find((e) => e.controller.userData.handedness === handedness)
        ?.controller ?? null,
      yearMenu.isOpen
    );
    interaction.update(dt, clock.elapsedTime);

    // Rayon de visée visible uniquement quand le menu est ouvert
    interaction.setPointerVisible(yearMenu.isOpen);
    if (yearMenu.isOpen && interaction.rightRay(menuRaycaster)) {
      interaction.updatePointer(yearMenu.updateHover(menuRaycaster));
    }
  } else {
    fallback.update(dt);
    if (yearMenu.isOpen) {
      menuRaycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
      yearMenu.updateHover(menuRaycaster);
    }
  }

  camera.getWorldPosition(headPosition);
  worldManager.orbField.update(dt, camera, presenting ? interaction.handPoints() : []);
  worldManager.update(headPosition);
  worldManager.world.update(clock.elapsedTime, dt);
  skyScreen.update(dt);

  if (debugHands) {
    const closed = window.__debugGrip ?? Math.sin(clock.elapsedTime * 1.2) > 0;
    for (const hand of debugHands) {
      hand.setGrip(closed);
      hand.update(dt);
    }
  }

  renderer.render(scene, camera);
});
