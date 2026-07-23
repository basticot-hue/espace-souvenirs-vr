// Données de test : ~60 souvenirs factices étalés sur 20 ans.
// Sera remplacé au bloc 3 par la lecture de la table `memories` dans Supabase.

// RNG déterministe pour que la disposition soit stable d'un chargement à l'autre
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TITLES = [
  'Anniversaire', 'Vacances à la mer', 'Randonnée', 'Repas de famille',
  'Concert', 'Premier jour', 'Balade en forêt', 'Fête entre amis',
  'Voyage', 'Noël', 'Match', 'Pique-nique', 'Neige', 'Plage au coucher du soleil',
  'Marché', 'Musée', 'Route des vins', 'Feu d’artifice', 'Baptême', 'Déménagement',
];

export function generateTestMemories() {
  const rand = mulberry32(20260723);
  const memories = [];
  const start = new Date(2006, 2, 12).getTime();
  const end = new Date(2026, 5, 30).getTime();

  // ~28 journées-clusters réparties irrégulièrement sur la période
  // (certaines proches, certaines séparées de plusieurs années)
  const dayCount = 28;
  const dayTimes = [];
  for (let i = 0; i < dayCount; i++) {
    // distribution irrégulière : paquets + trous
    const t = Math.pow(rand(), 1.4); // densifie le début, laisse des trous ensuite
    dayTimes.push(start + t * (end - start));
  }
  dayTimes.sort((a, b) => a - b);

  let id = 0;
  for (const dayTime of dayTimes) {
    const day = new Date(dayTime);
    day.setHours(0, 0, 0, 0);
    const perDay = 1 + Math.floor(rand() * 4); // 1 à 4 souvenirs par journée
    for (let j = 0; j < perDay; j++) {
      const takenAt = new Date(day.getTime() + (8 + rand() * 12) * 3600 * 1000);
      const roll = rand();
      const type = roll < 0.82 ? 'photo' : roll < 0.93 ? 'video' : 'audio';
      // Fichiers réels dans public/media/ (générés par scripts/generate-media.mjs).
      // Au bloc Google Photos, remplacés par les URLs signées Supabase.
      let url;
      if (type === 'photo') {
        url = `media/photo-${String((id % 12) + 1).padStart(2, '0')}.jpg`;
      } else if (type === 'video') {
        url = `media/video-${String((id % 2) + 1).padStart(2, '0')}.mp4`;
      } else {
        url = `media/audio-${String((id % 2) + 1).padStart(2, '0')}.wav`;
      }
      memories.push({
        id: `test-${id++}`,
        taken_at: takenAt,
        type,
        url,
        title: TITLES[Math.floor(rand() * TITLES.length)],
        description: null,
        visited: false,
      });
    }
  }

  // Année vedette pour le monde prototype : 2019, bien peuplée sur ses mois
  // (février, avril×2, mai, juin, juillet×3, août×2, septembre, octobre×2, décembre×2)
  const featured = [
    [1, 14, 'photo'], [3, 6, 'photo'], [3, 21, 'video'], [4, 11, 'photo'],
    [5, 2, 'audio'], [6, 13, 'photo'], [6, 14, 'photo'], [6, 27, 'video'],
    [7, 3, 'photo'], [7, 19, 'photo'], [8, 8, 'audio'], [9, 5, 'photo'],
    [9, 26, 'photo'], [11, 24, 'photo'], [11, 31, 'video'],
  ];
  for (const [month, day, type] of featured) {
    const takenAt = new Date(2019, month, day, Math.floor(9 + rand() * 11), 0, 0);
    let url;
    if (type === 'photo') {
      url = `media/photo-${String((id % 12) + 1).padStart(2, '0')}.jpg`;
    } else if (type === 'video') {
      url = `media/video-${String((id % 2) + 1).padStart(2, '0')}.mp4`;
    } else {
      url = `media/audio-${String((id % 2) + 1).padStart(2, '0')}.wav`;
    }
    memories.push({
      id: `test-${id++}`,
      taken_at: takenAt,
      type,
      url,
      title: TITLES[Math.floor(rand() * TITLES.length)],
      description: null,
      visited: false,
    });
  }

  return memories;
}

/** Année la plus peuplée — utilisée comme monde prototype. */
export function mostPopulatedYear(memories) {
  const counts = new Map();
  for (const m of memories) {
    const year = m.taken_at.getFullYear();
    counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}
