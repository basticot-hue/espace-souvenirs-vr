import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mediaUrl } from './media.js';

// Grand écran fixe dans le ciel, créé quand un souvenir est lancé.
// Diffuse la photo/vidéo/son en pleine qualité, volume constant (ambiant).
// Persiste jusqu'à ce qu'un nouveau souvenir lancé le remplace.

function formatDate(date) {
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

function makeAudioVisualCanvas(memory) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101828';
  ctx.fillRect(0, 0, 1024, 768);
  ctx.strokeStyle = 'rgba(130, 180, 255, 0.8)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let x = 60; x < 964; x += 14) {
    const amplitude = 40 + 130 * Math.abs(Math.sin(x * 0.045)) * Math.abs(Math.sin(x * 0.011));
    ctx.moveTo(x, 384 - amplitude);
    ctx.lineTo(x, 384 + amplitude);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 60px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`♪ ${memory.title ?? 'Souvenir sonore'}`, 512, 160);
  return canvas;
}

export class SkyScreen {
  constructor(scene, camera, audioManager) {
    this.scene = scene;
    this.camera = camera;
    this.audioManager = audioManager;
    this.group = null;
    this.video = null;
    this.audioHandle = null;
    this.sourceOrb = null;   // l'orbe dont le souvenir est affiché
    this.progress = 0;       // animation d'apparition depuis l'apex du lancer
    this.fromPosition = null;
    this.targetPosition = null;
  }

  /**
   * Affiche le souvenir à l'écran ciel (remplace l'écran précédent).
   * @param {Orb} orb — l'orbe lancée
   * @param {THREE.Vector3} apexPosition — sommet de la trajectoire du lancer
   */
  showFrom(orb, apexPosition) {
    // L'écran précédent disparaît, son orbe revient dans le monde
    const previousOrb = this.sourceOrb;
    this.clear();
    previousOrb?.reappear();
    this.sourceOrb = orb;

    const memory = orb.memory;
    this.group = new THREE.Group();

    const width = CONFIG.skyScreenWidth;
    const height = width * 0.75;

    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 1.08, height * 1.16),
      new THREE.MeshBasicMaterial({
        color: 0x0a0f1e,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        fog: false,
      })
    );
    backing.position.z = -0.1;
    this.group.add(backing);

    const url = mediaUrl(memory.url);
    let texture;
    if (memory.type === 'photo') {
      texture = new THREE.TextureLoader().load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
      });
    } else if (memory.type === 'video') {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.src = url;
      video.loop = true;
      video.playsInline = true;
      video.volume = 1;
      video.play().catch(() => {
        video.muted = true;
        video.play().catch(() => {});
      });
      this.video = video;
      texture = new THREE.VideoTexture(video);
      texture.colorSpace = THREE.SRGBColorSpace;
    } else {
      texture = new THREE.CanvasTexture(makeAudioVisualCanvas(memory));
      texture.colorSpace = THREE.SRGBColorSpace;
      this.audioHandle = this.audioManager.playLoop(url, CONFIG.audioFullGain);
    }

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, fog: false })
    );
    this.group.add(screen);

    // Bandeau titre + date sous l'écran
    const titleCanvas = document.createElement('canvas');
    titleCanvas.width = 1024;
    titleCanvas.height = 80;
    const ctx = titleCanvas.getContext('2d');
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(memory.title ?? 'Souvenir', 12, 40);
    ctx.fillStyle = 'rgba(170, 195, 235, 0.9)';
    ctx.font = '36px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatDate(memory.taken_at), 1012, 40);
    const titleTexture = new THREE.CanvasTexture(titleCanvas);
    titleTexture.colorSpace = THREE.SRGBColorSpace;
    const titleBar = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width * 0.078),
      new THREE.MeshBasicMaterial({ map: titleTexture, transparent: true, toneMapped: false, fog: false })
    );
    titleBar.position.y = -(height / 2) - width * 0.055;
    this.group.add(titleBar);

    // Position cible : dans le ciel, dans la direction du lancer vue du joueur
    const head = this.camera.getWorldPosition(new THREE.Vector3());
    const direction = apexPosition.clone().sub(head);
    direction.y = 0;
    if (direction.lengthSq() < 1e-6) {
      this.camera.getWorldDirection(direction);
      direction.y = 0;
    }
    direction.normalize();
    this.targetPosition = new THREE.Vector3(
      head.x + direction.x * CONFIG.skyScreenDistance,
      CONFIG.skyScreenHeight,
      head.z + direction.z * CONFIG.skyScreenDistance
    );
    this.fromPosition = apexPosition.clone();
    this.progress = 0;

    this.group.position.copy(this.fromPosition);
    this.group.scale.setScalar(0.02);
    this.group.lookAt(head.x, head.y, head.z);
    this.scene.add(this.group);
  }

  clear() {
    if (!this.group) return;
    if (this.video) {
      this.video.pause();
      this.video.src = '';
      this.video = null;
    }
    if (this.audioHandle) {
      this.audioHandle.stop();
      this.audioHandle = null;
    }
    this.group.traverse((obj) => {
      obj.material?.map?.dispose();
      obj.material?.dispose();
      obj.geometry?.dispose();
    });
    this.scene.remove(this.group);
    this.group = null;
    this.sourceOrb = null;
  }

  update(dt) {
    if (!this.group) return;
    // Montée depuis l'apex du lancer vers sa place dans le ciel, en grandissant
    if (this.progress < 1) {
      this.progress = Math.min(1, this.progress + dt / CONFIG.skyScreenRiseDuration);
      const ease = 1 - Math.pow(1 - this.progress, 3);
      this.group.position.lerpVectors(this.fromPosition, this.targetPosition, ease);
      this.group.scale.setScalar(Math.max(0.02, ease));
      const head = this.camera.getWorldPosition(new THREE.Vector3());
      this.group.lookAt(head.x, head.y, head.z);
      // une fois en place, l'écran est FIXE (il ne suit plus le joueur)
    }
  }
}
