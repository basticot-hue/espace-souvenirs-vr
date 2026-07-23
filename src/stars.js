import * as THREE from 'three';
import { CONFIG } from './config.js';
import { glowTexture } from './scene.js';

// Étoiles-souvenirs : sphères émissives instanciées + halo additif,
// avec des sphères invisibles plus larges servant de zones de sélection.

export class StarField {
  /**
   * @param {Array} memories
   * @param {THREE.Vector3[]} positions — même ordre que memories
   */
  constructor(memories, positions) {
    this.memories = memories;
    this.positions = positions;
    this.group = new THREE.Group();

    const count = memories.length;
    const unvisited = new THREE.Color(CONFIG.starColorUnvisited);
    const visited = new THREE.Color(CONFIG.starColorVisited);
    this.colorUnvisited = unvisited;
    this.colorVisited = visited;

    // Cœur des étoiles
    const coreGeometry = new THREE.SphereGeometry(CONFIG.starRadius, 12, 8);
    const coreMaterial = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.cores = new THREE.InstancedMesh(coreGeometry, coreMaterial, count);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      matrix.setPosition(positions[i]);
      this.cores.setMatrixAt(i, matrix);
      this.cores.setColorAt(i, memories[i].visited ? visited : unvisited);
    }
    this.cores.instanceMatrix.needsUpdate = true;
    this.group.add(this.cores);

    // Halos : points additifs avec couleur par étoile
    const haloPositions = new Float32Array(count * 3);
    const haloColors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i].toArray(haloPositions, i * 3);
      (memories[i].visited ? visited : unvisited).toArray(haloColors, i * 3);
    }
    const haloGeometry = new THREE.BufferGeometry();
    haloGeometry.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
    haloGeometry.setAttribute('color', new THREE.BufferAttribute(haloColors, 3));
    this.halos = new THREE.Points(
      haloGeometry,
      new THREE.PointsMaterial({
        map: glowTexture,
        size: 0.5,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.8,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.group.add(this.halos);

    // Zones de sélection invisibles, plus larges que le visuel
    const hitGeometry = new THREE.SphereGeometry(CONFIG.starHitRadius, 8, 6);
    const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
    this.hitProxies = new THREE.InstancedMesh(hitGeometry, hitMaterial, count);
    for (let i = 0; i < count; i++) {
      matrix.setPosition(positions[i]);
      this.hitProxies.setMatrixAt(i, matrix);
    }
    this.hitProxies.instanceMatrix.needsUpdate = true;
    this.hitProxies.userData.isStarHitProxy = true;
    this.group.add(this.hitProxies);
  }

  /** Renvoie l'index du souvenir visé par le raycaster, ou -1. */
  pick(raycaster) {
    const hits = raycaster.intersectObject(this.hitProxies, false);
    if (hits.length === 0) return -1;
    const hit = hits[0];
    if (hit.distance > CONFIG.selectMaxDistance) return -1;
    return hit.instanceId ?? -1;
  }

  /** Passage persistant à la couleur "visité" (dorée). */
  setVisited(index) {
    this.memories[index].visited = true;
    this.cores.setColorAt(index, this.colorVisited);
    this.cores.instanceColor.needsUpdate = true;
    this.colorVisited.toArray(this.halos.geometry.attributes.color.array, index * 3);
    this.halos.geometry.attributes.color.needsUpdate = true;
  }

  getPosition(index) {
    return this.positions[index];
  }

  /** Léger scintillement global des halos. */
  update(time) {
    this.halos.material.opacity = 0.7 + Math.sin(time * 1.7) * 0.08;
  }
}
