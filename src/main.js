import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { createWorld, WARM_PALETTE } from './world.js';
import { generateTestMemories, mostPopulatedYear } from './testData.js';
import { OrbField, layoutYearMemories } from './orbs.js';
import { Playback } from './playback.js';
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
document.getElementById('vr-button').appendChild(VRButton.createButton(renderer, {
  optionalFeatures: ['hand-tracking'],
}));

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
const orbField = new OrbField(yearMemories, positions, audioManager);
scene.add(orbField.group);

document.getElementById('year-label').textContent = String(year);

// --- Saisie et lecture ---
const playback = new Playback(scene, camera, audioManager);
let heldOrb = null;

function onGrabStart(orb) {
  if (heldOrb === orb) return;
  heldOrb = orb;
  orb.setVisited(); // couleur dorée persistante
  playback.open(orb.memory, orb.position);
}

function onGrabEnd() {
  heldOrb = null;
  playback.close();
}

const interaction = new Interaction(renderer, rig, orbField, onGrabStart, onGrabEnd);
const locomotion = new Locomotion(rig, camera);
locomotion.addToScene(scene);
const fallback = new FallbackControls(renderer, rig, camera, orbField, onGrabStart, onGrabEnd);

// Handedness des manettes (fournie à la connexion, pour la téléportation)
for (const { controller } of interaction.controllers) {
  controller.addEventListener('connected', (event) => {
    controller.userData.handedness = event.data?.handedness;
  });
}

if (import.meta.env.DEV) window.__scene = scene; // inspection en dev uniquement

// --- Boucle ---
const clock = new THREE.Clock();
const headPosition = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const presenting = renderer.xr.isPresenting;

  fallback.enabled = !presenting;
  if (presenting) {
    const session = renderer.xr.getSession();
    const right = interaction.controllers.find(
      (c) => c.controller.userData.handedness === 'right' && !c.controller.userData.isHand
    );
    locomotion.update(dt, session, right?.controller ?? null);
    interaction.update();
  } else {
    fallback.update(dt);
  }

  camera.getWorldPosition(headPosition);
  const closedByDistance = playback.update(dt);
  if (closedByDistance) heldOrb = null; // on s'est éloigné : l'orbe est relâchée
  orbField.update(dt, headPosition, camera, heldOrb);
  world.update(clock.elapsedTime);

  renderer.render(scene, camera);
});
