import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mediaUrl } from './media.js';

// Orbes-souvenirs d'un monde-année : regroupées largement par mois, réparties
// de façon organique, tailles variées. À l'approche : léger grossissement +
// aperçu du souvenir à l'intérieur (image / vidéo muette / son tout doux).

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
    // Zone du mois : autour d'un arc janvier→décembre, avec du jeu organique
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
  constructor(memory, position, radius) {
    this.memory = memory;
    this.position = position;
    this.radius = radius;
    this.group = new THREE.Group();
    this.group.position.copy(position);
    this.baseScale = 1;
    this.targetScale = 1;
    this.previewVideo = null;
    this.previewAudioHandle = null;
    this.photoTexture = null;
    this.near = false;

    const color = memory.visited ? CONFIG.starColorVisited : CONFIG.starColorUnvisited;

    // Coquille translucide
    this.shell = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 24, 16),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.group.add(this.shell);

    // Halo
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

    // Aperçu à l'intérieur (invisible tant qu'on n'est pas proche)
    const previewSize = radius * 1.5;
    this.preview = new THREE.Mesh(
      new THREE.PlaneGeometry(previewSize, previewSize * 0.75),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        toneMapped: false,
        depthWrite: false,
      })
    );
    this.preview.visible = false;
    this.group.add(this.preview);

    // Sphère de saisie invisible un peu plus large.
    // DoubleSide : le rayon touche aussi depuis l'intérieur de l'orbe.
    this.hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(radius * 1.6, CONFIG.starHitRadius), 8, 6),
      new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
    );
    this.hitSphere.userData.orb = this;
    this.group.add(this.hitSphere);
  }

  setVisited() {
    this.memory.visited = true;
    this.shell.material.color.set(CONFIG.starColorVisited);
    this.glow.material.color.set(CONFIG.starColorVisited);
  }

  _ensurePreviewContent(audioManager) {
    const { memory } = this;
    if (memory.type === 'photo') {
      if (!this.photoTexture) {
        this.photoTexture = new THREE.TextureLoader().load(mediaUrl(memory.url), (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
        });
        this.preview.material.map = this.photoTexture;
        this.preview.material.needsUpdate = true;
      }
    } else if (memory.type === 'video') {
      if (!this.previewVideo) {
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.src = mediaUrl(memory.url);
        video.loop = true;
        video.muted = true;           // aperçu muet : autoplay toujours autorisé
        video.playsInline = true;
        video.play().catch(() => {});
        this.previewVideo = video;
        const texture = new THREE.VideoTexture(video);
        texture.colorSpace = THREE.SRGBColorSpace;
        this.preview.material.map = texture;
        this.preview.material.needsUpdate = true;
      }
    } else {
      if (!this.preview.material.map) {
        this.preview.material.map = audioIconTexture;
        this.preview.material.needsUpdate = true;
      }
      if (!this.previewAudioHandle) {
        // Le son commence tout doucement dès qu'on s'approche
        this.previewAudioHandle = audioManager.playLoop(mediaUrl(memory.url), CONFIG.audioPreviewGain);
      }
    }
  }

  _releasePreviewContent() {
    if (this.previewVideo) {
      this.previewVideo.pause();
      this.previewVideo.src = '';
      this.preview.material.map?.dispose();
      this.preview.material.map = null;
      this.previewVideo = null;
    }
    if (this.previewAudioHandle) {
      this.previewAudioHandle.stop();
      this.previewAudioHandle = null;
    }
  }

  update(dt, headPosition, camera, audioManager, holdingThis) {
    const distance = headPosition.distanceTo(this.position);
    const near = distance < CONFIG.previewDistance;

    if (near && !this.near) this._ensurePreviewContent(audioManager);
    if (!near && this.near) this._releasePreviewContent();
    this.near = near;

    // Grossissement doux à l'approche (plus marqué si saisie en cours)
    this.targetScale = holdingThis ? 1.45 : near ? 1.22 : 1;
    const current = this.group.scale.x;
    const next = current + (this.targetScale - current) * Math.min(1, dt * 6);
    this.group.scale.setScalar(next);

    // Aperçu : fondu + billboard vers l'utilisateur
    // (masqué pendant la saisie : l'écran de lecture prend le relais)
    const targetOpacity = near && !holdingThis ? 0.95 : 0;
    const opacity = this.preview.material.opacity;
    this.preview.material.opacity = opacity + (targetOpacity - opacity) * Math.min(1, dt * 5);
    this.preview.visible = this.preview.material.opacity > 0.02;
    if (this.preview.visible) {
      this.preview.lookAt(camera.getWorldPosition(new THREE.Vector3()));
      // La coquille s'efface un peu pour laisser voir l'aperçu
      this.shell.material.opacity = 0.1;
    } else {
      this.shell.material.opacity = 0.22;
    }

    // Volume de l'aperçu audio proportionnel à la proximité ; coupé pendant
    // la saisie (la lecture pleine prend le relais)
    if (this.previewAudioHandle) {
      const closeness = 1 - Math.min(1, distance / CONFIG.previewDistance);
      this.previewAudioHandle.setGain(holdingThis ? 0 : CONFIG.audioPreviewGain * closeness);
    }
  }

  dispose() {
    this._releasePreviewContent();
    this.photoTexture?.dispose();
    this.group.traverse((obj) => {
      obj.geometry?.dispose();
      if (obj.material && obj !== this.preview) obj.material.dispose?.();
    });
    this.preview.material.dispose();
  }
}

export class OrbField {
  constructor(memories, positions, audioManager) {
    this.group = new THREE.Group();
    this.audioManager = audioManager;
    this.orbs = [];
    const rand = mulberry32(99);
    memories.forEach((memory, i) => {
      const radius = CONFIG.orbRadiusMin + rand() * (CONFIG.orbRadiusMax - CONFIG.orbRadiusMin);
      const orb = new Orb(memory, positions[i], radius);
      this.orbs.push(orb);
      this.group.add(orb.group);
    });
    this.hitObjects = this.orbs.map((o) => o.hitSphere);
  }

  /** Orbe la plus proche d'un point (saisie à la main), dans le rayon donné. */
  findNearPoint(point, maxDistance) {
    let best = null;
    let bestDistance = maxDistance;
    for (const orb of this.orbs) {
      const d = point.distanceTo(orb.position) - orb.radius;
      if (d < bestDistance) {
        bestDistance = d;
        best = orb;
      }
    }
    return best;
  }

  /** Orbe visée par un rayon (manettes / mode desktop). */
  pick(raycaster) {
    const hits = raycaster.intersectObjects(this.hitObjects, false);
    if (hits.length === 0) return null;
    if (hits[0].distance > CONFIG.selectMaxDistance) return null;
    return hits[0].object.userData.orb;
  }

  update(dt, headPosition, camera, heldOrb) {
    for (const orb of this.orbs) {
      orb.update(dt, headPosition, camera, this.audioManager, orb === heldOrb);
    }
  }

  dispose() {
    for (const orb of this.orbs) orb.dispose();
  }
}
