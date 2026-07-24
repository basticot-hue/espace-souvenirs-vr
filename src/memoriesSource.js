import { supabase } from './supabaseClient.js';
import { generateTestMemories } from './testData.js';

// Source des souvenirs pour l'app VR.
// - Si connecté et des souvenirs existent dans Supabase → on les lit (URLs
//   signées, bucket privé).
// - Sinon (pas connecté, base vide, ou erreur réseau) → données de test.
// L'app n'est donc jamais bloquée, même sans configuration Google.

const SIGNED_URL_TTL = 60 * 60; // 1 h — largement suffisant pour une session

export async function loadMemories() {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      return { source: 'test', memories: generateTestMemories() };
    }

    const { data: rows, error } = await supabase
      .from('memories')
      .select('id, taken_at, type, storage_path, title, description, visited')
      .order('taken_at', { ascending: true });

    if (error || !rows || rows.length === 0) {
      return { source: 'test', memories: generateTestMemories() };
    }

    // URLs signées en lot pour le bucket privé
    const paths = rows.map((r) => r.storage_path);
    const { data: signed } = await supabase.storage
      .from('memories')
      .createSignedUrls(paths, SIGNED_URL_TTL);
    const urlByPath = new Map();
    (signed ?? []).forEach((entry, i) => {
      if (entry?.signedUrl) urlByPath.set(paths[i], entry.signedUrl);
    });

    const memories = rows.map((r) => ({
      id: r.id,
      taken_at: new Date(r.taken_at),
      type: r.type,
      url: urlByPath.get(r.storage_path),
      title: r.title,
      description: r.description,
      visited: r.visited,
    }));
    return { source: 'supabase', memories };
  } catch {
    return { source: 'test', memories: generateTestMemories() };
  }
}

/** Persiste le passage « visité » d'un souvenir (uniquement source Supabase). */
export async function persistVisited(memory) {
  if (!memory || memory._persisted) return;
  memory._persisted = true;
  try {
    await supabase.from('memories').update({ visited: true }).eq('id', memory.id);
  } catch {
    memory._persisted = false; // on réessaiera
  }
}
