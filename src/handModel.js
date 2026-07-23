import * as THREE from 'three';

// Main stylisée low-poly qui suit la manette (à la place du modèle "manette").
// Deux poses : ouverte au repos, poing fermé quand le grip est maintenu.

const SKIN = 0xe8c39e;
const CUFF = 0x2e4a6b;

export function createHandModel(handedness) {
  const sign = handedness === 'left' ? -1 : 1;
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ color: SKIN, flatShading: true });

  // Paume : boîte arrondie (boîte + chanfrein par échelle)
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.028, 0.085), material);
  palm.position.set(0, 0, 0);
  group.add(palm);

  // Poignet/manchette pour habiller la naissance de la main
  const cuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.038, 0.05, 8),
    new THREE.MeshLambertMaterial({ color: CUFF, flatShading: true })
  );
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, 0, 0.06);
  group.add(cuff);

  // Doigts : 4 phalanges articulées à l'avant de la paume
  const fingers = [];
  const fingerOffsets = [-0.026, -0.009, 0.009, 0.026];
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(fingerOffsets[i] * sign, 0, -0.042);
    const length = i === 1 || i === 2 ? 0.055 : 0.046; // majeur/annulaire plus longs
    const finger = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0085, length, 2, 6),
      material
    );
    finger.rotation.x = Math.PI / 2;
    finger.position.z = -length / 2;
    pivot.add(finger);
    group.add(pivot);
    fingers.push(pivot);
  }

  // Pouce, sur le côté intérieur
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(0.038 * sign, 0, -0.01);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.042, 2, 6), material);
  thumb.rotation.x = Math.PI / 2;
  thumb.position.z = -0.023;
  thumbPivot.add(thumb);
  thumbPivot.rotation.y = -0.5 * sign;
  group.add(thumbPivot);

  // Orientation par rapport à l'espace "grip" de la manette :
  // paume légèrement inclinée, doigts vers l'avant
  group.rotation.x = -0.35;
  group.position.set(0, -0.01, 0.02);

  const wrapper = new THREE.Group();
  wrapper.add(group);

  let gripAmount = 0;
  let gripTarget = 0;

  return {
    group: wrapper,
    /** Poing fermé (true) ou main ouverte (false). */
    setGrip(closed) {
      gripTarget = closed ? 1 : 0;
    },
    update(dt) {
      gripAmount += (gripTarget - gripAmount) * Math.min(1, dt * 14);
      for (const pivot of fingers) {
        pivot.rotation.x = -1.6 * gripAmount; // doigts qui se replient
      }
      thumbPivot.rotation.y = (-0.5 - 0.7 * gripAmount) * sign;
    },
  };
}
