import * as THREE from 'three';
import { CONFIG } from './config.js';

// Mode desktop (hors casque) : ZQSD/WASD + souris (pointer lock).
// Maintenir le clic gauche sur une orbe = la saisir (équivalent du pincement),
// relâcher = la lâcher. Sert au développement et aux tests hors casque.

export class FallbackControls {
  constructor(renderer, rig, camera, orbField, onGrabStart, onGrabEnd) {
    this.renderer = renderer;
    this.rig = rig;
    this.camera = camera;
    this.orbField = orbField;
    this.onGrabStart = onGrabStart;
    this.onGrabEnd = onGrabEnd;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = CONFIG.selectMaxDistance;
    this.keys = new Set();
    this.yaw = 0;
    this.pitch = 0;
    this.enabled = true;
    this.holding = false;

    camera.position.set(0, 1.6, 0);

    const canvas = renderer.domElement;
    canvas.addEventListener('mousedown', (event) => {
      if (!this.enabled || event.button !== 0) return;
      let ndcX = 0;
      let ndcY = 0;
      if (document.pointerLockElement !== canvas) {
        canvas.requestPointerLock?.();
        const rect = canvas.getBoundingClientRect();
        ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        ndcY = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      }
      this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
      let orb = this.orbField.pick(this.raycaster);
      if (!orb) {
        // À bout portant (dans l'orbe) : on saisit la plus proche de la tête
        const head = this.camera.getWorldPosition(new THREE.Vector3());
        orb = this.orbField.findNearPoint(head, CONFIG.previewDistance * 0.6);
      }
      if (orb) {
        this.holding = true;
        this.onGrabStart(orb);
      }
    });
    document.addEventListener('mouseup', () => {
      if (this.holding) {
        this.holding = false;
        this.onGrabEnd();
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
