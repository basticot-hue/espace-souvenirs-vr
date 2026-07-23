import * as THREE from 'three';
import { CONFIG } from './config.js';

// Sélection à la manette : rayon visible + curseur, déclenchement à la
// gâchette uniquement (pas de survol), sur les étoiles et les boutons du panneau.

export class Interaction {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {THREE.Group} rig
   * @param {StarField} starField
   * @param {MemoryPanel} panel
   * @param {(index: number) => void} onStarSelected
   */
  constructor(renderer, rig, starField, panel, onStarSelected) {
    this.starField = starField;
    this.panel = panel;
    this.onStarSelected = onStarSelected;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = CONFIG.selectMaxDistance;
    this.controllers = [];

    for (let i = 0; i < 2; i++) {
      const controller = renderer.xr.getController(i);
      rig.add(controller);

      // Rayon visible
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0, -1),
        ]),
        new THREE.LineBasicMaterial({ color: 0x8899cc, transparent: true, opacity: 0.5 })
      );
      line.scale.z = 5;
      controller.add(line);

      // Curseur au point visé
      const cursor = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })
      );
      cursor.visible = false;
      controller.add(cursor);

      const grip = renderer.xr.getControllerGrip(i);
      rig.add(grip);

      // Représentation simple de la manette (petit cône)
      const handle = new THREE.Mesh(
        new THREE.ConeGeometry(0.02, 0.08, 12),
        new THREE.MeshBasicMaterial({ color: 0x3a4a6a })
      );
      handle.rotation.x = -Math.PI / 2;
      grip.add(handle);

      controller.addEventListener('selectstart', () => this._onTrigger(controller));
      this.controllers.push({ controller, line, cursor });
    }
  }

  _setRayFromController(controller) {
    const origin = new THREE.Vector3();
    const direction = new THREE.Vector3(0, 0, -1);
    controller.getWorldPosition(origin);
    direction.applyQuaternion(controller.getWorldQuaternion(new THREE.Quaternion()));
    this.raycaster.set(origin, direction);
  }

  _onTrigger(controller) {
    this._setRayFromController(controller);

    // Priorité aux boutons du panneau ouvert
    const buttons = this.panel.getInteractiveObjects();
    if (buttons.length > 0) {
      const hits = this.raycaster.intersectObjects(buttons, false);
      if (hits.length > 0) {
        hits[0].object.userData.onClick?.();
        return;
      }
    }

    // Puis les étoiles
    const index = this.starField.pick(this.raycaster);
    if (index >= 0) {
      this.onStarSelected(index);
    }
  }

  /** Met à jour rayon et curseur (feedback de visée, sans déclencher). */
  update() {
    for (const { controller, line, cursor } of this.controllers) {
      if (!controller.visible) continue;
      this._setRayFromController(controller);

      let nearest = null;
      const buttons = this.panel.getInteractiveObjects();
      if (buttons.length > 0) {
        const hits = this.raycaster.intersectObjects(buttons, false);
        if (hits.length > 0) nearest = hits[0];
      }
      if (!nearest) {
        const hits = this.raycaster.intersectObject(this.starField.hitProxies, false);
        if (hits.length > 0 && hits[0].distance <= CONFIG.selectMaxDistance) nearest = hits[0];
      }

      if (nearest) {
        line.scale.z = nearest.distance;
        cursor.visible = true;
        cursor.position.set(0, 0, -nearest.distance);
      } else {
        line.scale.z = 5;
        cursor.visible = false;
      }
    }
  }
}
