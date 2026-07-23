import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mediaUrl } from './media.js';

// Lecture immersive d'un souvenir saisi : grand écran billboard face à
// l'utilisateur, pleine qualité et plein volume, aucun contrôle manuel.
// Se ferme quand l'orbe est relâchée, qu'on s'éloigne, ou qu'une autre
// orbe est saisie (géré par l'appelant via close/open).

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

export class Playback {
  constructor(scene, camera, audioManager) {
    this.scene = scene;
    this.camera = camera;
    this.audioManager = audioManager;
    this.group = null;
    this.video = null;
    this.audioHandle = null;
    this.anchor = null;
    this.opacity = 0;
    this.materials = [];
  }

  get isOpen() {
    return this.group !== null;
  }

  open(memory, orbPosition) {
    this.close();
    this.anchor = orbPosition.clone();
    this.group = new THREE.Group();
    this.opacity = 0;
    this.materials = [];

    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(1.34, 1.1),
      new THREE.MeshBasicMaterial({ color: 0x0a0f1e, transparent: true, opacity: 0 })
    );
    backing.position.z = -0.01;
    this.group.add(backing);
    this.materials.push([backing.material, 0.92]);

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
      new THREE.PlaneGeometry(1.2, 0.9),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, toneMapped: false })
    );
    screen.position.y = 0.05;
    this.group.add(screen);
    this.materials.push([screen.material, 1]);

    // Bandeau titre + date (information, pas une interface)
    const titleCanvas = document.createElement('canvas');
    titleCanvas.width = 1024;
    titleCanvas.height = 80;
    const ctx = titleCanvas.getContext('2d');
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(memory.title ?? 'Souvenir', 12, 40);
    ctx.fillStyle = 'rgba(170, 195, 235, 0.9)';
    ctx.font = '34px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatDate(memory.taken_at), 1012, 40);
    const titleTexture = new THREE.CanvasTexture(titleCanvas);
    titleTexture.colorSpace = THREE.SRGBColorSpace;
    const titleBar = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 0.094),
      new THREE.MeshBasicMaterial({ map: titleTexture, transparent: true, opacity: 0, toneMapped: false })
    );
    titleBar.position.y = -0.46;
    this.group.add(titleBar);
    this.materials.push([titleBar.material, 1]);

    // Face à l'utilisateur, à distance de lecture
    const head = new THREE.Vector3();
    this.camera.getWorldPosition(head);
    const toward = orbPosition.clone().sub(head);
    toward.y = 0;
    if (toward.lengthSq() < 1e-6) toward.set(0, 0, -1);
    toward.normalize();
    this.group.position.copy(head).addScaledVector(toward, CONFIG.panelDistance);
    this.group.position.y = Math.min(Math.max(head.y - 0.05, 1.0), 1.8);
    this.group.lookAt(head.x, this.group.position.y, head.z);
    this.scene.add(this.group);
  }

  close() {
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
    this.materials = [];
  }

  /** @returns {boolean} true si la lecture a été fermée pour cause d'éloignement */
  update(dt) {
    if (!this.group) return false;

    // Fondu d'apparition
    this.opacity = Math.min(1, this.opacity + dt * 4);
    for (const [material, max] of this.materials) {
      material.opacity = this.opacity * max;
    }

    const head = new THREE.Vector3();
    this.camera.getWorldPosition(head);
    this.group.lookAt(head.x, this.group.position.y, head.z);

    const flatDistance = Math.hypot(head.x - this.anchor.x, head.z - this.anchor.z);
    if (flatDistance > CONFIG.panelCloseDistance) {
      this.close();
      return true;
    }
    return false;
  }
}
