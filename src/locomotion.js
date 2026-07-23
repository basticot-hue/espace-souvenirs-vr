import * as THREE from 'three';
import { CONFIG } from './config.js';

// Déplacement au stick gauche (lissé + vignette de confort), snap-turn au stick
// droit, téléportation en maintenant A (relâcher pour se téléporter).
// Le room-scale est natif : le casque bouge la caméra à l'intérieur du rig.

function makeVignetteTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size * 0.5);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.55)');
  gradient.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export class Locomotion {
  /**
   * @param {THREE.Group} rig — groupe contenant caméra et manettes
   * @param {THREE.Camera} camera
   */
  constructor(rig, camera) {
    this.rig = rig;
    this.camera = camera;
    this.snapReady = true;
    this.teleportActive = false;
    this.teleportTarget = null;
    this.vignetteOpacity = 0;

    // Vignette attachée à la caméra, devant tout le reste
    this.vignette = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 1.2),
      new THREE.MeshBasicMaterial({
        map: makeVignetteTexture(),
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.vignette.position.z = -0.4;
    this.vignette.renderOrder = 1000;
    this.vignette.visible = false;
    camera.add(this.vignette);

    // Visualisation de l'arc de téléportation + marqueur au sol
    this.teleportLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 32 }, () => new THREE.Vector3())
      ),
      new THREE.LineBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.9 })
    );
    this.teleportLine.visible = false;
    this.teleportLine.frustumCulled = false;

    this.teleportMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.26, 32),
      new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    this.teleportMarker.rotation.x = -Math.PI / 2;
    this.teleportMarker.visible = false;
  }

  addToScene(scene) {
    scene.add(this.teleportLine);
    scene.add(this.teleportMarker);
  }

  /** Cap (yaw) courant de la tête, pour orienter le déplacement. */
  _headYawQuaternion() {
    const direction = new THREE.Vector3();
    this.camera.getWorldDirection(direction);
    direction.y = 0;
    direction.normalize();
    const yaw = Math.atan2(-direction.x, -direction.z);
    return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  }

  /**
   * @param {(handedness: string) => THREE.Object3D|null} getControllerObject
   *   — objet 3D de la manette pour viser l'arc de téléportation
   */
  update(dt, session, getControllerObject, suppressTeleport = false) {
    let moving = false;
    let teleportController = null;
    if (session) {
      for (const source of session.inputSources) {
        if (!source.gamepad || !source.handedness) continue;
        const axes = source.gamepad.axes;
        const stickX = axes[2] ?? 0;
        const stickY = axes[3] ?? 0;

        if (source.handedness === 'left') {
          moving = this._smoothMove(dt, stickX, stickY) || moving;
        } else if (source.handedness === 'right') {
          this._snapTurn(stickX);
        }

        // Gâchette avant (xr-standard : bouton 0) → téléportation,
        // depuis n'importe quelle main (priorité à la droite)
        if (source.gamepad.buttons[0]?.pressed) {
          const object = getControllerObject?.(source.handedness);
          if (object && (!teleportController || source.handedness === 'right')) {
            teleportController = object;
          }
        }
      }
    }
    // Gâchette réservée au menu tant qu'il est ouvert ; et après une sélection,
    // on attend que la gâchette soit relâchée avant de réarmer la téléportation
    if (suppressTeleport) this._teleportBlocked = true;
    if (!teleportController) this._teleportBlocked = false;
    if (suppressTeleport || this._teleportBlocked) teleportController = null;
    this._teleport(!!teleportController, teleportController);
    this._updateVignette(dt, moving);
  }

  _smoothMove(dt, stickX, stickY) {
    if (Math.abs(stickX) < CONFIG.stickDeadzone && Math.abs(stickY) < CONFIG.stickDeadzone) {
      return false;
    }
    const input = new THREE.Vector3(stickX, 0, stickY);
    input.applyQuaternion(this._headYawQuaternion());
    input.y = 0;
    this.rig.position.addScaledVector(input, CONFIG.moveSpeed * dt);
    return true;
  }

  _snapTurn(stickX) {
    if (Math.abs(stickX) < CONFIG.snapTurnDeadzone) {
      this.snapReady = true;
      return;
    }
    if (!this.snapReady) return;
    this.snapReady = false;
    const angle = THREE.MathUtils.degToRad(CONFIG.snapTurnAngle) * (stickX > 0 ? -1 : 1);
    // Rotation autour de la position de la tête (pas de l'origine du rig)
    const head = new THREE.Vector3();
    this.camera.getWorldPosition(head);
    const pivot = new THREE.Vector3(head.x, this.rig.position.y, head.z);
    this.rig.position.sub(pivot);
    this.rig.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    this.rig.position.add(pivot);
    this.rig.rotateY(angle);
    // Pulse de vignette pour amortir la rotation
    this.vignetteOpacity = Math.max(this.vignetteOpacity, CONFIG.vignetteMaxOpacity);
  }

  _teleport(pressed, controllerObject) {
    if (pressed && controllerObject) {
      this.teleportActive = true;
      // Arc balistique depuis la manette droite
      const origin = new THREE.Vector3();
      const direction = new THREE.Vector3(0, 0, -1);
      controllerObject.getWorldPosition(origin);
      direction.applyQuaternion(controllerObject.getWorldQuaternion(new THREE.Quaternion()));

      const velocity = direction.multiplyScalar(CONFIG.teleportVelocity);
      const points = [];
      let target = null;
      const p = origin.clone();
      const v = velocity.clone();
      const step = 0.05;
      for (let i = 0; i < 32; i++) {
        points.push(p.clone());
        v.y -= CONFIG.teleportGravity * step;
        p.addScaledVector(v, step);
        if (p.y <= 0) {
          // Interpolation du point de chute au niveau du sol
          const prev = points[points.length - 1];
          const t = prev.y / (prev.y - p.y);
          target = prev.clone().lerp(p, t);
          target.y = 0;
          points.push(target.clone());
          break;
        }
      }
      while (points.length < 32) points.push(points[points.length - 1].clone());
      this.teleportLine.geometry.setFromPoints(points);
      this.teleportLine.visible = true;
      this.teleportTarget = target;
      this.teleportMarker.visible = !!target;
      if (target) this.teleportMarker.position.copy(target).setY(0.02);
    } else if (this.teleportActive) {
      // Relâchement : on se téléporte si une cible valide existe
      this.teleportActive = false;
      this.teleportLine.visible = false;
      this.teleportMarker.visible = false;
      if (this.teleportTarget) {
        const head = new THREE.Vector3();
        this.camera.getWorldPosition(head);
        this.rig.position.x += this.teleportTarget.x - head.x;
        this.rig.position.z += this.teleportTarget.z - head.z;
        this.teleportTarget = null;
        this.vignetteOpacity = 1; // fondu de confort après le saut
      }
    }
  }

  _updateVignette(dt, moving) {
    if (!CONFIG.vignetteEnabled) {
      this.vignette.visible = false;
      return;
    }
    const target = moving ? CONFIG.vignetteMaxOpacity : 0;
    const speed = CONFIG.vignetteFadeSpeed * dt;
    this.vignetteOpacity += THREE.MathUtils.clamp(target - this.vignetteOpacity, -speed, speed);
    this.vignette.material.opacity = this.vignetteOpacity;
    this.vignette.visible = this.vignetteOpacity > 0.01;
  }
}
