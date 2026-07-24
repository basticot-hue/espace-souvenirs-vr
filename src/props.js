import * as THREE from 'three';

// Bibliothèque de props procéduraux partagée par les biomes.
// Tout est généré par primitives (aucun asset externe), flat shading.

function lambert(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
}

export function makeSoftTexture(innerAlpha = 1) {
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

export const softTexture = makeSoftTexture(0.9);

export function glowSprite(color, scale, opacity = 0.8) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softTexture,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  sprite.scale.setScalar(scale);
  return sprite;
}

// --- Roches et minéral ---

export function rock(rand, color, emissive = 0x000000) {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const scale = 0.75 + rand() * 0.5;
    positions.setXYZ(i,
      positions.getX(i) * scale,
      positions.getY(i) * (0.8 + rand() * 0.6),
      positions.getZ(i) * scale);
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, lambert(color, { emissive, emissiveIntensity: 0.4 }));
}

export function iceBlock(rand) {
  const block = rock(rand, 0xcfe8f5, 0x3d6b8c);
  block.material.transparent = true;
  block.material.opacity = 0.92;
  return block;
}

export function basaltCluster(rand, color = 0x1d1d24) {
  const cluster = new THREE.Group();
  const count = 3 + Math.floor(rand() * 4);
  for (let i = 0; i < count; i++) {
    const height = 0.6 + rand() * 2.2;
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22 + rand() * 0.18, 0.26 + rand() * 0.18, height, 6),
      lambert(color)
    );
    column.position.set((rand() - 0.5) * 1.4, height / 2, (rand() - 0.5) * 1.4);
    column.rotation.y = rand() * Math.PI;
    cluster.add(column);
  }
  return cluster;
}

export function lavaFissure(rand) {
  const group = new THREE.Group();
  const length = 2 + rand() * 4;
  const fissure = new THREE.Mesh(
    new THREE.PlaneGeometry(length, 0.22 + rand() * 0.25),
    new THREE.MeshBasicMaterial({ color: 0xff6a1d, toneMapped: false })
  );
  fissure.rotation.x = -Math.PI / 2;
  fissure.position.y = 0.02;
  group.add(fissure);
  const glow = glowSprite(0xff7a2e, length * 1.1, 0.5);
  glow.position.y = 0.3;
  group.add(glow);
  return group;
}

export function mesa(rand, color) {
  const group = new THREE.Group();
  let radius = 2.2 + rand() * 2.5;
  let y = 0;
  const layers = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < layers; i++) {
    const height = 1.2 + rand() * 2;
    const layer = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * (0.82 + rand() * 0.1), radius, height, 9),
      lambert(color)
    );
    layer.position.y = y + height / 2;
    layer.rotation.y = rand();
    group.add(layer);
    y += height;
    radius *= 0.72;
  }
  return group;
}

export function crystal(rand, color) {
  const group = new THREE.Group();
  const height = 0.8 + rand() * 1.8;
  const body = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.3 + rand() * 0.25),
    lambert(color, { emissive: color, emissiveIntensity: 0.7 })
  );
  body.scale.y = height / 0.4;
  body.position.y = height * 0.5;
  body.rotation.y = rand() * Math.PI;
  body.rotation.z = (rand() - 0.5) * 0.35;
  group.add(body);
  const glow = glowSprite(color, height * 1.6, 0.45);
  glow.position.y = height * 0.5;
  group.add(glow);
  return group;
}

export function coralCluster(rand) {
  const colors = [0xff7a8c, 0xffb35c, 0xb45cff, 0x5cffd9];
  const group = new THREE.Group();
  const base = rock(rand, 0xd9c4a8);
  base.scale.setScalar(0.7 + rand() * 0.8);
  base.position.y = 0.3;
  group.add(base);
  const count = 3 + Math.floor(rand() * 4);
  for (let i = 0; i < count; i++) {
    const color = colors[Math.floor(rand() * colors.length)];
    const height = 0.3 + rand() * 0.7;
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.09, height, 6),
      lambert(color, { emissive: color, emissiveIntensity: 0.25 })
    );
    tube.position.set((rand() - 0.5) * 1.2, height / 2 + 0.3, (rand() - 0.5) * 1.2);
    tube.rotation.z = (rand() - 0.5) * 0.6;
    group.add(tube);
  }
  return group;
}

// --- Végétation ---

