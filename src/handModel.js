import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mediaUrl } from './media.js';
import { CONFIG } from './config.js';

// Main réaliste : modèle glTF riggé "generic-hand" du projet WebXR Input
// Profiles (Apache-2.0), copié dans public/models/. L'API WebXR ne donne pas
// accès aux mains système de Meta ; on anime donc nous-mêmes le squelette de
// ce modèle indépendant : pose ouverte au repos, poing fermé quand le grip
// est serré.

const loader = new GLTFLoader();

const SKIN_MATERIAL = new THREE.MeshStandardMaterial({
  color: 0xd9a583,
  roughness: 0.72,
  metalness: 0,
});

// Flexion (radians) de chaque articulation au poing fermé.
// Ajuster ici si la fermeture paraît trop faible/forte dans le casque.
const FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const CURL_FIST = {
  'phalanx-proximal': 0.95,
  'phalanx-intermediate': 1.05,
  'phalanx-distal': 0.4,
};
const THUMB_FIST = {
  'thumb-metacarpal': 0.15,
  'thumb-phalanx-proximal': 0.3,
  'thumb-phalanx-distal': 0.4,
};

// Calage du modèle sur l'espace "grip" de la manette.
// L'espace grip n'a PAS la même orientation que l'espace caméra : un calage
// validé sur le harnais de dev (mains devant la caméra) est donc faux en VR.
// Valeurs par défaut dans CONFIG, surchargeables sans rebuild via l'URL :
//   ?handrot=rx,ry,rz   (degrés)   ?handpos=x,y,z   (mètres)
function readCalibration() {
  const params = new URLSearchParams(location.search);
  const parse = (key, fallback) => {
    const raw = params.get(key);
    if (!raw) return fallback;
    const values = raw.split(',').map(Number);
    return values.length === 3 && values.every((v) => Number.isFinite(v)) ? values : fallback;
  };
  return {
    position: parse('handpos', CONFIG.handGripPosition),
    rotationDeg: parse('handrot', CONFIG.handGripRotationDeg),
  };
}

const CALIBRATION = readCalibration();
const GRIP_POSITION = new THREE.Vector3(...CALIBRATION.position);
const GRIP_ROTATION = new THREE.Euler(
  ...CALIBRATION.rotationDeg.map(THREE.MathUtils.degToRad)
);

export function createHandModel(handedness) {
  const wrapper = new THREE.Group();
  const inner = new THREE.Group();
  inner.position.copy(GRIP_POSITION);
  inner.rotation.copy(GRIP_ROTATION);
  wrapper.add(inner);

  // [os, quaternion de repos, flexion au poing]
  const articulations = [];
  let gripAmount = 0;
  let gripTarget = 0;

  loader.load(mediaUrl(`models/hand-${handedness}.glb`), (gltf) => {
    const model = gltf.scene;
    const bones = new Map();
    model.traverse((obj) => {
      if (obj.isSkinnedMesh) {
        obj.material = SKIN_MATERIAL;
        obj.frustumCulled = false; // la peau bouge avec les os, boîte peu fiable
      }
      if (obj.isBone || obj.type === 'Bone') bones.set(obj.name, obj);
    });
    model.updateMatrixWorld(true);

    // Le rig est PLAT (tous les os sous l'armature, convention hand-tracking).
    // On re-parente en chaînes anatomiques pour qu'une flexion se propage le
    // long du doigt ; attach() préserve les transformations monde.
    const chains = [
      ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
      ...FINGERS.map((f) => [
        'wrist', `${f}-metacarpal`, `${f}-phalanx-proximal`,
        `${f}-phalanx-intermediate`, `${f}-phalanx-distal`, `${f}-tip`,
      ]),
    ];
    for (const chain of chains) {
      for (let i = 1; i < chain.length; i++) {
        const parent = bones.get(chain[i - 1]);
        const child = bones.get(chain[i]);
        if (parent && child && child.parent !== parent) parent.attach(child);
      }
    }
    model.updateMatrixWorld(true);

    // Normale de la paume (côté paume) dans la pose de repos, via le plan
    // poignet / métacarpes index et auriculaire
    const wrist = bones.get('wrist');
    const wristPos = wrist.getWorldPosition(new THREE.Vector3());
    const toIndex = bones.get('index-finger-metacarpal')
      .getWorldPosition(new THREE.Vector3()).sub(wristPos);
    const toPinky = bones.get('pinky-finger-metacarpal')
      .getWorldPosition(new THREE.Vector3()).sub(wristPos);
    const palmNormal = new THREE.Vector3().crossVectors(toIndex, toPinky).normalize();
    if (handedness === 'left') palmNormal.negate();

    // Pour chaque articulation : axe de flexion anatomique local =
    // (direction de l'os) × (normale de paume), ramené dans le repère de l'os
    const register = (name, angle) => {
      const bone = bones.get(name);
      const child = bone?.children.find((c) => c.isBone || c.type === 'Bone');
      if (!bone || !child) return;
      const bonePos = bone.getWorldPosition(new THREE.Vector3());
      const boneDir = child.getWorldPosition(new THREE.Vector3()).sub(bonePos).normalize();
      const axisWorld = new THREE.Vector3().crossVectors(boneDir, palmNormal).normalize();
      const axisLocal = axisWorld
        .applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert())
        .normalize();
      articulations.push([bone, bone.quaternion.clone(), axisLocal, angle]);
    };
    for (const finger of FINGERS) {
      for (const [segment, angle] of Object.entries(CURL_FIST)) {
        register(`${finger}-${segment}`, angle);
      }
    }
    for (const [name, angle] of Object.entries(THUMB_FIST)) {
      register(name, angle);
    }

    inner.add(model);
  });

  const curlQuaternion = new THREE.Quaternion();

  return {
    group: wrapper,
    /** Poing fermé (true) ou main ouverte (false). */
    setGrip(closed) {
      gripTarget = closed ? 1 : 0;
    },
    update(dt) {
      gripAmount += (gripTarget - gripAmount) * Math.min(1, dt * 14);
      for (const [bone, rest, axis, angle] of articulations) {
        curlQuaternion.setFromAxisAngle(axis, angle * gripAmount);
        bone.quaternion.copy(rest).multiply(curlQuaternion);
      }
    },
  };
}
