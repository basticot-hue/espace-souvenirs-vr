import * as THREE from 'three';
import { CONFIG } from './config.js';

// Panneau billboard affichant un souvenir (photo, vidéo ou son) face à
// l'utilisateur, avec contrôles de lecture pointables et fermeture auto
// (éloignement, regard détourné, ou autre étoile touchée).

const TEST_VIDEO_URL =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';

function formatDate(date) {
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

// Image placeholder procédurale pour les photos de test (bloc 1).
// Au bloc 3, remplacée par le chargement de la vraie image depuis Supabase.
function makePhotoCanvas(memory) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const hue = memory.hue ?? 210;
  const gradient = ctx.createLinearGradient(0, 0, 1024, 768);
  gradient.addColorStop(0, `hsl(${hue}, 45%, 32%)`);
  gradient.addColorStop(1, `hsl(${(hue + 60) % 360}, 50%, 18%)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 768);
  // quelques formes pour donner de la matière
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.arc(
      ((i * 379) % 1024), ((i * 233) % 768),
      40 + ((i * 97) % 120), 0, Math.PI * 2
    );
    ctx.fillStyle = `hsla(${(hue + i * 25) % 360}, 55%, 55%, 0.12)`;
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(memory.title ?? 'Souvenir', 512, 360);
  ctx.font = '42px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(formatDate(memory.taken_at), 512, 430);
  return canvas;
}

// Carte visuelle pour un souvenir sonore
function makeAudioCanvas(memory) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101828';
  ctx.fillRect(0, 0, 1024, 768);
  // pseudo forme d'onde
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
  ctx.font = '40px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText(formatDate(memory.taken_at), 512, 660);
  return canvas;
}

// Petit carillon synthétisé en WAV (aucun fichier ni réseau requis pour le test)
function makeTestChimeUrl() {
  const sampleRate = 22050;
  const duration = 4;
  const total = sampleRate * duration;
  const samples = new Float32Array(total);
  const notes = [523.25, 659.25, 783.99, 1046.5]; // do mi sol do
  notes.forEach((freq, n) => {
    const start = n * 0.6 * sampleRate;
    for (let i = 0; i < sampleRate * 2 && start + i < total; i++) {
      const t = i / sampleRate;
      samples[start + i] += Math.sin(2 * Math.PI * freq * t) * 0.25 * Math.exp(-2.2 * t);
    }
  });
  const buffer = new ArrayBuffer(44 + total * 2);
  const view = new DataView(buffer);
  const writeString = (offset, s) => { for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i)); };
  writeString(0, 'RIFF'); view.setUint32(4, 36 + total * 2, true); writeString(8, 'WAVE');
  writeString(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  writeString(36, 'data'); view.setUint32(40, total * 2, true);
  for (let i = 0; i < total; i++) {
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  }
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

function makeButtonTexture(label) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(30, 42, 66, 0.95)';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 170, 220, 0.8)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(230, 240, 255, 0.95)';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 68);
  return new THREE.CanvasTexture(canvas);
}

export class MemoryPanel {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.group = null;
    this.media = null;        // élément <video> ou <audio> en cours
    this.mediaUrl = null;     // object URL à révoquer
    this.anchor = null;       // position de l'étoile consultée
    this.currentIndex = -1;
    this.gazeAwayTime = 0;
    this.buttons = [];
    this.onClose = null;      // callback(index)
  }

  get isOpen() {
    return this.group !== null;
  }

  /** Ouvre le panneau pour un souvenir ; ferme l'éventuel panneau précédent. */
  open(memory, index, starPosition) {
    this.close();
    this.currentIndex = index;
    this.anchor = starPosition.clone();
    this.gazeAwayTime = 0;

    this.group = new THREE.Group();

    // Fond légèrement plus grand pour la lisibilité
    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(1.12, 0.94),
      new THREE.MeshBasicMaterial({ color: 0x0a0f1e, transparent: true, opacity: 0.92 })
    );
    backing.position.z = -0.01;
    this.group.add(backing);

    // Surface média 4:3
    let texture;
    if (memory.type === 'photo') {
      texture = new THREE.CanvasTexture(makePhotoCanvas(memory));
    } else if (memory.type === 'video') {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.src = TEST_VIDEO_URL;
      video.loop = true;
      video.playsInline = true;
      video.volume = 0.6;
      video.play().catch(() => {});
      this.media = video;
      texture = new THREE.VideoTexture(video);
    } else {
      const audio = document.createElement('audio');
      this.mediaUrl = makeTestChimeUrl();
      audio.src = this.mediaUrl;
      audio.loop = true;
      audio.volume = 0.6;
      audio.play().catch(() => {});
      this.media = audio;
      texture = new THREE.CanvasTexture(makeAudioCanvas(memory));
    }
    texture.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 0.75),
      new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
    );
    screen.position.y = 0.06;
    this.group.add(screen);

    // Bandeau titre + date sous l'écran
    const titleCanvas = document.createElement('canvas');
    titleCanvas.width = 1024;
    titleCanvas.height = 96;
    {
      const ctx = titleCanvas.getContext('2d');
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(memory.title ?? 'Souvenir', 16, 48);
      ctx.fillStyle = 'rgba(170, 195, 235, 0.9)';
      ctx.font = '36px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(formatDate(memory.taken_at), 1008, 48);
    }
    const titleTexture = new THREE.CanvasTexture(titleCanvas);
    const titleBar = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 0.094),
      new THREE.MeshBasicMaterial({ map: titleTexture, transparent: true, toneMapped: false })
    );
    titleBar.position.y = -0.36;
    this.group.add(titleBar);

    // Contrôles de lecture pour vidéo et son
    this.buttons = [];
    if (this.media) {
      const makeButton = (label, x, onClick) => {
        const button = new THREE.Mesh(
          new THREE.PlaneGeometry(0.11, 0.11),
          new THREE.MeshBasicMaterial({ map: makeButtonTexture(label), transparent: true, toneMapped: false })
        );
        button.position.set(x, -0.5, 0);
        button.userData.onClick = onClick;
        button.userData.isPanelButton = true;
        this.group.add(button);
        this.buttons.push(button);
        return button;
      };
      const playButton = makeButton('⏸', 0, () => {
        if (this.media.paused) {
          this.media.play().catch(() => {});
          playButton.material.map = makeButtonTexture('⏸');
        } else {
          this.media.pause();
          playButton.material.map = makeButtonTexture('▶');
        }
        playButton.material.needsUpdate = true;
      });
      makeButton('−', -0.18, () => {
        this.media.volume = Math.max(0, this.media.volume - 0.2);
      });
      makeButton('+', 0.18, () => {
        this.media.volume = Math.min(1, this.media.volume + 0.2);
      });
    }

    // Placement : entre l'utilisateur et l'étoile, à distance de lecture, face à lui
    const head = new THREE.Vector3();
    this.camera.getWorldPosition(head);
    const towardStar = starPosition.clone().sub(head);
    towardStar.y = 0;
    if (towardStar.lengthSq() < 1e-6) towardStar.set(0, 0, -1);
    towardStar.normalize();
    this.group.position.copy(head).addScaledVector(towardStar, CONFIG.panelDistance);
    this.group.position.y = Math.min(Math.max(head.y - 0.05, 1.0), 1.8);
    this.group.lookAt(head.x, this.group.position.y, head.z);

    this.scene.add(this.group);
  }

  /** Objets pointables du panneau (boutons). */
  getInteractiveObjects() {
    return this.buttons;
  }

  close() {
    if (!this.group) return;
    if (this.media) {
      this.media.pause();
      this.media.src = '';
      this.media = null;
    }
    if (this.mediaUrl) {
      URL.revokeObjectURL(this.mediaUrl);
      this.mediaUrl = null;
    }
    this.group.traverse((obj) => {
      if (obj.material?.map) obj.material.map.dispose();
      if (obj.material) obj.material.dispose();
      if (obj.geometry) obj.geometry.dispose();
    });
    this.scene.remove(this.group);
    this.group = null;
    this.buttons = [];
    const closedIndex = this.currentIndex;
    this.currentIndex = -1;
    this.onClose?.(closedIndex);
  }

  update(dt) {
    if (!this.group) return;

    const head = new THREE.Vector3();
    this.camera.getWorldPosition(head);

    // Billboard : le panneau reste face à l'utilisateur (yaw uniquement)
    this.group.lookAt(head.x, this.group.position.y, head.z);

    // Fermeture si on s'éloigne de l'étoile
    const flatDistance = Math.hypot(head.x - this.anchor.x, head.z - this.anchor.z);
    if (flatDistance > CONFIG.panelCloseDistance) {
      this.close();
      return;
    }

    // Fermeture si on regarde ailleurs durablement
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    const toPanel = this.group.position.clone().sub(head).normalize();
    const angle = THREE.MathUtils.radToDeg(forward.angleTo(toPanel));
    if (angle > CONFIG.panelGazeCloseAngle) {
      this.gazeAwayTime += dt;
      if (this.gazeAwayTime > CONFIG.panelGazeCloseDelay) {
        this.close();
      }
    } else {
      this.gazeAwayTime = 0;
    }
  }
}