export function conifer(rand, leafColor, trunkColor) {
  const tree = new THREE.Group();
  const trunkHeight = 0.7 + rand() * 0.7;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.1, trunkHeight, 6), lambert(trunkColor));
  trunk.position.y = trunkHeight / 2;
  tree.add(trunk);
  let y = trunkHeight;
  const layers = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < layers; i++) {
    const radius = 0.7 - i * 0.18 + rand() * 0.1;
    const height = 0.9 - i * 0.15;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 7), lambert(leafColor));
    cone.position.y = y + height / 2;
    tree.add(cone);
    y += height * 0.62;
  }
  return tree;
}

export function broadleaf(rand, leafColor, trunkColor) {
  const tree = new THREE.Group();
  const trunkHeight = 1 + rand() * 0.9;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.14, trunkHeight, 6), lambert(trunkColor));
  trunk.position.y = trunkHeight / 2;
  tree.add(trunk);
  const blobs = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < blobs; i++) {
    const radius = 0.5 + rand() * 0.45;
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), lambert(leafColor));
    blob.position.set((rand() - 0.5) * 0.8, trunkHeight + radius * 0.6 + rand() * 0.4, (rand() - 0.5) * 0.8);
    tree.add(blob);
  }
  return tree;
}

export function palm(rand, leafColor, trunkColor) {
  const tree = new THREE.Group();
  const height = 2 + rand() * 1.4;
  const segments = 4;
  const lean = (rand() - 0.5) * 0.5;
  let x = 0;
  for (let i = 0; i < segments; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06 - i * 0.006, 0.08 - i * 0.006, height / segments, 6),
      lambert(trunkColor)
    );
    x += lean * (i / segments);
    seg.position.set(x, (i + 0.5) * (height / segments), 0);
    seg.rotation.z = -lean * 0.8;
    tree.add(seg);
  }
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.5 + rand() * 0.5, 4), lambert(leafColor));
    frond.scale.z = 0.28;
    frond.position.set(x, height, 0);
    frond.rotation.z = Math.PI / 2 - 0.55;
    frond.rotation.y = angle;
    frond.rotateOnAxis(new THREE.Vector3(0, 0, 1), 0);
    frond.geometry.translate(0, -0.85, 0);
    frond.rotation.x = 0.35;
    tree.add(frond);
  }
  return tree;
}

export function twistedTree(rand, leafColor, trunkColor) {
  const tree = new THREE.Group();
  let y = 0;
  let angle = 0;
  let x = 0;
  const segments = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < segments; i++) {
    const length = 0.5 + rand() * 0.5;
    angle += (rand() - 0.5) * 1.1;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06 * (1 - i / segments) + 0.02, 0.08 * (1 - i / segments) + 0.03, length, 5),
      lambert(trunkColor)
    );
    seg.position.set(x + Math.sin(angle) * length * 0.4, y + length / 2, 0);
    seg.rotation.z = -angle * 0.5;
    tree.add(seg);
    x += Math.sin(angle) * length * 0.7;
    y += length * 0.9;
  }
  if (rand() > 0.3) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 + rand() * 0.2, 1), lambert(leafColor));
    blob.position.set(x, y + 0.2, 0);
    tree.add(blob);
  }
  return tree;
}

export function jungleTree(rand, leafColor, trunkColor) {
  const tree = new THREE.Group();
  const height = 3 + rand() * 2;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.2, height, 7), lambert(trunkColor));
  trunk.position.y = height / 2;
  tree.add(trunk);
  // canopée large : grands disques de feuillage
  const layers = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < layers; i++) {
    const radius = 1.4 - i * 0.4 + rand() * 0.4;
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(radius, 0.5, 8), lambert(leafColor));
    canopy.position.y = height - i * 0.5 + i * 0.35;
    tree.add(canopy);
  }
  // lianes qui pendent
  const lianas = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < lianas; i++) {
    const length = 1 + rand() * (height - 1.4);
    const liana = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.02, length, 4),
      lambert(0x3d6b35)
    );
    const angle = rand() * Math.PI * 2;
    const radius = 0.6 + rand() * 0.8;
    liana.position.set(Math.cos(angle) * radius, height - 0.3 - length / 2, Math.sin(angle) * radius);
    tree.add(liana);
  }
  return tree;
}

export function cactus(rand, color = 0x3d8c4a) {
  const group = new THREE.Group();
  const height = 0.9 + rand() * 1.3;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, height, 8), lambert(color));
  body.position.y = height / 2;
  group.add(body);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lambert(color));
  cap.position.y = height;
  group.add(cap);
  const arms = Math.floor(rand() * 3);
  for (let i = 0; i < arms; i++) {
    const side = i === 0 ? 1 : -1;
    const armY = height * (0.35 + rand() * 0.3);
    const horizontal = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 6), lambert(color));
    horizontal.rotation.z = Math.PI / 2;
    horizontal.position.set(side * 0.28, armY, 0);
    group.add(horizontal);
    const vertical = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5 + rand() * 0.3, 6), lambert(color));
    vertical.position.set(side * 0.43, armY + 0.28, 0);
    group.add(vertical);
    const armCap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), lambert(color));
    armCap.position.set(side * 0.43, armY + 0.55 + 0.12, 0);
    group.add(armCap);
  }
  return group;
}

