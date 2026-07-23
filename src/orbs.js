import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mediaUrl } from './media.js';

// Orbes-souvenirs : taille "objet tenu en main", regroupées largement par mois.
// L'aperçu (photo / vidéo muette / son doux) ne s'affiche que pendant qu'une
// orbe est agrippée (grip). Une orbe lancée vers le ciel devient un grand
// écran ; une orbe relâchée sans lancer franc revient à sa place.

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function makeAudioIconTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(16, 24, 40, 0.85)';
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(200, 220, 255, 0.95)';
  ctx.font = 'bold 120px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♪', 128, 136);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Positionne les souvenirs d'une année : zones par mois disposées en arc
 * organique autour du centre du monde, orbes dispersées dans chaque zone.
 */
export function layoutYearMemories(memories, seed = 7) {
  const rand = mulberry32(seed);
  const byMonth = new Map();
  memories.forEach((memory, index) => {
    const month = memory.taken_at.getMonth();
    if (!byMonth.has(month)) byMonth.set(month, []);
    byMonth.get(month).push(index);
  });

  const positions = new Array(memories.length);
  const months = [...byMonth.keys()].sort((a, b) => a - b);
  for (const month of months) {
    const t = month / 11;
    const angle = -Math.PI * 0.75 + t * Math.PI * 1.5 + (rand() - 0.5) * 0.25;
    const radius = 5.5 + Math.sin(month * 2.1) * 1.6 + rand() * 2.5;
    const centerX = Math.cos(angle) * radius;
    const centerZ = Math.sin(angle) * radius;
    for (const index of byMonth.get(month)) {
      const spreadAngle = rand() * Math.PI * 2;
      const spread = Math.sqrt(rand()) * CONFIG.monthZoneSpread;
      positions[index] = new THREE.Vector3(
        centerX + Math.cos(spreadAngle) * spread,
        CONFIG.starHeightMin + rand() * (CONFIG.starHeightMax - CONFIG.starHeightMin),
        centerZ + Math.sin(spreadAngle) * spread
      );
    }
  }
  return positions;
}

const glowTexture = makeGlowTexture();
const audioIconTexture = makeAudioIconTexture();

class Orb {
  constructor(memory, homePosition, radius, audioManager, scene) {
    this.memory = memory;
    this.homePosition = homePosition.clone();
    this.radius = radius;
    this.audioManager = audioManager;
    this.scene = scene;
    this.state = 'home'; // home | held | flying | returning | inSky
    this.velocity = new THREE.Vector3();
    this.onApex = null;
    this.previewVideo = null;
    this.previewAudioHandle = null;
    this.photoTexture = null;
    this.grabbableHint = false;

    this.group = new THREE.Group();
    this.group.position.copy(homePosition);

    const color = memory.visited ? CONFIG.starColorVisited : CONFIG.starColorUnvisited;

    this.shell = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 20, 14),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.group.add(this.shell);

    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture,
      color,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    this.glow.scale.setScalar(radius * 5);
    this.group.add(this.glow);

