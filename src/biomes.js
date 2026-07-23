import * as THREE from 'three';
import * as P from './props.js';

// 10 biomes réellement distincts : chacun définit son ciel, son terrain, ses
// particules et sa bibliothèque de props. Assignés aux années par année % 10
// (stable quel que soit le nombre d'années chargées).

// Répartit des props en couronne autour de la zone de balade
function scatter(group, rand, count, minRadius, maxRadius, factory) {
  for (let i = 0; i < count; i++) {
    const object = factory(i);
    if (!object) continue;
    const angle = rand() * Math.PI * 2;
    const radius = minRadius + rand() * (maxRadius - minRadius);
    object.position.x += Math.cos(angle) * radius;
    object.position.z += Math.sin(angle) * radius;
    object.rotation.y += rand() * Math.PI * 2;
    group.add(object);
  }
}

export const BIOMES = [
  {
    name: 'Forêt',
    sky: { top: 0x0d2438, mid: 0x2e5a4a, bottom: 0xd9b86b },
    fog: { color: 0x4a6b52, density: 0.014 },
    hemi: { sky: 0x9dbc9d, ground: 0x1d3324 },
    sun: { color: 0xffd98c, scale: 36, height: 12 },
    terrain: { low: 0x1b3020, high: 0x4a6b3d, amp: 4, hillStart: 15, hillEnd: 65 },
    clouds: { count: 26, tint: 0x8ca68c, opacity: 0.3, height: 12 },
    particles: { count: 160, color: 0xd9e8b0, size: 0.045, opacity: 0.6, ySpeed: 0.05, drift: 0.02, height: 5 },
    build(group, rand) {
      scatter(group, rand, 34, 7, 30, () => {
        const tree = P.conifer(rand, 0x1d4a30, 0x3d2e24);
        tree.scale.setScalar(1.2 + rand() * 2);
        return tree;
      });
      scatter(group, rand, 20, 8, 26, () => {
        const tree = P.broadleaf(rand, 0x2e6b3d, 0x4a3527);
        tree.scale.setScalar(0.9 + rand() * 1.2);
        return tree;
      });
      scatter(group, rand, 10, 9, 28, () => {
        const boulder = P.rock(rand, 0x3d4a3d, 0x141d14);
        const scale = 0.5 + rand() * 1.2;
        boulder.scale.setScalar(scale);
        boulder.position.y = scale * 0.3;
        return boulder;
      });
      group.add(P.grassField(rand, 320, 0x2e5228, 14));
    },
  },
  {
    name: 'Banquise',
    sky: { top: 0x060d21, mid: 0x1d3a5c, bottom: 0xa8ccd9 },
    fog: { color: 0x8cb0c4, density: 0.012 },
    hemi: { sky: 0xb0d0e8, ground: 0x33526b },
    sun: { color: 0xd9ecf5, scale: 24, height: 8 },
    terrain: { low: 0xb8d5e8, high: 0xf0f8ff, amp: 2.5, hillStart: 14, hillEnd: 60 },
    clouds: { count: 18, tint: 0xc4d9e8, opacity: 0.25, height: 14 },
    // blizzard léger : neige qui tombe en biais
    particles: { count: 420, color: 0xffffff, size: 0.05, opacity: 0.85, ySpeed: -0.6, drift: 0.35, height: 6 },
    build(group, rand) {
      scatter(group, rand, 24, 6, 30, () => {
        const block = P.iceBlock(rand);
        const scale = 0.6 + rand() * 2.4;
        block.scale.set(scale, scale * (0.6 + rand() * 0.8), scale);
        block.position.y = scale * 0.25;
        return block;
      });
      scatter(group, rand, 6, 12, 26, () => {
        const shard = P.crystal(rand, 0x8cd9ff);
        shard.scale.setScalar(0.8 + rand());
        return shard;
      });
      group.add(P.aurora(rand));
    },
  },
  {
    name: 'Prairie',
    sky: { top: 0x2e6ba8, mid: 0x8cc4e8, bottom: 0xfff0c4 },
    fog: { color: 0xc4d9c4, density: 0.009 },
    hemi: { sky: 0xd9ecff, ground: 0x4a6b35 },
    sun: { color: 0xfff5d9, scale: 30, height: 24 },
    terrain: { low: 0x4a7a35, high: 0x8cb055, amp: 3, hillStart: 13, hillEnd: 60 },
    clouds: { count: 30, tint: 0xffffff, opacity: 0.45, height: 16 },
    particles: { count: 140, color: 0xfff0b0, size: 0.04, opacity: 0.55, ySpeed: 0.08, drift: 0.06, height: 4 },
    build(group, rand) {
      group.add(P.grassField(rand, 550, 0x5c8c3d, 15, { tall: true }));
      group.add(P.flowerField(rand, 320, 14));
      scatter(group, rand, 7, 10, 26, () => {
        const tree = P.broadleaf(rand, 0x4a8c3d, 0x5c4230);
        tree.scale.setScalar(1.1 + rand() * 1.3);
        return tree;
      });
      scatter(group, rand, 5, 12, 28, () => {
        const boulder = P.rock(rand, 0x8c9d8c, 0x2e3833);
        const scale = 0.4 + rand() * 0.9;
        boulder.scale.setScalar(scale);
        boulder.position.y = scale * 0.3;
        return boulder;
      });
    },
  },
  {
    name: 'Jungle',
    sky: { top: 0x0d2e1d, mid: 0x2e6b4a, bottom: 0xc4e8a8 },
    fog: { color: 0x6b9d7a, density: 0.02 },
    hemi: { sky: 0xa8d9b0, ground: 0x14331d },
    sun: { color: 0xe8ffd9, scale: 26, height: 20 },
    terrain: { low: 0x1d4224, high: 0x3d7a35, amp: 5, hillStart: 14, hillEnd: 55 },
    // brume humide basse
    clouds: { count: 34, tint: 0xb0d9b8, opacity: 0.32, height: 4 },
    particles: { count: 200, color: 0xd9ffb0, size: 0.04, opacity: 0.5, ySpeed: 0.04, drift: 0.03, height: 4 },
    build(group, rand) {
      scatter(group, rand, 22, 7, 28, () => {
        const tree = P.jungleTree(rand, 0x2e7a3d, 0x4a3d2a);
        tree.scale.setScalar(0.9 + rand() * 1.1);
        return tree;
      });
      scatter(group, rand, 14, 6, 22, () => {
        const tree = P.broadleaf(rand, 0x3d8c4a, 0x3d3324);
        tree.scale.setScalar(0.8 + rand());
        return tree;
      });
      group.add(P.grassField(rand, 380, 0x2e6b30, 13, { tall: true }));
      group.add(P.flowerField(rand, 160, 12));
    },
  },
  {
    name: 'Médiéval',
    sky: { top: 0x1d2438, mid: 0x52618c, bottom: 0xd9a878 },
    fog: { color: 0x8c8ca0, density: 0.013 },
    hemi: { sky: 0xa8b0c4, ground: 0x3d4238 },
    sun: { color: 0xffc48c, scale: 30, height: 10 },
    terrain: { low: 0x33422e, high: 0x6b7a5c, amp: 3.5, hillStart: 15, hillEnd: 60 },
    clouds: { count: 24, tint: 0x9da0b0, opacity: 0.35, height: 13 },
    particles: { count: 110, color: 0xd9d0b0, size: 0.04, opacity: 0.4, ySpeed: 0.03, drift: 0.04, height: 4 },
    build(group, rand) {
      scatter(group, rand, 4, 10, 24, () => P.ruinTower(rand));
      scatter(group, rand, 2, 12, 20, () => P.stoneBridge(rand));
      scatter(group, rand, 9, 5, 18, () => P.torch(rand));
      scatter(group, rand, 8, 8, 26, () => {
        const tree = P.conifer(rand, 0x2e4a30, 0x3d3324);
        tree.scale.setScalar(1 + rand() * 1.4);
        return tree;
      });
      scatter(group, rand, 8, 10, 28, () => {
        const boulder = P.rock(rand, 0x6b6b60, 0x24241d);
        const scale = 0.5 + rand();
        boulder.scale.setScalar(scale);
        boulder.position.y = scale * 0.3;
        return boulder;
      });
      group.add(P.grassField(rand, 220, 0x4a5c35, 14));
    },
  },
  {
    name: 'Désert',
    sky: { top: 0x8c3d1d, mid: 0xd97a3d, bottom: 0xffd98c },
    fog: { color: 0xd9a878, density: 0.008 },
    hemi: { sky: 0xffd9a8, ground: 0x8c5c33 },
    sun: { color: 0xffe8b0, scale: 40, height: 16 },
    terrain: { low: 0xc48c4a, high: 0xf0c48c, amp: 5, hillStart: 12, hillEnd: 55 },
    clouds: { count: 8, tint: 0xf0d9b0, opacity: 0.2, height: 18 },
    // sable en suspension, dérive horizontale
    particles: { count: 180, color: 0xf0d9a8, size: 0.045, opacity: 0.4, ySpeed: 0.02, drift: 0.3, height: 3 },
    build(group, rand) {
      scatter(group, rand, 4, 16, 30, () => P.mesa(rand, 0xb0602e));
      scatter(group, rand, 18, 6, 26, () => {
        const plant = P.cactus(rand);
        plant.scale.setScalar(0.8 + rand() * 0.9);
        return plant;
      });
      scatter(group, rand, 10, 8, 28, () => {
        const boulder = P.rock(rand, 0xa06b3d, 0x33200d);
        const scale = 0.4 + rand() * 1.1;
        boulder.scale.setScalar(scale);
        boulder.position.y = scale * 0.3;
        return boulder;
      });
    },
  },
  {
    name: 'Volcanique',
    sky: { top: 0x140a0d, mid: 0x521d1d, bottom: 0xcc4a1d },
    fog: { color: 0x4a2420, density: 0.016 },
    hemi: { sky: 0x8c4a33, ground: 0x1d1414 },
    sun: { color: 0xff6a2e, scale: 30, height: 8 },
    terrain: { low: 0x1d181d, high: 0x4a3333, amp: 5, hillStart: 13, hillEnd: 55 },
    clouds: { count: 22, tint: 0x523833, opacity: 0.4, height: 11 },
    // cendres incandescentes qui montent
    particles: { count: 260, color: 0xff8c3d, size: 0.045, opacity: 0.75, ySpeed: 0.25, drift: 0.08, height: 7 },
    build(group, rand) {
      scatter(group, rand, 14, 7, 28, () => {
        const cluster = P.basaltCluster(rand);
        cluster.scale.setScalar(0.8 + rand() * 1.6);
        return cluster;
      });
      scatter(group, rand, 11, 5, 24, () => P.lavaFissure(rand));
      scatter(group, rand, 8, 9, 28, () => {
        const boulder = P.rock(rand, 0x2e2429, 0xcc3d0d);
        const scale = 0.6 + rand() * 1.4;
        boulder.scale.setScalar(scale);
        boulder.position.y = scale * 0.3;
        return boulder;
      });
    },
  },
  {
    name: 'Céleste',
    sky: { top: 0x0d0a24, mid: 0x3d2e6b, bottom: 0x8c6bb0 },
    fog: { color: 0x52427a, density: 0.014 },
    hemi: { sky: 0x8c7ab0, ground: 0x14102e },
    sun: null, // pas de soleil : lueur diffuse
    terrain: { low: 0x0d0a1d, high: 0x1d1438, amp: 1, hillStart: 20, hillEnd: 60 },
    clouds: { count: 40, tint: 0x8c6bb0, opacity: 0.35, height: 3 },
    particles: { count: 240, color: 0xc4a8ff, size: 0.05, opacity: 0.8, ySpeed: 0.06, drift: 0.05, height: 9 },
    build(group, rand) {
      // îles flottantes (pas de sol continu : le "sol" est un voile de brume)
      scatter(group, rand, 11, 6, 26, () => {
        const island = P.floatingIsland(rand, 0x33265c, 0x52427a);
        island.position.y = 2.5 + rand() * 6;
        island.userData.float = {
          base: island.position.y, phase: rand() * Math.PI * 2, amp: 0.3 + rand() * 0.5,
        };
        if (rand() > 0.35) {
          const shard = P.crystal(rand, 0xb08cff);
          shard.position.y = 0.3;
          shard.scale.setScalar(0.6 + rand() * 0.6);
          island.add(shard);
        }
        return island;
      });
      scatter(group, rand, 9, 5, 22, () => {
        const shard = P.crystal(rand, 0x8cb0ff);
        shard.scale.setScalar(0.8 + rand() * 1.4);
        return shard;
      });
    },
  },
  {
    name: 'Marécage',
    sky: { top: 0x101d14, mid: 0x33522e, bottom: 0x8ca060 },
    fog: { color: 0x52663d, density: 0.02 },
    hemi: { sky: 0x7a8c5c, ground: 0x1d2414 },
    sun: { color: 0xc4d98c, scale: 22, height: 9 },
    terrain: { low: 0x24331d, high: 0x4a5233, amp: 2.5, hillStart: 16, hillEnd: 60 },
    clouds: { count: 30, tint: 0x7a9d66, opacity: 0.3, height: 3.5 },
    // lucioles : petites lueurs chaudes au ras du sol
    particles: { count: 150, color: 0xffe88c, size: 0.06, opacity: 0.9, ySpeed: 0.02, drift: 0.06, height: 2.2 },
    build(group, rand) {
      group.add(P.waterDisc(0x33522e, 45, 0.5));
      scatter(group, rand, 22, 6, 28, () => {
        const tree = P.twistedTree(rand, 0x4a6b35, 0x33291d);
        tree.scale.setScalar(1.1 + rand() * 1.6);
        return tree;
      });
      scatter(group, rand, 8, 8, 24, () => {
        const boulder = P.rock(rand, 0x3d4a33, 0x141d10);
        const scale = 0.4 + rand() * 0.8;
        boulder.scale.setScalar(scale);
        boulder.position.y = scale * 0.25;
        return boulder;
      });
      group.add(P.grassField(rand, 260, 0x3d5228, 13, { tall: true }));
    },
  },
  {
    name: 'Récif tropical',
    sky: { top: 0x0d5c8c, mid: 0x3db0d9, bottom: 0xfff0c4 },
    fog: { color: 0x8cd0d9, density: 0.008 },
    hemi: { sky: 0xd9f5ff, ground: 0x3d8c8c },
    sun: { color: 0xfff8d9, scale: 34, height: 22 },
    terrain: { low: 0xd9b87a, high: 0xf0e0b0, amp: 2, hillStart: 12, hillEnd: 55 },
    clouds: { count: 26, tint: 0xffffff, opacity: 0.5, height: 15 },
    // embruns
    particles: { count: 160, color: 0xe8fbff, size: 0.045, opacity: 0.5, ySpeed: 0.12, drift: 0.12, height: 4 },
    build(group, rand) {
      group.add(P.waterDisc(0x2ea8b8, 60, 0.4, 0.04));
      scatter(group, rand, 14, 6, 26, () => {
        const tree = P.palm(rand, 0x2e8c4a, 0x8c6b42);
        tree.scale.setScalar(0.9 + rand() * 0.8);
        return tree;
      });
      scatter(group, rand, 14, 7, 26, () => {
        const cluster = P.coralCluster(rand);
        cluster.scale.setScalar(0.8 + rand() * 1);
        return cluster;
      });
      scatter(group, rand, 6, 10, 28, () => {
        const boulder = P.rock(rand, 0xd9c4a0, 0x524233);
        const scale = 0.5 + rand();
        boulder.scale.setScalar(scale);
        boulder.position.y = scale * 0.3;
        return boulder;
      });
    },
  },
];

/** Biome d'une année — stable, cycle sur les 10 quel que soit le nombre d'années. */
export function biomeForYear(year) {
  return BIOMES[((year % BIOMES.length) + BIOMES.length) % BIOMES.length];
}
