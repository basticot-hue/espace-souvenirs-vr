import * as THREE from 'three';

// Monde-année low-poly stylisé : ciel en dégradé, terrain vallonné en flat
// shading, formations rocheuses, arbres stylisés, nuages et particules.
// La palette est paramétrable pour varier l'ambiance d'une année à l'autre.

export const WARM_PALETTE = {
  skyTop: 0x2b1b54,      // violet profond
  skyMid: 0xb44a72,      // rose
  skyBottom: 0xff9d5c,   // orange chaud
  fog: 0xc2688a,
  terrainLow: 0x35204f,  // purple sombre
  terrainHigh: 0xc96a45, // orange terre
  rock: 0x55306b,
  rockEmissive: 0x2a1640,
  tree: 0x1f6e5c,
  trunk: 0x4a3040,
  particles: 0xffd9a0,
  sun: 0xffb36b,
  hemiSky: 0xff9d5c,
  hemiGround: 0x35204f,
};

// Ambiances alternatives — assignées aux années en rotation
const COLD_PALETTE = {
  skyTop: 0x0d1b3d, skyMid: 0x3d5a8c, skyBottom: 0xcfe0f0,
  fog: 0x8ca6c4, terrainLow: 0x1d2b4a, terrainHigh: 0xb8cce0,
  rock: 0x3a4a6b, rockEmissive: 0x141d33, tree: 0x1d4a44, trunk: 0x2e3a52,
  particles: 0xd9ecff, sun: 0xcfe0f0, hemiSky: 0x9db8d9, hemiGround: 0x1d2b4a,
};
const DAWN_PALETTE = {
  skyTop: 0x1d3a4a, skyMid: 0x4a8a8c, skyBottom: 0xffd9a8,
  fog: 0x9dbcae, terrainLow: 0x173a38, terrainHigh: 0xd9b88c,
  rock: 0x2e5a54, rockEmissive: 0x102622, tree: 0x2e6b4a, trunk: 0x4a3a2e,
  particles: 0xfff0c4, sun: 0xffe0a8, hemiSky: 0xa8ccb8, hemiGround: 0x173a38,
};
const NIGHT_PALETTE = {
  skyTop: 0x120a2e, skyMid: 0x4a1d6b, skyBottom: 0xb4508c,
  fog: 0x6b3a6b, terrainLow: 0x1d1233, terrainHigh: 0x6b2e5a,
  rock: 0x3a2352, rockEmissive: 0x160d29, tree: 0x1d4a5a, trunk: 0x33203d,
  particles: 0xd9a8ff, sun: 0xcc7ab0, hemiSky: 0x8c5a9d, hemiGround: 0x1d1233,
};
const SPRING_PALETTE = {
  skyTop: 0x1d4a3a, skyMid: 0x6aa86b, skyBottom: 0xf0e8b0,
  fog: 0xa8c49d, terrainLow: 0x26421d, terrainHigh: 0xa8c46b,
  rock: 0x4a5a3d, rockEmissive: 0x1b2414, tree: 0x2e7a3d, trunk: 0x5a4230,
  particles: 0xf0ffc4, sun: 0xfff0b0, hemiSky: 0xb8d9a0, hemiGround: 0x26421d,
};

export const PALETTES = [WARM_PALETTE, COLD_PALETTE, DAWN_PALETTE, NIGHT_PALETTE, SPRING_PALETTE];

/** Palette d'une année (stable d'une session à l'autre). */
export function paletteForYear(year) {
  return PALETTES[((year % PALETTES.length) + PALETTES.length) % PALETTES.length];
}

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Bruit doux 2D à base de sinus superposés (suffisant pour un relief stylisé)
function hillNoise(x, z) {
  return (
    Math.sin(x * 0.11 + 1.7) * Math.cos(z * 0.13 + 0.6) * 0.6 +
    Math.sin(x * 0.05 - 0.9) * Math.cos(z * 0.045 + 2.1) * 1.4 +
    Math.sin(x * 0.23 + 4.2) * Math.cos(z * 0.19 - 1.3) * 0.25
  );
}

