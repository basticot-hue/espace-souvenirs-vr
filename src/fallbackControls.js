import * as THREE from 'three';
import { CONFIG } from './config.js';

// Mode desktop (hors casque) : ZQSD/WASD + souris (pointer lock).
// Maintenir le clic gauche = agripper l'orbe la plus proche devant soi
// (l'orbe suit la caméra) ; relâcher = lancer vers le ciel (pour tester
// l'écran ciel sans casque). Touche R au relâchement simulé impossible :
// le lancer desktop est toujours "franc".

export class FallbackControls {
  constructor(renderer, rig, camera, orbField, onGrab, onRelease, menu = null) {
    this.renderer = renderer;
    this.rig = rig;
    this.camera = camera;
    this.orbField = orbField;
    this.onGrab = onGrab;
    this.onRelease = onRelease;
    this.menu = menu;
    this.keys = new Set();
    this.yaw = 0;
    this.pitch = 0;
    this.enabled = true;
    this.heldOrb = null;
    this.holdAnchor = new THREE.Group(); // "main" virtuelle devant la caméra
    this.holdAnchor.position.set(0.15, -0.2, -0.5);
    camera.add(this.holdAnchor);

    camera.position.set(0, 1.6, 0);

    const canvas = renderer.domElement;
    canvas.addEventListener('mousedown', (event) => {
      if (!this.enabled || event.button !== 0) return;
      if (this.menu?.isOpen) {
        this.menu.select();
        return;
      }
      if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
      const head = this.camera.getWorldPosition(new THREE.Vector3());
      const orb = this.orbField.findNearPoint(head, CONFIG.desktopGrabRange);
      if (orb) {
        this.heldOrb = orb;
        this.onGrab(orb, this.holdAnchor);
      }
    });
    document.addEventListener('mouseup', () => {
      if (!this.heldOrb || !this.enabled) return;
      const orb = this.heldOrb;
      this.heldOrb = null;
      // Lancer desktop : toujours franc, vers le haut et devant
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      const velocity = forward.multiplyScalar(2.0).add(new THREE.Vector3(0, 3.2, 0));
      this.onRelease(orb, velocity);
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

  setOrbField(orbField) {
    this.orbField = orbField;
    this.heldOrb = null;
  }

  forceRelease() {
    if (this.heldOrb) {
      this.heldOrb.returnHome();
      this.heldOrb = null;
    }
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