    // Aperçu flottant au-dessus de la main pendant la tenue
    this.preview = new THREE.Mesh(
      new THREE.PlaneGeometry(CONFIG.heldPreviewWidth, CONFIG.heldPreviewWidth * 0.75),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        toneMapped: false,
        depthWrite: false,
      })
    );
    this.preview.position.y = radius + CONFIG.heldPreviewWidth * 0.5;
    this.preview.visible = false;
    this.group.add(this.preview);
  }

  // --- Aperçu (uniquement pendant la tenue) ---

  startPreview() {
    const { memory } = this;
    if (memory.type === 'photo') {
      if (!this.photoTexture) {
        this.photoTexture = new THREE.TextureLoader().load(mediaUrl(memory.url), (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
        });
      }
      this.preview.material.map = this.photoTexture;
    } else if (memory.type === 'video') {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.src = mediaUrl(memory.url);
      video.loop = true;
      video.muted = true; // aperçu muet : autoplay toujours autorisé
      video.playsInline = true;
      video.play().catch(() => {});
      this.previewVideo = video;
      const texture = new THREE.VideoTexture(video);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.preview.material.map = texture;
    } else {
      this.preview.material.map = audioIconTexture;
      this.previewAudioHandle = this.audioManager.playLoop(
        mediaUrl(this.memory.url), CONFIG.audioPreviewGain
      );
    }
    this.preview.material.needsUpdate = true;
    this.preview.visible = true;
  }

  stopPreview() {
    if (this.previewVideo) {
      this.previewVideo.pause();
      this.previewVideo.src = '';
      this.preview.material.map?.dispose();
      this.previewVideo = null;
    }
    if (this.previewAudioHandle) {
      this.previewAudioHandle.stop();
      this.previewAudioHandle = null;
    }
    this.preview.material.map = null;
    this.preview.material.opacity = 0;
    this.preview.visible = false;
  }

  // --- Cycle de vie de la saisie ---

  /** Attache l'orbe à la main (l'objet grip de la manette). */
  grabBy(gripObject) {
    this.state = 'held';
    this.setVisited();
    gripObject.attach(this.group);
    this.startPreview();
  }

  /** Relâchée avec un lancer franc : arc montant puis transformation (onApex). */
  launch(velocity, onApex) {
    this.scene.attach(this.group);
    this.state = 'flying';
    this.velocity.copy(velocity);
    this.onApex = onApex;
    this.stopPreview();
  }

  /** Relâchée sans lancer franc : elle revient doucement à sa place. */
  returnHome() {
    this.scene.attach(this.group);
    this.state = 'returning';
    this.stopPreview();
  }

  /** Cachée pendant que son souvenir est à l'écran ciel. */
  hideInSky() {
    this.state = 'inSky';
    this.group.visible = false;
    this.group.position.copy(this.homePosition);
  }

  /** L'écran ciel a été remplacé : l'orbe réapparaît chez elle. */
  reappear() {
    if (this.state !== 'inSky') return;
    this.state = 'home';
    this.group.visible = true;
    this.group.scale.setScalar(0.01);
  }

  setVisited() {
    this.memory.visited = true;
    this.shell.material.color.set(CONFIG.starColorVisited);
    this.glow.material.color.set(CONFIG.starColorVisited);
  }

  worldPosition(target = new THREE.Vector3()) {
    return this.group.getWorldPosition(target);
  }

  update(dt, camera) {
    // Échelle : léger surlignage quand une main est à portée, normale sinon
    const targetScale =
      this.state === 'held' ? 1.15 : this.grabbableHint && this.state === 'home' ? 1.25 : 1;
    const s = this.group.scale.x + (targetScale - this.group.scale.x) * Math.min(1, dt * 8);
    this.group.scale.setScalar(s);

    if (this.state === 'held') {
      const opacity = this.preview.material.opacity;
      this.preview.material.opacity = opacity + (0.97 - opacity) * Math.min(1, dt * 6);
      // billboard de l'aperçu vers la tête (lookAt attend des coordonnées monde)
      this.preview.lookAt(camera.getWorldPosition(new THREE.Vector3()));
    } else if (this.state === 'flying') {
      this.velocity.y -= CONFIG.throwGravity * dt;
      this.group.position.addScaledVector(this.velocity, dt);
      this.group.rotation.y += dt * 4;
      if (this.velocity.y <= 0) {
        // Apex : le souvenir part à l'écran ciel
        const apex = this.group.position.clone();
        this.onApex?.(this, apex);
        this.onApex = null;
        this.hideInSky();
      }
    } else if (this.state === 'returning') {
      const toHome = this.homePosition.clone().sub(this.group.position);
      const step = Math.min(1, dt * 3);
      if (toHome.length() < 0.03) {
        this.group.position.copy(this.homePosition);
        this.state = 'home';
      } else {
        this.group.position.addScaledVector(toHome, step);
      }
    }
  }

  dispose() {
    this.stopPreview();
    this.photoTexture?.dispose();
    this.group.traverse((obj) => {
      obj.geometry?.dispose();
      obj.material?.dispose?.();
    });
  }
}

export class OrbField {
  constructor(memories, positions, audioManager, scene) {
    this.group = new THREE.Group();
    this.orbs = [];
    const rand = mulberry32(99);
    memories.forEach((memory, i) => {
      const radius = CONFIG.orbRadiusMin + rand() * (CONFIG.orbRadiusMax - CONFIG.orbRadiusMin);
      const orb = new Orb(memory, positions[i], radius, audioManager, scene);
      this.orbs.push(orb);
      this.group.add(orb.group);
    });
  }

  /** Orbe "chez elle" la plus proche d'un point (saisie au grip). */
  findNearPoint(point, maxDistance) {
    let best = null;
    let bestDistance = maxDistance;
    for (const orb of this.orbs) {
      if (orb.state !== 'home' && orb.state !== 'returning') continue;
      const d = point.distanceTo(orb.worldPosition()) - orb.radius;
      if (d < bestDistance) {
        bestDistance = d;
        best = orb;
      }
    }
    return best;
  }

  /**
   * @param {THREE.Vector3[]} handPoints — positions monde des mains, pour le
   *   surlignage des orbes à portée de saisie
   */
  update(dt, camera, handPoints = []) {
    for (const orb of this.orbs) {
      orb.grabbableHint = handPoints.some(
        (p) => p.distanceTo(orb.worldPosition()) - orb.radius < CONFIG.grabDistance
      );
      orb.update(dt, camera);
    }
  }

  dispose() {
    for (const orb of this.orbs) orb.dispose();
  }
}
