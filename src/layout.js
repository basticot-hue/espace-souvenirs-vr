import * as THREE from 'three';
import { CONFIG } from './config.js';

// Positionnement spatio-temporel : regroupe les souvenirs par journée,
// place les clusters le long d'un chemin serpentant, avec une distance
// entre clusters qui croît logarithmiquement avec l'écart réel en jours.

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY_MS = 24 * 3600 * 1000;

/**
 * @param {Array} memories — souvenirs avec `taken_at` (Date)
 * @returns {{ positions: THREE.Vector3[], clusters: Array, pathCurve: THREE.CatmullRomCurve3 }}
 *   positions[i] correspond à memories[i] (même ordre que l'entrée)
 */
export function layoutMemories(memories) {
  const rand = mulberry32(42);

  // 1. Regroupement par journée
  const byDay = new Map();
  memories.forEach((m, index) => {
    const d = m.taken_at;
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    if (!byDay.has(key)) byDay.set(key, { time: new Date(d).setHours(0, 0, 0, 0), items: [] });
    byDay.get(key).items.push(index);
  });
  const clusters = [...byDay.values()].sort((a, b) => a.time - b.time);

  // 2. Chemin serpentant : chaque cluster est placé à une distance
  //    base + k·log(1 + écart_en_jours) du précédent, avec un cap qui dévie doucement
  let heading = 0; // cap initial : vers -Z
  const pos = new THREE.Vector3(0, 0, 0);
  const centers = [];
  for (let i = 0; i < clusters.length; i++) {
    if (i > 0) {
      const gapDays = (clusters[i].time - clusters[i - 1].time) / DAY_MS;
      const step = CONFIG.pathBaseStep + CONFIG.pathLogFactor * Math.log1p(gapDays);
      heading += (rand() * 2 - 1) * CONFIG.pathMeander;
      pos.x += Math.sin(heading) * step;
      pos.z -= Math.cos(heading) * step;
    }
    clusters[i].center = pos.clone();
    centers.push(pos.clone());
  }

  // 3. Position de chaque étoile : petit nuage stable autour du centre du cluster
  const positions = new Array(memories.length);
  for (const cluster of clusters) {
    for (const index of cluster.items) {
      const angle = rand() * Math.PI * 2;
      const radius = Math.sqrt(rand()) * CONFIG.clusterSpread;
      const height = CONFIG.starHeightMin + rand() * (CONFIG.starHeightMax - CONFIG.starHeightMin);
      positions[index] = new THREE.Vector3(
        cluster.center.x + Math.cos(angle) * radius,
        height,
        cluster.center.z + Math.sin(angle) * radius
      );
    }
  }

  // 4. Courbe douce passant par les centres (guide visuel au sol)
  const curvePoints = centers.map((c) => new THREE.Vector3(c.x, 0.03, c.z));
  const pathCurve = curvePoints.length >= 2 ? new THREE.CatmullRomCurve3(curvePoints) : null;

  return { positions, clusters, pathCurve };
}

/** Ligne lumineuse discrète matérialisant le chemin de vie au sol. */
export function createPathLine(pathCurve) {
  if (!pathCurve) return null;
  const points = pathCurve.getPoints(400);
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({
    color: 0x3a5a8c,
    transparent: true,
    opacity: 0.55,
  });
  return new THREE.Line(geometry, material);
}