/** Touffes d'herbes / fleurs instanciées (peu coûteux). */
export function grassField(rand, count, color, area, options = {}) {
  const blade = new THREE.ConeGeometry(0.03, 0.35 + (options.tall ? 0.35 : 0), 4);
  const mesh = new THREE.InstancedMesh(blade, lambert(color), count);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Euler();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * area;
    const s = 0.7 + rand() * 1;
    position.set(Math.cos(angle) * radius, 0.17 * s, Math.sin(angle) * radius);
    rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI, (rand() - 0.5) * 0.3);
    quaternion.setFromEuler(rotation);
    scale.set(s, s, s);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(i, matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

export function flowerField(rand, count, area) {
  const colors = [0xff7a8c, 0xffd95c, 0xb48cff, 0xffffff];
  const head = new THREE.SphereGeometry(0.05, 6, 5);
  const mesh = new THREE.InstancedMesh(head, new THREE.MeshLambertMaterial({ flatShading: true }), count);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * area;
    matrix.setPosition(Math.cos(angle) * radius, 0.25 + rand() * 0.15, Math.sin(angle) * radius);
    mesh.setMatrixAt(i, matrix);
    color.set(colors[Math.floor(rand() * colors.length)]);
    mesh.setColorAt(i, color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

// --- Structures ---

export function ruinTower(rand, color = 0x8c8578) {
  const group = new THREE.Group();
  const radius = 1 + rand() * 0.7;
  const height = 2.5 + rand() * 3;
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.92, radius, height, 9, 1, true),
    lambert(color, { side: THREE.DoubleSide })
  );
  tower.position.y = height / 2;
  group.add(tower);
  // couronne ébréchée
  const teeth = 7;
  for (let i = 0; i < teeth; i++) {
    if (rand() < 0.3) continue;
    const angle = (i / teeth) * Math.PI * 2;
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.4 + rand() * 0.5, 0.35), lambert(color));
    block.position.set(
      Math.cos(angle) * radius * 0.92, height + 0.2, Math.sin(angle) * radius * 0.92);
    block.rotation.y = -angle;
    group.add(block);
  }
  // gravats au pied
  for (let i = 0; i < 5; i++) {
    const rubble = new THREE.Mesh(
      new THREE.BoxGeometry(0.3 + rand() * 0.4, 0.2 + rand() * 0.3, 0.3 + rand() * 0.4),
      lambert(color)
    );
    const angle = rand() * Math.PI * 2;
    rubble.position.set(Math.cos(angle) * (radius + 0.6 + rand()), 0.15, Math.sin(angle) * (radius + 0.6 + rand()));
    rubble.rotation.y = rand() * Math.PI;
    group.add(rubble);
  }
  return group;
}

export function stoneBridge(rand, color = 0x8c8578) {
  const group = new THREE.Group();
  const length = 4 + rand() * 2;
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.8), lambert(color));
    pillar.position.set(side * length / 2, 0.7, 0);
    group.add(pillar);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(length + 1, 0.3, 1.1), lambert(color));
  deck.position.y = 1.5;
  group.add(deck);
  const arch = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, 1.05, 12, 1, false, 0, Math.PI),
    lambert(color, { side: THREE.DoubleSide })
  );
  arch.rotation.z = Math.PI / 2;
  arch.rotation.y = Math.PI / 2;
  arch.position.y = 1.35;
  group.add(arch);
  return group;
}

export function torch(rand) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6), lambert(0x4a3527));
  pole.position.y = 0.75;
  group.add(pole);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.12, 7), lambert(0x33261d));
  bowl.position.y = 1.55;
  group.add(bowl);
  const flame = glowSprite(0xffa53d, 0.55, 0.9);
  flame.position.y = 1.72;
  group.add(flame);
  return group;
}

export function floatingIsland(rand, rockColor, topColor) {
  const group = new THREE.Group();
  const radius = 1 + rand() * 1.6;
  const base = new THREE.Mesh(new THREE.ConeGeometry(radius, radius * 1.4, 8), lambert(rockColor));
  base.rotation.x = Math.PI;
  base.position.y = -radius * 0.7;
  group.add(base);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.02, 0.3, 8), lambert(topColor));
  top.position.y = 0.15;
  group.add(top);
  return group;
}

