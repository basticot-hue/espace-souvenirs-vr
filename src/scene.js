import * as THREE from 'three';

// Espace sombre : ciel étoilé lointain, brouillard, nuages vaporeux, sol discret.

function makeCloudTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(120, 140, 180, 0.55)');
  gradient.addColorStop(0.5, 'rgba(90, 110, 150, 0.22)');
  gradient.addColorStop(1, 'rgba(80, 100, 140, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.5)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export const glowTexture = makeGlowTexture();

export function createEnvironment(scene) {
  scene.background = new THREE.Color(0x04060f);
  scene.fog = new THREE.FogExp2(0x04060f, 0.045);

  // Ciel lointain : petites étoiles décoratives fixes (distinctes des étoiles-souvenirs)
  {
    const count = 1200;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const radius = 80 + Math.random() * 40;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = Math.abs(radius * Math.cos(phi)) * 0.6 + 3;
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0x8899bb,
      size: 0.35,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.7,
      fog: false,
      depthWrite: false,
    });
    scene.add(new THREE.Points(geometry, material));
  }

  // Nuages : sprites vaporeux disposés en couronne autour de la zone de balade
  {
    const cloudTexture = makeCloudTexture();
    const group = new THREE.Group();
    for (let i = 0; i < 90; i++) {
      const material = new THREE.SpriteMaterial({
        map: cloudTexture,
        transparent: true,
        opacity: 0.35 + Math.random() * 0.3,
        depthWrite: false,
        color: new THREE.Color().setHSL(0.6, 0.25, 0.18 + Math.random() * 0.12),
      });
      const sprite = new THREE.Sprite(material);
      const angle = Math.random() * Math.PI * 2;
      const radius = 14 + Math.random() * 30;
      sprite.position.set(
        Math.cos(angle) * radius,
        -1.5 + Math.random() * 9,
        Math.sin(angle) * radius
      );
      const scale = 6 + Math.random() * 10;
      sprite.scale.set(scale, scale * 0.55, 1);
      group.add(sprite);
    }
    scene.add(group);
  }

  // Sol : disque sombre à dégradé radial, juste assez visible pour s'ancrer
  {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, '#0c1226');
    gradient.addColorStop(0.7, '#070b18');
    gradient.addColorStop(1, '#04060f');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(canvas);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(120, 48),
      new THREE.MeshBasicMaterial({ map: texture })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.name = 'ground';
    scene.add(ground);
  }

  // Lumière minimale (la plupart des matériaux sont "basic" et n'en dépendent pas)
  scene.add(new THREE.AmbientLight(0x334466, 0.6));
}
