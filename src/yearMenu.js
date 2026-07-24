import * as THREE from 'three';
import { CONFIG } from './config.js';

// Menu de sélection d'année : panneau flottant face à l'utilisateur,
// grille d'années dessinée sur canvas. Ouverture au bouton B (droite) en VR
// ou touche M au clavier ; sélection à la gâchette (VR) ou au clic.

const COLUMNS = 4;
const CELL_W = 220;
const CELL_H = 110;
const HEADER = 90;

export class YearMenu {
  constructor(scene, camera, onSelect) {
    this.scene = scene;
    this.camera = camera;
    this.onSelect = onSelect;
    this.years = [];
    this.currentYear = null;
    this.hovered = -1;
    this.panel = null;
    this.canvas = document.createElement('canvas');
  }

  get isOpen() {
    return this.panel !== null;
  }

  toggle(years, currentYear) {
    if (this.isOpen) this.close();
    else this.open(years, currentYear);
  }

  open(years, currentYear) {
    this.close();
    this.years = years;
    this.currentYear = currentYear;
    this.hovered = -1;

    const rows = Math.ceil(years.length / COLUMNS);
    this.canvas.width = COLUMNS * CELL_W;
    this.canvas.height = HEADER + rows * CELL_H;
    this._draw();

    const texture = new THREE.CanvasTexture(this.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const worldWidth = CONFIG.menuWidth;
    const worldHeight = worldWidth * (this.canvas.height / this.canvas.width);
    this.panel = new THREE.Mesh(
      new THREE.PlaneGeometry(worldWidth, worldHeight),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false })
    );

    // Face à l'utilisateur, à distance de lecture
    const head = this.camera.getWorldPosition(new THREE.Vector3());
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    forward.normalize();
    this.panel.position.copy(head).addScaledVector(forward, CONFIG.menuDistance);
    this.panel.position.y = Math.min(Math.max(head.y, 1.2), 1.8);
    this.panel.lookAt(head.x, this.panel.position.y, head.z);
    this.scene.add(this.panel);
  }

  close() {
    if (!this.panel) return;
    this.panel.material.map.dispose();
    this.panel.material.dispose();
    this.panel.geometry.dispose();
    this.scene.remove(this.panel);
    this.panel = null;
  }

  _draw() {
    const ctx = this.canvas.getContext('2d');
    const { width, height } = this.canvas;
    ctx.clearRect(0, 0, width, height);
    // fond
    ctx.fillStyle = 'rgba(10, 15, 30, 0.94)';
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, 24);
    ctx.fill();
    // titre
    ctx.fillStyle = 'rgba(205, 217, 242, 0.95)';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Choisir une année', width / 2, HEADER / 2 + 4);
    // cellules
    this.years.forEach((year, i) => {
      const col = i % COLUMNS;
      const row = Math.floor(i / COLUMNS);
      const x = col * CELL_W;
      const y = HEADER + row * CELL_H;
      if (i === this.hovered) {
        ctx.fillStyle = 'rgba(120, 160, 230, 0.35)';
        ctx.beginPath();
        ctx.roundRect(x + 10, y + 10, CELL_W - 20, CELL_H - 20, 14);
        ctx.fill();
      }
      ctx.strokeStyle = year === this.currentYear
        ? 'rgba(255, 201, 100, 0.9)' : 'rgba(120, 150, 200, 0.35)';
      ctx.lineWidth = year === this.currentYear ? 5 : 2;
      ctx.beginPath();
      ctx.roundRect(x + 10, y + 10, CELL_W - 20, CELL_H - 20, 14);
      ctx.stroke();
      ctx.fillStyle = year === this.currentYear
        ? 'rgba(255, 201, 100, 0.95)' : 'rgba(220, 230, 250, 0.92)';
      ctx.font = 'bold 48px system-ui, sans-serif';
      ctx.fillText(String(year), x + CELL_W / 2, y + CELL_H / 2 + 4);
    });
    if (this.panel) this.panel.material.map.needsUpdate = true;
  }

  /**
   * Met à jour la cellule survolée à partir d'un rayon.
   * @returns {number} distance du point visé sur le panneau, -1 si hors panneau
   */
  updateHover(raycaster) {
    if (!this.panel) return -1;
    const hits = raycaster.intersectObject(this.panel, false);
    let hovered = -1;
    if (hits.length > 0) {
      const uv = hits[0].uv;
      const px = uv.x * this.canvas.width;
      const py = (1 - uv.y) * this.canvas.height;
      if (py > HEADER) {
        const col = Math.floor(px / CELL_W);
        const row = Math.floor((py - HEADER) / CELL_H);
        const index = row * COLUMNS + col;
        if (index >= 0 && index < this.years.length) hovered = index;
      }
    }
    if (hovered !== this.hovered) {
      this.hovered = hovered;
      this._draw();
    }
    return hits.length > 0 ? hits[0].distance : -1;
  }

  /** Valide la cellule survolée (gâchette / clic). */
  select() {
    if (!this.isOpen || this.hovered < 0) return;
    const year = this.years[this.hovered];
    this.close();
    this.onSelect(year);
  }
}