function createSky(palette) {
  const geometry = new THREE.SphereGeometry(150, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(palette.skyTop) },
      midColor: { value: new THREE.Color(palette.skyMid) },
      bottomColor: { value: new THREE.Color(palette.skyBottom) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPosition;
      void main() {
        vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition).y;
        vec3 color = h > 0.12
          ? mix(midColor, topColor, smoothstep(0.12, 0.65, h))
          : mix(bottomColor, midColor, smoothstep(-0.08, 0.12, h));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(geometry, material);
  sky.name = 'sky';
  return sky;
}

function createTerrain(palette) {
  const size = 160;
  const segments = 72;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const low = new THREE.Color(palette.terrainLow);
  const high = new THREE.Color(palette.terrainHigh);
  const color = new THREE.Color();
  let maxHeight = 0;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const distance = Math.hypot(x, z);
    // Zone centrale plate (aire de balade), collines qui montent vers les bords
    const edge = THREE.MathUtils.smoothstep(distance, 16, 70);
    const height = Math.max(0, hillNoise(x, z) * 4 * edge + edge * edge * 7);
    positions.setY(i, height);
    maxHeight = Math.max(maxHeight, height);
    color.copy(low).lerp(high, Math.min(1, height / 9));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
  });
  const terrain = new THREE.Mesh(geometry, material);
  terrain.name = 'ground';
  return terrain;
}

function createRock(rand, palette) {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const scale = 0.75 + rand() * 0.5;
    positions.setXYZ(i, positions.getX(i) * scale, positions.getY(i) * (0.8 + rand() * 0.6), positions.getZ(i) * scale);
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({ color: palette.rock, flatShading: true, emissive: palette.rockEmissive, emissiveIntensity: 0.4 })
  );
}

function createTree(rand, palette) {
  const tree = new THREE.Group();
  const trunkHeight = 0.7 + rand() * 0.7;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.1, trunkHeight, 6),
    new THREE.MeshLambertMaterial({ color: palette.trunk, flatShading: true })
  );
  trunk.position.y = trunkHeight / 2;
  tree.add(trunk);
  let y = trunkHeight;
  const layers = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < layers; i++) {
    const radius = 0.7 - i * 0.18 + rand() * 0.1;
    const height = 0.9 - i * 0.15;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(radius, height, 7),
      new THREE.MeshLambertMaterial({ color: palette.tree, flatShading: true })
    );
    cone.position.y = y + height / 2;
    tree.add(cone);
    y += height * 0.62;
  }
  return tree;
}

