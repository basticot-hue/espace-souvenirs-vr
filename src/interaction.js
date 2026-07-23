import * as THREE from 'three';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { CONFIG } from './config.js';

// Saisie des orbes, mains d'abord : pincer (index + pouce) près d'une orbe la
// saisit ; les manettes restent un repli silencieux (gâchette = pincement),
// le navigateur bascule seul entre mains et manettes selon le suivi.
// Les événements selectstart/selectend WebXR couvrent les deux cas.

export class Interaction {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {THREE.Group} rig
   * @param {OrbField} orbField
   * @param {(orb) => void} onGrabStart
   * @param {() => void} onGrabEnd
   */
  constructor(renderer, rig, orbField, onGrabStart, onGrabEnd) {
    this.orbField = orbField;
    this.onGrabStart = onGrabStart;
    this.onGrabEnd = onGrabEnd;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = CONFIG.selectMaxDistance;
    this.controllers = [];
    this.holder = null; // contrôleur/main qui tient l'orbe en cours

    const handFactory = new XRHandModelFactory();

    for (let i = 0; i < 2; i++) {
      const controller = renderer.xr.getController(i);
      rig.add(controller);

      // Rayon + curseur : uniquement pour les manettes (pas pour les mains)
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0, -1),
        ]),
        new THREE.LineBasicMaterial({ color: 0x8899cc, transparent: true, opacity: 0.5 })
      );
      line.scale.z = 5;
      controller.add(line);
      const cursor = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })
      );
      cursor.visible = false;
      controller.add(cursor);

      const grip = renderer.xr.getControllerGrip(i);
      rig.add(grip);
      const handle = new THREE.Mesh(
        new THREE.ConeGeometry(0.02, 0.08, 12),
        new THREE.MeshBasicMaterial({ color: 0x3a4a6a })
      );
      handle.rotation.x = -Math.PI / 2;
      grip.add(handle);

      // Mains suivies (le modèle ne s'affiche que quand le suivi est actif)
      const hand = renderer.xr.getHand(i);
      hand.add(handFactory.createHandModel(hand, 'mesh'));
      rig.add(hand);

      controller.addEventListener('connected', (event) => {
        controller.userData.isHand = !!event.data?.hand;
        controller.userData.handedness = event.data?.handedness;
        const showRay = !controller.userData.isHand;
        line.visible = showRay;
        handle.visible = showRay;
      });
      controller.addEventListener('disconnected', () => {
        controller.userData.isHand = false;
        controller.userData.handedness = undefined;
      });

      const entry = { controller, hand, line, cursor };
      controller.addEventListener('selectstart', () => this._onSelectStart(entry));
      controller.addEventListener('selectend', () => this._onSelectEnd(entry));
      this.controllers.push(entry);
    }
  }

  /** Point de saisie : bout de l'index pour une main, position de la manette sinon. */
  _grabPoint(entry) {
    const point = new THREE.Vector3();
    const tip = entry.hand?.joints?.['index-finger-tip'];
    if (entry.controller.userData.isHand && tip) {
      tip.getWorldPosition(point);
    } else {
      entry.controller.getWorldPosition(point);
    }
    return point;
  }

  _setRayFromController(controller) {
    const origin = new THREE.Vector3();
    const direction = new THREE.Vector3(0, 0, -1);
    controller.getWorldPosition(origin);
    direction.applyQuaternion(controller.getWorldQuaternion(new THREE.Quaternion()));
    this.raycaster.set(origin, direction);
  }

  _onSelectStart(entry) {
    // 1. Saisie au contact : une orbe à portée du point de pincement
    let orb = this.orbField.findNearPoint(this._grabPoint(entry), CONFIG.grabDistance);
    // 2. Sinon, visée au rayon (manettes surtout)
    if (!orb) {
      this._setRayFromController(entry.controller);
      orb = this.orbField.pick(this.raycaster);
    }
    if (orb) {
      this.holder = entry;
      this.onGrabStart(orb);
    }
  }

  _onSelectEnd(entry) {
    if (this.holder === entry) {
      this.holder = null;
      this.onGrabEnd();
    }
  }

  /** Feedback de visée des manettes (rayon raccourci + curseur sur l'orbe). */
  update() {
    for (const entry of this.controllers) {
      const { controller, line, cursor } = entry;
      if (!controller.visible || controller.userData.isHand) {
        cursor.visible = false;
        continue;
      }
      this._setRayFromController(controller);
      const hits = this.raycaster.intersectObjects(this.orbField.hitObjects, false);
      if (hits.length > 0 && hits[0].distance <= CONFIG.selectMaxDistance) {
        line.scale.z = hits[0].distance;
        cursor.visible = true;
        cursor.position.set(0, 0, -hits[0].distance);
      } else {
        line.scale.z = 5;
        cursor.visible = false;
      }
    }
  }
}
