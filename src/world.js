import * as THREE from 'three';
import { softTexture, glowSprite } from './props.js';

// Génération d'un monde-année, pilotée par une définition de biome
// (voir biomes.js) : ciel, brouillard, terrain, nuages, particules communs,
// puis props spécifiques via biome.build().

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

function createSky(sky) {
  const geometry = new THREE.SphereGeometry(150, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(sky.top) },
      midColor: { value: new THREE.Color(sky.mid) },
      bottomColor: { value: new THREE.Color(sky.bottom) },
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
  const skyMesh = new THREE.Mesh(geometry, material);
  skyMesh.name = 'sky';
  return skyMesh;
}

function createTerrain(terrain) {
  const size = 160;
  const segments = 72;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const low = new THREE.Color(terrain.low);
  const high = new THREE.Color(terrain.high);
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const distance = Math.hypot(x, z);
    // Zone centrale plate (aire de balade), collines qui montent vers les bords
    const edge = THREE.MathUtils.smoothstep(distance, terrain.hillStart, terrain.hillEnd);
    const height = Math.max(0, hillNoise(x, z) * terrain.amp * edge + edge * edge * terrain.amp * 1.75);
    positions.setY(i, height);
    color.copy(low).lerp(high, Math.min(1, height / (terrain.amp * 2.2)));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  );
  terrainMesh.name = 'ground';
  return terrainMesh;
}

export function createWorld(scene, biome, seed) {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'world';

  scene.fog = new THREE.FogExp2(biome.fog.color, biome.fog.density);
  group.add(createSky(biome.sky));
  group.add(createTerrain(biome.terrain));

  // Soleil (optionnel selon le biome)
  if (biome.sun) {
    const sun = glowSprite(biome.sun.color, biome.sun.scale, 0.95);
    sun.material.fog = false;
    sun.position.set(-60, biome.sun.height, -110);
    group.add(sun);
  }

  // Lumières accordées au biome
  group.add(new THREE.HemisphereLight(biome.hemi.sky, biome.hemi.ground, 1.05));
  const sunLight = new THREE.DirectionalLight(biome.sun?.color ?? biome.hemi.sky, 0.9);
  sunLight.position.set(-0.5, 0.35, -1);
  group.add(sunLight);

  // Nuages / nappes de brume
  if (biome.clouds) {
    const tint = new THREE.Color(biome.clouds.tint);
    for (let i = 0; i < biome.clouds.count; i++) {
      const cloud = new THREE.Sprite(new THREE.SpriteMaterial({
        map: softTexture,
        color: tint.clone().lerp(new THREE.Color(0xffffff), rand() * 0.3),
        transparent: true,
        opacity: biome.clouds.opacity * (0.7 + rand() * 0.6),
        depthWrite: false,
      }));
      const angle = rand() * Math.PI * 2;
      const radius = 24 + rand() * 70;
      cloud.position.set(
        Math.cos(angle) * radius,
        biome.clouds.height * (0.6 + rand() * 1.4),
        Math.sin(angle) * radius
      );
      const scale = 12 + rand() * 22;
      cloud.scale.set(scale, scale * 0.45, 1);
      group.add(cloud);
    }
  }

  // Props spécifiques du biome
  biome.build(group, rand);

  // Particules d'ambiance (pollen, neige, cendres, lucioles, embruns…)
  const particlesConfig = biome.particles;
  const count = particlesConfig.count;
  const particlePositions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * 20;
    particlePositions[i * 3] = Math.cos(angle) * radius;
    particlePositions[i * 3 + 1] = rand() * particlesConfig.height;
    particlePositions[i * 3 + 2] = Math.sin(angle) * radius;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particles = new THREE.Points(particleGeometry, new THREE.PointsMaterial({
    map: softTexture,
    color: particlesConfig.color,
    size: particlesConfig.size,
    sizeAttenuation: true,
    transparent: true,
    opacity: particlesConfig.opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  group.add(particles);

  scene.add(group);

  const floaters = [];
  group.traverse((obj) => {
    if (obj.userData.float) floaters.push(obj);
  });

  return {
    group,
    update(elapsed, dt = 0.016) {
      const array = particleGeometry.attributes.position.array;
      const height = particlesConfig.height;
      for (let i = 0; i < count; i++) {
        array[i * 3] += particlesConfig.drift * dt * (i % 2 === 0 ? 1 : 0.6);
        array[i * 3 + 1] += particlesConfig.ySpeed * dt;
        if (array[i * 3 + 1] > height) array[i * 3 + 1] = 0;
        if (array[i * 3 + 1] < 0) array[i * 3 + 1] = height;
        if (array[i * 3] > 20) array[i * 3] = -20;
      }
      particleGeometry.attributes.position.needsUpdate = true;
      for (const floater of floaters) {
        const f = floater.userData.float;
        floater.position.y = f.base + Math.sin(elapsed * 0.4 + f.phase) * f.amp;
        floater.rotation.y += 0.0006;
      }
    },
    dispose() {
      scene.remove(group);
      group.traverse((obj) => {
        obj.geometry?.dispose();
        if (obj.material) {
          // softTexture est partagée entre tous les mondes : ne pas la détruire
          if (obj.material.map && obj.material.map !== softTexture) {
            obj.material.map.dispose();
          }
          obj.material.dispose();
        }
      });
    },
  };
}