export function waterDisc(color, radius, opacity = 0.55, level = 0.03) {
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 40),
    new THREE.MeshLambertMaterial({ color, transparent: true, opacity })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = level;
  return water;
}

/** Voiles d'aurore boréale (plans additifs en hauteur). */
export function aurora(rand) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, size, 0, 0);
  gradient.addColorStop(0, 'rgba(60, 255, 160, 0)');
  gradient.addColorStop(0.35, 'rgba(60, 255, 160, 0.35)');
  gradient.addColorStop(0.7, 'rgba(120, 140, 255, 0.2)');
  gradient.addColorStop(1, 'rgba(120, 140, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  const group = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(70 + rand() * 40, 16 + rand() * 10),
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0.5 + rand() * 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      })
    );
    const angle = rand() * Math.PI * 2;
    const radius = 50 + rand() * 30;
    veil.position.set(Math.cos(angle) * radius, 26 + rand() * 10, Math.sin(angle) * radius);
    veil.rotation.y = angle + Math.PI / 2 + (rand() - 0.5) * 0.6;
    group.add(veil);
  }
  return group;
}

// ---------------------------------------------------------------------------
// Lucioles féériques — présentes dans tous les biomes.
// Nuage de points animé par shader : dérive douce + scintillement individuel
// (chaque luciole s'allume et s'éteint à son propre rythme). Le champ renvoyé
// expose une méthode update(elapsed) pour animer le temps du shader.
// ---------------------------------------------------------------------------

export function createFireflies(rand, opts = {}) {
  const { count = 90, color = 0xffe6a0, area = 22, minHeight = 0.4, height = 4, size = 10 } = opts;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * area;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = minHeight + rand() * height;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    phases[i] = rand() * Math.PI * 2;
    seeds[i] = 0.6 + rand() * 0.8;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uSize: { value: size },
      uTex: { value: softTexture },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSeed;
      uniform float uTime;
      uniform float uSize;
      varying float vTwinkle;
      void main() {
        vec3 p = position;
        float t = uTime * aSeed;
        // dérive lente et flottante
        p.x += sin(t * 0.55 + aPhase) * 1.4;
        p.y += sin(t * 0.9 + aPhase * 1.7) * 0.55;
        p.z += cos(t * 0.5 + aPhase * 0.8) * 1.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        // scintillement : la luciole s'éteint franchement par moments
        float tw = sin(t * 2.1 + aPhase) * 0.5 + 0.5;
        tw = smoothstep(0.2, 1.0, tw);
        vTwinkle = tw;
        // taille écran plafonnée : une luciole reste un petit point lumineux,
        // même à faible distance (sinon halo additif géant)
        float pt = uSize * (0.4 + tw * 0.6) * (40.0 / -mv.z);
        gl_PointSize = clamp(pt, 1.5, 26.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform sampler2D uTex;
      varying float vTwinkle;
      void main() {
        float a = texture2D(uTex, gl_PointCoord).a;
        gl_FragColor = vec4(uColor, a * vTwinkle);
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.name = 'fireflies';
  points.userData.fireflyMaterial = material;
  return points;
}

// --- Relief lointain (silhouettes d'horizon, profondeur) ---

export function reliefRing(rand, color, opts = {}) {
  const { count = 20, radius = 100, height = 22, y = -4, spread = 0.25 } = opts;
  // InstancedMesh : toute la couronne d'horizon en un seul draw call
  const geometry = new THREE.ConeGeometry(1, 1, 5);
  const mesh = new THREE.InstancedMesh(geometry, lambert(color), count);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * spread * Math.PI;
    const h = height * (0.55 + rand() * 0.9);
    const w = h * (0.6 + rand() * 0.5);
    const r = radius * (0.88 + rand() * 0.24);
    position.set(Math.cos(angle) * r, y + h * 0.5, Math.sin(angle) * r);
    euler.set(0, rand() * Math.PI, 0);
    quaternion.setFromEuler(euler);
    scale.set(w, h, w);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(i, matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

// --- Sol détaillé : cailloux instanciés (peu coûteux) ---

export function pebbleField(rand, count, color, area) {
  const geometry = new THREE.DodecahedronGeometry(0.12, 0);
  const mesh = new THREE.InstancedMesh(geometry, lambert(color), count);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * area;
    const s = 0.4 + rand() * 1.1;
    position.set(Math.cos(angle) * radius, s * 0.06, Math.sin(angle) * radius);
    euler.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    quaternion.setFromEuler(euler);
    scale.set(s, s * 0.5, s);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(i, matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

// --- Sous-bois : fougères, champignons lumineux, troncs couchés ---

export function fern(rand, color = 0x2e6b3d) {
  const group = new THREE.Group();
  const fronds = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < fronds; i++) {
    const angle = (i / fronds) * Math.PI * 2;
    const length = 0.35 + rand() * 0.35;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.09, length, 4), lambert(color));
    frond.scale.z = 0.25;
    frond.position.set(Math.cos(angle) * 0.1, length * 0.4, Math.sin(angle) * 0.1);
    frond.rotation.z = 0.8;
    frond.rotation.y = angle;
    group.add(frond);
  }
  return group;
}

export function mushroom(rand, capColor = 0xff6a7a) {
  const group = new THREE.Group();
  const stemHeight = 0.12 + rand() * 0.2;
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.04, stemHeight, 6), lambert(0xe8dcc4));
  stem.position.y = stemHeight / 2;
  group.add(stem);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.09 + rand() * 0.06, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    lambert(capColor, { emissive: capColor, emissiveIntensity: 0.55 })
  );
  cap.position.y = stemHeight;
  group.add(cap);
  const glow = glowSprite(capColor, 0.5, 0.4);
  glow.position.y = stemHeight;
  group.add(glow);
  return group;
}

export function fallenLog(rand, color = 0x4a3527) {
  const length = 1.4 + rand() * 1.6;
  const log = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, length, 7), lambert(color));
  log.rotation.z = Math.PI / 2;
  log.rotation.y = rand() * Math.PI;
  log.position.y = 0.18;
  return log;
}

