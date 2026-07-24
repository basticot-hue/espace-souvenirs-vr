import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createHandModel } from './handModel.js';

// Manettes rendues comme des mains stylisées.
// Grip (gâchette latérale) = agripper l'orbe à proximité, la tenir dans le
// poing ; au relâchement, la vitesse de la main décide : lancer franc vers le
// haut → écran ciel, sinon l'orbe revient à sa place.
// La gâchette avant (index) reste dédiée à la téléportation.

const HISTORY_LENGTH = 6; // ~6 frames pour estimer la vitesse de lancer

export class Interaction {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {THREE.Group} rig
   * @param {OrbField} orbField
   * @param {(orb, velocity: THREE.Vector3) => void} onRelease — décide lancer/retour
   */
  constructor(renderer, rig, orbField, onRelease) {
    this.orbField = orbField;
    this.onRelease = onRelease;
    this.controllers = [];

    for (let i = 0; i < 2; i++) {
      const controller = renderer.xr.getController(i);
      rig.add(controller);

      const grip = renderer.xr.getControllerGrip(i);
      rig.add(grip);

      // Rayon de visée + curseur, masqués sauf quand le menu d'années est
      // ouvert (sans eux, impossible de voir ce qu'on pointe → menu inutilisable)
      const ray = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0, -1),
        ]),
        new THREE.LineBasicMaterial({ color: 0x88bbff, transparent: true, opacity: 0.8 })
      );
      ray.scale.z = CONFIG.menuRayLength;
      ray.visible = false;
      ray.frustumCulled = false;
      controller.add(ray);

      const cursor = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
      );
      cursor.visible = false;
      controller.add(cursor);

      const entry = {
        controller,
        grip,
        ray,
        cursor,
        hand: null,          // modèle de main, créé quand la latéralité est connue
        heldOrb: null,
        history: [],         // { position, time } pour la vitesse de lancer
      };

      controller.addEventListener('connected', (event) => {
        controller.userData.handedness = event.data?.handedness;
        if (!entry.hand && event.data?.handedness) {
          entry.hand = createHandModel(event.data.handedness);
          grip.add(entry.hand.group);
        }
      });

      controller.addEventListener('squeezestart', () => this._onGrip(entry));
      controller.addEventListener('squeezeend', () => this._onGripRelease(entry));

      this.controllers.push(entry);
    }
  }

  /** Change de champ d'orbes (changement de monde-année). */
  setOrbField(orbField) {
    this.orbField = orbField;
    for (const entry of this.controllers) entry.heldOrb = null;
  }

  /** Relâche toute orbe tenue (avant une transition de monde). */
  forceRelease() {
    for (const entry of this.controllers) {
      if (entry.heldOrb) {
        entry.heldOrb.returnHome();
        entry.heldOrb = null;
      }
    }
  }

  /** Manette de visée (droite si connue). */
  _pointerEntry() {
    return this.controllers.find(
      (e) => e.controller.userData.handedness === 'right'
    ) ?? this.controllers[0];
  }

  /** Raycaster depuis la manette de visée (menu). */
  rightRay(raycaster) {
    const entry = this._pointerEntry();
    if (!entry) return null;
    const origin = entry.controller.getWorldPosition(new THREE.Vector3());
    const direction = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(entry.controller.getWorldQuaternion(new THREE.Quaternion()));
    raycaster.set(origin, direction);
    return raycaster;
  }

  /** Affiche/masque le rayon de visée (menu ouvert). */
  setPointerVisible(visible) {
    const pointer = this._pointerEntry();
    for (const entry of this.controllers) {
      const active = visible && entry === pointer;
      entry.ray.visible = active;
      if (!active) entry.cursor.visible = false;
    }
  }

  /** Cale le rayon sur la distance touchée (-1 = rien de visé). */
  updatePointer(distance) {
    const entry = this._pointerEntry();
    if (!entry || !entry.ray.visible) return;
    const hit = distance > 0;
    entry.ray.scale.z = hit ? distance : CONFIG.menuRayLength;
    entry.cursor.visible = hit;
    if (hit) entry.cursor.position.set(0, 0, -distance);
  }

  _gripPosition(entry, target = new THREE.Vector3()) {
    return entry.grip.getWorldPosition(target);
  }

  _onGrip(entry) {
    entry.hand?.setGrip(true);
    if (entry.heldOrb) return;
    const orb = this.orbField.findNearPoint(this._gripPosition(entry), CONFIG.grabDistance);
    if (orb) {
      // Si l'autre main la tenait, elle change simplement de main
      for (const other of this.controllers) {
        if (other.heldOrb === orb) other.heldOrb = null;
      }
      entry.heldOrb = orb;
      orb.grabBy(entry.grip);
    }
  }

  _onGripRelease(entry) {
    entry.hand?.setGrip(false);
    if (!entry.heldOrb) return;
    const orb = entry.heldOrb;
    entry.heldOrb = null;
    this.onRelease(orb, this._throwVelocity(entry));
  }

  /** Vitesse de la main estimée sur les dernières frames (repère monde). */
  _throwVelocity(entry) {
    const history = entry.history;
    if (history.length < 2) return new THREE.Vector3();
    const oldest = history[0];
    const latest = history[history.length - 1];
    const dt = latest.time - oldest.time;
    if (dt <= 0) return new THREE.Vector3();
    return latest.position.clone().sub(oldest.position).divideScalar(dt);
  }

  /** Positions monde des mains (surlignage des orbes à portée). */
  handPoints() {
    return this.controllers
      .filter((entry) => entry.controller.userData.handedness)
      .map((entry) => this._gripPosition(entry));
  }

  update(dt, elapsed) {
    for (const entry of this.controllers) {
      entry.hand?.update(dt);
      // Historique de position pour la vitesse de lancer
      entry.history.push({ position: this._gripPosition(entry), time: elapsed });
      if (entry.history.length > HISTORY_LENGTH) entry.history.shift();
    }
  }
}
