import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from './supabaseConfig.js';

// Client Supabase partagé (app VR + page d'import). La session est persistée
// en localStorage → on ne se connecte qu'une fois par appareil (casque inclus).
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'souvenirs-auth',
  },
});
