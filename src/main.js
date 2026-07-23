import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { createEnvironment } from './scene.js';
import { generateTestMemories } from './testData.js';
import { layoutMemories, createPathLine } from './layout.js';
import { StarField } from './stars.js';
import { MemoryPanel } from './memoryPanel.js';
import { Interaction } from './interaction.js';
import { Locomotion } from './locomotion.js';
import { FallbackControls } from './fallbackControls.js';

// --- Rendu ---
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
document.getElementById('app').appendChild(renderer.domElement);
document.getElementById('vr-button').appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 300);

// Rig joueur : déplacer ce groupe déplace l'utilisateur (room-scale natif dedans)
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Monde ---
createEnvironment(scene);

const memories = generateTestMemories();
const { positions, pathCurve } = layoutMemories(memories);
const starField = new StarField(memories, positions);
scene.add(starField.group);
const pathLine = createPathLine(pathCurve);
if (pathLine) scene.add(pathLine);

// Départ : un peu avant la première étoile, face au chemin
rig.position.set(0, 0, 2.5);

// --- Interactions ---
const panel = new MemoryPanel(scene, camera);

function onStarSelected(index) {
  starField.setVisited(index);
  panel.open(memories[index], index, starField.getPosition(index));
}

const interaction = new Interaction(renderer, rig, starField, panel, onStarSelected);
const locomotion = new Locomotion(rig, camera);
locomotion.addToScene(scene);
const fallback = new FallbackControls(renderer, rig, camera, starField, panel, onStarSelected);

// Handedness des manettes (fournie à la connexion)
for (const { controller } of interaction.controllers) {
  controller.addEventListener('connected', (event) => {
    controller.userData.handedness = event.data?.handedness;
  });
  controller.addEventListener('disconnected', () => {
    controller.userData.handedness = undefined;
  });
}

// --- Boucle ---
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const presenting = renderer.xr.isPresenting;

  fallback.enabled = !presenting;
  if (presenting) {
    const session = renderer.xr.getSession();
    const right = interaction.controllers.find(
      (c) => c.controller.userData.handedness === 'right'
    );
    locomotion.update(dt, session, right?.controller ?? null);
    interaction.update();
  } else {
    fallback.update(dt);
  }

  starField.update(clock.elapsedTime);
  panel.update(dt);
  renderer.render(scene, camera);
});