function makeSoftTexture(innerAlpha = 1) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, `rgba(255,255,255,${innerAlpha})`);
  gradient.addColorStop(0.4, `rgba(255,255,255,${innerAlpha * 0.45})`);
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function createWorld(scene, palette = WARM_PALETTE, seed = 2019) {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'world';

  scene.fog = new THREE.FogExp2(palette.fog, 0.011);
  group.add(createSky(palette));
  group.add(createTerrain(palette));

  // Soleil bas sur l'horizon
  const sunTexture = makeSoftTexture(0.9);
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sunTexture,
    color: palette.sun,
    transparent: true,
    opacity: 0.95,
    fog: false,
    depthWrite: false,
  }));
  sun.position.set(-60, 14, -110);
  sun.scale.set(46, 46, 1);
  group.add(sun);

  // Lumières accordées à la palette
  group.add(new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, 1.05));
  const sunLight = new THREE.DirectionalLight(palette.sun, 0.9);
  sunLight.position.set(-0.5, 0.35, -1);
  group.add(sunLight);

  // Formations rocheuses au sol, autour de la zone de balade
  for (let i = 0; i < 14; i++) {
    const rock = createRock(rand, palette);
    const angle = rand() * Math.PI * 2;
    const radius = 17 + rand() * 34;
    const scale = 1.2 + rand() * 4.5;
    rock.position.set(Math.cos(angle) * radius, scale * 0.25, Math.sin(angle) * radius);
    rock.scale.set(scale, scale * (0.7 + rand() * 0.7), scale);
    rock.rotation.y = rand() * Math.PI * 2;
    group.add(rock);
  }
  // Quelques rochers flottants pour le côté onirique
  for (let i = 0; i < 5; i++) {
    const rock = createRock(rand, palette);
    const angle = rand() * Math.PI * 2;
    const radius = 12 + rand() * 22;
    const scale = 0.5 + rand() * 1.4;
    rock.position.set(Math.cos(angle) * radius, 6 + rand() * 7, Math.sin(angle) * radius);
    rock.scale.setScalar(scale);
    rock.rotation.set(rand(), rand() * Math.PI * 2, rand());
    rock.userData.float = { base: rock.position.y, phase: rand() * Math.PI * 2, amp: 0.3 + rand() * 0.4 };
    group.add(rock);
  }

  // Arbres stylisés
  for (let i = 0; i < 16; i++) {
    const tree = createTree(rand, palette);
    const angle = rand() * Math.PI * 2;
    const radius = 8 + rand() * 22;
    tree.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    const scale = 0.8 + rand() * 1.6;
    tree.scale.setScalar(scale);
    tree.rotation.y = rand() * Math.PI * 2;
    group.add(tree);
  }

  // Nuages : sprites doux teintés par la palette
  const cloudTexture = makeSoftTexture(0.5);
  const skyMid = new THREE.Color(palette.skyMid);
  for (let i = 0; i < 40; i++) {
    const tint = skyMid.clone().lerp(new THREE.Color(0xffffff), 0.35 + rand() * 0.3);
    const cloud = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTexture,
      color: tint,
      transparent: true,
      opacity: 0.25 + rand() * 0.25,
      depthWrite: false,
    }));
    const angle = rand() * Math.PI * 2;
    const radius = 30 + rand() * 70;
    cloud.position.set(Math.cos(angle) * radius, 9 + rand() * 16, Math.sin(angle) * radius);
    const scale = 12 + rand() * 22;
    cloud.scale.set(scale, scale * 0.45, 1);
    group.add(cloud);
  }

  // Particules flottantes dans la zone de balade
  const particleCount = 260;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * 20;
    particlePositions[i * 3] = Math.cos(angle) * radius;
    particlePositions[i * 3 + 1] = rand() * 6;
    particlePositions[i * 3 + 2] = Math.sin(angle) * radius;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particles = new THREE.Points(particleGeometry, new THREE.PointsMaterial({
    map: makeSoftTexture(1),
    color: palette.particles,
    size: 0.06,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  group.add(particles);

  scene.add(group);

  const floaters = group.children.filter((c) => c.userData.float);
  return {
    group,
    update(elapsed) {
      // Particules qui dérivent lentement vers le haut, en boucle
      const array = particleGeometry.attributes.position.array;
      for (let i = 0; i < particleCount; i++) {
        array[i * 3 + 1] += 0.0022;
        if (array[i * 3 + 1] > 6) array[i * 3 + 1] = 0;
      }
      particleGeometry.attributes.position.needsUpdate = true;
      // Rochers flottants qui ondulent
      for (const rock of floaters) {
        const f = rock.userData.float;
        rock.position.y = f.base + Math.sin(elapsed * 0.4 + f.phase) * f.amp;
        rock.rotation.y += 0.0006;
      }
    },
    dispose() {
      scene.remove(group);
      group.traverse((obj) => {
        obj.geometry?.dispose();
        if (obj.material) {
          obj.material.map?.dispose();
          obj.material.dispose();
        }
      });
    },
  };
}
