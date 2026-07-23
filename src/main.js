import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { CONFIG } from './config.js';
import { createWorld, WARM_PALETTE } from './world.js';
import { generateTestMemories, mostPopulatedYear } from './testData.js';
import { OrbField, layoutYearMemories } from './orbs.js';
import { SkyScreen } from './skyScreen.js';
import { Interaction } from './interaction.js';
import { Locomotion } from './locomotion.js';
import { FallbackControls } from './fallbackControls.js';
import { AudioManager } from './media.js';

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

// --- Monde prototype : l'année la plus peuplée des données de test ---
const memories = generateTestMemories();
const year = mostPopulatedYear(memories);
const yearMemories = memories.filter((m) => m.taken_at.getFullYear() === year);
const world = createWorld(scene, WARM_PALETTE, year);
const positions = layoutYearMemories(yearMemories, year);
const orbField = new OrbField(yearMemories, positions, audioManager, scene);
scene.add(orbField.group);

document.getElementById('year-label').textContent = String(year);

// --- Écran ciel + logique de lancer ---
const skyScreen = new SkyScreen(scene, camera, audioManager);

function handleRelease(orb, velocity) {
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

const interaction = new Interaction(renderer, rig, orbField, handleRelease);
const locomotion = new Locomotion(rig, camera);
locomotion.addToScene(scene);
const fallback = new FallbackControls(
  renderer, rig, camera, orbField,
  (orb, anchor) => orb.grabBy(anchor),
  handleRelease
);

if (import.meta.env.DEV) window.__scene = scene; // inspection en dev uniquement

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
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const presenting = renderer.xr.isPresenting;

  fallback.enabled = !presenting;
  if (presenting) {
    const session = renderer.xr.getSession();
    locomotion.update(dt, session, (handedness) =>
      interaction.controllers.find((e) => e.controller.userData.handedness === handedness)
        ?.controller ?? null
    );
    interaction.update(dt, clock.elapsedTime);
  } else {
    fallback.update(dt);
  }

  orbField.update(dt, camera, presenting ? interaction.handPoints() : []);
  skyScreen.update(dt);
  world.update(clock.elapsedTime);

  if (debugHands) {
    const closed = window.__debugGrip ?? Math.sin(clock.elapsedTime * 1.2) > 0;
    for (const hand of debugHands) {
      hand.setGrip(closed);
      hand.update(dt);
    }
  }

  renderer.render(scene, camera);
});