// --- Glace : arches et flèches ---

export function iceArch(rand) {
  const group = new THREE.Group();
  const width = 2 + rand() * 1.5;
  const height = 2.2 + rand() * 1.8;
  const mat = lambert(0xcfe8f5, { transparent: true, opacity: 0.9, emissive: 0x3d6b8c, emissiveIntensity: 0.3 });
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, height, 0.6), mat);
    leg.position.set(side * width / 2, height / 2, 0);
    leg.rotation.z = side * 0.12;
    group.add(leg);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.5, 0.6), mat);
  top.position.y = height;
  group.add(top);
  return group;
}

export function iceSpire(rand) {
  const height = 1.6 + rand() * 2.4;
  const spire = new THREE.Mesh(
    new THREE.ConeGeometry(0.3 + rand() * 0.2, height, 6),
    lambert(0xbfe6ff, { transparent: true, opacity: 0.92, emissive: 0x4a8ccc, emissiveIntensity: 0.35 })
  );
  spire.position.y = height / 2;
  spire.rotation.z = (rand() - 0.5) * 0.2;
  return spire;
}

// --- Désert : arche de grès, buisson sec ---

export function rockArch(rand, color = 0xb0602e) {
  const group = new THREE.Group();
  const span = 3 + rand() * 2;
  const height = 3 + rand() * 2;
  const thickness = 0.7 + rand() * 0.4;
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(thickness, height, thickness), lambert(color));
    leg.position.set(side * span / 2, height / 2, 0);
    leg.rotation.z = side * 0.08;
    group.add(leg);
  }
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(span / 2, thickness / 2, 5, 12, Math.PI),
    lambert(color)
  );
  arch.position.y = height;
  group.add(arch);
  return group;
}

export function deadBush(rand, color = 0x7a5c3d) {
  const group = new THREE.Group();
  const twigs = 5 + Math.floor(rand() * 5);
  for (let i = 0; i < twigs; i++) {
    const length = 0.3 + rand() * 0.5;
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, length, 4), lambert(color));
    twig.position.y = length / 2;
    twig.rotation.z = (rand() - 0.5) * 1.4;
    twig.rotation.y = rand() * Math.PI * 2;
    group.add(twig);
  }
  return group;
}

// --- Céleste : pilier de lumière ---

export function lightPillar(rand, color = 0xd0b0ff) {
  const height = 8 + rand() * 8;
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.5, height, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  pillar.position.y = height / 2;
  return pillar;
}

// --- Récif : étoile de mer ---

export function starfish(rand) {
  const colors = [0xff7a5c, 0xffb35c, 0xff5c8c];
  const color = colors[Math.floor(rand() * colors.length)];
  const group = new THREE.Group();
  const arms = 5;
  for (let i = 0; i < arms; i++) {
    const angle = (i / arms) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 4), lambert(color));
    arm.rotation.x = -Math.PI / 2;
    arm.position.set(Math.cos(angle) * 0.14, 0.04, Math.sin(angle) * 0.14);
    arm.rotation.z = angle;
    group.add(arm);
  }
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), lambert(color));
  center.position.y = 0.05;
  center.scale.y = 0.5;
  group.add(center);
  return group;
}
