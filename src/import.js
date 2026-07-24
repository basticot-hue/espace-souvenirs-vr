import { supabase } from './supabaseClient.js';
import { GOOGLE_CLIENT_ID, GOOGLE_PHOTOS_SCOPE } from './supabaseConfig.js';

// Page de configuration (hors casque) : login Supabase → OAuth Google →
// Google Photos Picker → téléchargement des médias via l'Edge Function.
// Le token Google et les baseUrl ne servent qu'ici ; le casque ne touche
// jamais Google, il lit uniquement Supabase.

const $ = (id) => document.getElementById(id);
const PICKER_API = 'https://photospicker.googleapis.com/v1';

let googleAccessToken = null;
let tokenClient = null;

// ---------- Authentification Supabase ----------

async function refreshAuthUI() {
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (session) {
    $('auth-form').classList.add('hidden');
    $('auth-done').classList.remove('hidden');
    $('auth-email').textContent = session.user.email ?? '';
    $('import-card').classList.remove('hidden');
    $('audio-card').classList.remove('hidden');
    if (!GOOGLE_CLIENT_ID) {
      $('import-status').innerHTML =
        '⚠️ OAuth Google non configuré (voir <code>src/supabaseConfig.js</code>).';
      $('pick-btn').disabled = true;
    }
  } else {
    $('auth-form').classList.remove('hidden');
    $('auth-done').classList.add('hidden');
    $('import-card').classList.add('hidden');
    $('audio-card').classList.add('hidden');
  }
}

$('login-btn').addEventListener('click', async () => {
  const email = $('email').value.trim();
  const password = $('password').value;
  $('auth-msg').textContent = 'Connexion…';
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  $('auth-msg').textContent = error ? `Échec : ${error.message}` : '';
  await refreshAuthUI();
});

$('signup-btn').addEventListener('click', async () => {
  const email = $('email').value.trim();
  const password = $('password').value;
  if (!email || password.length < 6) {
    $('auth-msg').textContent = 'E-mail requis + mot de passe ≥ 6 caractères.';
    return;
  }
  $('auth-msg').textContent = 'Création…';
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    $('auth-msg').textContent = `Échec : ${error.message}`;
  } else if (data.session) {
    $('auth-msg').textContent = 'Compte créé et connecté.';
    await refreshAuthUI();
  } else {
    $('auth-msg').textContent = 'Compte créé : valide le lien reçu par e-mail, puis connecte-toi.';
  }
});

$('logout-btn').addEventListener('click', async () => {
  await supabase.auth.signOut();
  googleAccessToken = null;
  await refreshAuthUI();
});

// ---------- OAuth Google (Google Identity Services) ----------

function ensureTokenClient() {
  if (tokenClient) return tokenClient;
  if (!window.google?.accounts?.oauth2) {
    throw new Error('Google Identity Services pas encore chargé, réessaie dans un instant.');
  }
  tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: GOOGLE_PHOTOS_SCOPE,
    callback: () => {}, // remplacé à chaque demande
  });
  return tokenClient;
}

function requestGoogleToken() {
  return new Promise((resolve, reject) => {
    const client = ensureTokenClient();
    client.callback = (resp) => {
      if (resp.error) reject(new Error(resp.error));
      else resolve(resp.access_token);
    };
    client.requestAccessToken({ prompt: googleAccessToken ? '' : 'consent' });
  });
}

// ---------- Journal ----------

function log(message, cls = '') {
  const line = document.createElement('div');
  if (cls) line.className = cls;
  line.textContent = message;
  $('log').prepend(line);
}

// ---------- Google Photos Picker ----------

async function pickerFetch(path, options = {}) {
  const res = await fetch(`${PICKER_API}/${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${googleAccessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Picker API ${res.status} : ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function createSession() {
  return pickerFetch('sessions', { method: 'POST', body: '{}' });
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function pollUntilPicked(sessionId, pollIntervalMs) {
  // On attend que l'utilisateur ait fini de sélectionner dans l'onglet Google
  for (;;) {
    const session = await pickerFetch(`sessions/${sessionId}`);
    if (session.mediaItemsSet) return;
    const interval = pollIntervalMs ?? 3000;
    await wait(Math.min(Math.max(interval, 2000), 6000));
  }
}

async function listMediaItems(sessionId) {
  const items = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({ sessionId, pageSize: '100' });
    if (pageToken) query.set('pageToken', pageToken);
    const page = await pickerFetch(`mediaItems?${query.toString()}`);
    for (const item of page.mediaItems ?? []) items.push(item);
    pageToken = page.nextPageToken ?? '';
  } while (pageToken);
  return items;
}

function parseDuration(ms) {
  return ms;
}

async function importOne(item) {
  const type = item.type === 'VIDEO' ? 'video' : 'photo';
  const file = item.mediaFile ?? {};
  const { data, error } = await supabase.functions.invoke('import-media', {
    body: {
      googleAccessToken,
      baseUrl: file.baseUrl,
      mimeType: file.mimeType,
      filename: file.filename,
      creationTime: item.createTime,
      googleMediaId: item.id,
      type,
    },
  });
  if (error) throw new Error(error.message);
  return data;
}

$('pick-btn').addEventListener('click', async () => {
  const btn = $('pick-btn');
  btn.disabled = true;
  $('import-status').textContent = 'Connexion à Google…';
  try {
    googleAccessToken = await requestGoogleToken();

    $('import-status').textContent = 'Ouverture du sélecteur Google Photos…';
    const session = await createSession();
    const picker = window.open(session.pickerUri, '_blank');
    if (!picker) log('Autorise les pop-ups puis rouvre le lien du sélecteur.', 'skip');
    log('Sélectionne tes photos/vidéos dans l’onglet Google Photos, puis valide.');

    const pollMs = session.pollingConfig?.pollInterval
      ? parseDuration(3000) : 3000;
    await pollUntilPicked(session.id, pollMs);

    $('import-status').textContent = 'Récupération de la sélection…';
    const items = await listMediaItems(session.id);
    if (items.length === 0) {
      $('import-status').textContent = 'Aucun élément sélectionné.';
      btn.disabled = false;
      return;
    }

    const progress = $('import-progress');
    progress.classList.remove('hidden');
    progress.max = items.length;
    progress.value = 0;

    let imported = 0;
    let skipped = 0;
    let failed = 0;
    for (const item of items) {
      const name = item.mediaFile?.filename ?? item.id;
      try {
        const result = await importOne(item);
        if (result?.imported) { imported++; log(`✓ ${name}`, 'ok'); }
        else { skipped++; log(`• ${name} (déjà importé)`, 'skip'); }
      } catch (err) {
        failed++;
        log(`✗ ${name} — ${err.message}`, 'err');
      }
      progress.value += 1;
      $('import-status').textContent =
        `${imported} importé(s), ${skipped} ignoré(s), ${failed} échec(s) / ${items.length}`;
    }
    log(`Terminé : ${imported} nouveaux souvenirs.`, 'ok');
  } catch (err) {
    $('import-status').textContent = `Erreur : ${err.message}`;
    log(err.message, 'err');
  } finally {
    btn.disabled = false;
  }
});

refreshAuthUI();
supabase.auth.onAuthStateChange(() => refreshAuthUI());
