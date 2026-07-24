// Configuration Supabase + Google (valeurs publiques, sans danger côté client).
// Le secret (service role) reste uniquement dans l'Edge Function côté serveur.

export const SUPABASE_URL = 'https://xpdkydpotfabvejtnfyq.supabase.co';

// Clé anon (publique). RLS protège les données ; l'accès réel exige un login.
export const SUPABASE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhwZGt5ZHBvdGZhYnZlanRuZnlxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ4NTQwOTQsImV4cCI6MjEwMDQzMDA5NH0.FJeLi8HX6lzJeHlfhFsWUIoo7iCJg9dkryeJrNwuzq0';

// ⚠️ À REMPLIR PAR WILL : OAuth Client ID « Web » créé dans Google Cloud Console
// (voir le guide de configuration). Tant qu'il est vide, l'import Google Photos
// est désactivé mais le reste de l'app fonctionne.
export const GOOGLE_CLIENT_ID = '';

// Scope minimal de la Google Photos Picker API (lecture des éléments choisis)
export const GOOGLE_PHOTOS_SCOPE =
  'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';
