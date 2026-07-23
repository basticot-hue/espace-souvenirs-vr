import * as THREE from 'three';
import { CONFIG } from './config.js';

// Mode desktop (hors casque) : ZQSD/WASD + souris (pointer lock) + clic gauche
// pour "toucher" ce qui est au centre de l'écran. Sert uniquement au
// développement et aux tests dans un navigateur classique.

export class FallbackControls {
  constructor(renderer, rig, camera, starField, panel, onStarSelected) {
    this.renderer = renderer;
    this.rig = rig;
    this.camera = camera;
    this.starField = starField;
    this.panel = panel;
    this.onStarSelected = onStarSelected;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = CONFIG.selectMaxDistance;
    this.keys = new Set();
    this.yaw = 0;
    this.pitch = 0;
    this.enabled = true;

    camera.position.set(0, 1.6, 0);

    const canvas = renderer.domElement;
    canvas.addEventListener('click', (event) => {
      if (!this.enabled) return;
      if (document.pointerLockElement !== canvas) {
        // Hors pointer-lock : on tente la capture ET on sélectionne au point cliqué
        canvas.requestPointerLock?.();
        const rect = canvas.getBoundingClientRect();
        this._select(
          ((event.clientX - rect.left) / rect.width) * 2 - 1,
          -((event.clientY - rect.top) / rect.height) * 2 + 1
        );
      } else {
        this._select(0, 0);
      }
    });
    document.addEventListener('mousemove', (event) => {
      if (!this.enabled || document.pointerLockElement !== canvas) return;
      this.yaw -= event.movementX * 0.0022;
      this.pitch -= event.movementY * 0.0022;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.4, 1.4);
    });
    document.addEventListener('keydown', (event) => this.keys.add(event.code));
    document.addEventListener('keyup', (event) => this.keys.delete(event.code));
  }

  _select(ndcX = 0, ndcY = 0) {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const buttons = this.panel.getInteractiveObjects();
    if (buttons.length > 0) {
      const hits = this.raycaster.intersectObjects(buttons, false);
      if (hits.length > 0) {
        hits[0].object.userData.onClick?.();
        return;
      }
    }
    const index = this.starField.pick(this.raycaster);
    if (index >= 0) this.onStarSelected(index);
  }

  update(dt) {
    if (!this.enabled) return;

    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    const forward = (this.keys.has('KeyW') || this.keys.has('KeyZ') ? 1 : 0) -
      (this.keys.has('KeyS') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('KeyQ') ? 1 : 0);
    if (forward === 0 && strafe === 0) return;

    const direction = new THREE.Vector3(strafe, 0, -forward);
    direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    direction.normalize();
    const speed = this.keys.has('ShiftLeft') ? CONFIG.moveSpeed * 3 : CONFIG.moveSpeed;
    this.rig.position.addScaledVector(direction, speed * dt);
  }
}
