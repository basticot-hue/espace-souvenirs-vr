import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createWorld } from './world.js';
import { biomeForYear } from './biomes.js';
import { OrbField, layoutYearMemories } from './orbs.js';

// Gère le monde-année courant : un seul monde instancié à la fois.
// - Marcher jusqu'au bord : transition (fondu) vers l'année suivante (côté
//   décembre) ou précédente (côté janvier).
// - jumpTo(year) : saut direct depuis le menu.

export class WorldManager {
  /**
   * @param {(year: number) => void} onYearChanged — MAJ du HUD, etc.
   * @param {() => void} onBeforeSwitch — relâcher l'orbe tenue, fermer l'écran ciel
   */
  constructor(scene, camera, rig, memories, audioManager, onYearChanged, onBeforeSwitch) {
    this.scene = scene;
    this.camera = camera;
    this.rig = rig;
    this.audioManager = audioManager;
    this.onYearChanged = onYearChanged;
    this.onBeforeSwitch = onBeforeSwitch;

    this.byYear = new Map();
    for (const memory of memories) {
      const year = memory.taken_at.getFullYear();
      if (!this.byYear.has(year)) this.byYear.set(year, []);
      this.byYear.get(year).push(memory);
    }
    this.years = [...this.byYear.keys()].sort((a, b) => a - b);

    this.world = null;
    this.orbField = null;
    this.currentYear = null;
    this.transitioning = false;

    // Voile de fondu attaché à la caméra (confort pendant les transitions)
    this.fade = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 16, 8),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0,
        depthTest: false,
        toneMapped: false,
      })
    );
    this.fade.renderOrder = 2000;
    this.fade.visible = false;
    camera.add(this.fade);
  }

  /** Instancie le monde d'une année (sans transition — usage interne + départ). */
  loadYear(year, entrySide = null) {
    if (this.world) {
      this.world.dispose();
      this.scene.remove(this.orbField.group);
      this.orbField.dispose();
    }
    this.currentYear = year;
    this.currentBiome = biomeForYear(year);
    const yearMemories = this.byYear.get(year) ?? [];
    this.world = createWorld(this.scene, this.currentBiome, year);
    const positions = layoutYearMemories(yearMemories, year);
    this.orbField = new OrbField(yearMemories, positions, this.audioManager, this.scene);
    this.scene.add(this.orbField.group);

    // Position d'entrée : côté janvier si on arrive du passé, côté décembre
    // si on arrive du futur, sinon près du centre
    let position;
    if (entrySide === 'january') {
      const a = -Math.PI * 0.75;
      position = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(CONFIG.worldEntryRadius);
    } else if (entrySide === 'december') {
      const a = Math.PI * 0.75;
      position = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(CONFIG.worldEntryRadius);
    } else {
      position = new THREE.Vector3(0, 0, 2.5);
    }
    this.rig.position.copy(position);
    this.rig.rotation.set(0, Math.atan2(position.x, position.z), 0); // face au centre

    this.onYearChanged?.(year);
  }

  /** Transition en fondu vers une année (menu ou bord de monde). */
  async switchTo(year, entrySide) {
    if (this.transitioning || year === this.currentYear) return;
    if (!this.byYear.has(year)) return;
    this.transitioning = true;
    this.onBeforeSwitch?.();

    await this._fadeTo(1, CONFIG.worldFadeDuration);
    this.loadYear(year, entrySide);
    await this._fadeTo(0, CONFIG.worldFadeDuration);
    this.transitioning = false;
  }

  jumpTo(year) {
    this.switchTo(year, null);
  }

  _fadeTo(target, duration) {
    this.fade.visible = true;
    const start = this.fade.material.opacity;
    const t0 = performance.now();
    return new Promise((resolve) => {
      const step = () => {
        const t = Math.min(1, (performance.now() - t0) / (duration * 1000));
        this.fade.material.opacity = start + (target - start) * t;
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          this.fade.visible = target > 0;
          resolve();
        }
      };
      step();
    });
  }

  /** À appeler chaque frame : détecte la sortie au bord du monde. */
  update(headPosition) {
    if (this.transitioning) return;
    const distance = Math.hypot(headPosition.x, headPosition.z);
    if (distance < CONFIG.worldEdgeRadius) return;

    // De quel côté sort-on ? Projection sur l'arc des mois :
    // t proche de 1 (côté décembre) → année suivante ; côté janvier → précédente
    const angle = Math.atan2(headPosition.z, headPosition.x);
    const t = (angle + Math.PI * 0.75) / (Math.PI * 1.5);
    // t<0 : zone arrière côté janvier ; t>1 : zone arrière côté décembre
    const towardNext = t > 1 || (t >= 0.5 && t <= 1);
    const index = this.years.indexOf(this.currentYear);
    if (towardNext) {
      if (index < this.years.length - 1) {
        this.switchTo(this.years[index + 1], 'january');
      }
    } else if (index > 0) {
      this.switchTo(this.years[index - 1], 'december');
    }
  }
}
