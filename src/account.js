import { supabase } from './supabaseClient.js';

// Petit widget de compte (coin bas-gauche du HUD 2D, hors session VR).
// Se connecter « une fois » dans le navigateur du casque : la session est
// mémorisée, l'app recharge alors les vrais souvenirs.

export function initAccount(source, memoryCount) {
  const root = document.getElementById('account');
  if (!root) return;

  const statusEl = document.getElementById('account-status');
  const toggleBtn = document.getElementById('account-toggle');
  const form = document.getElementById('account-form');
  const emailInput = document.getElementById('account-email');
  const passwordInput = document.getElementById('account-password');
  const submitBtn = document.getElementById('account-submit');
  const msgEl = document.getElementById('account-msg');

  if (source === 'supabase') {
    statusEl.textContent = `Mes souvenirs · ${memoryCount}`;
    statusEl.classList.add('live');
    toggleBtn.textContent = 'Déconnexion';
    toggleBtn.addEventListener('click', async () => {
      await supabase.auth.signOut();
      location.reload();
    });
  } else {
    statusEl.textContent = `Données de test · ${memoryCount}`;
    toggleBtn.textContent = 'Se connecter';
    toggleBtn.addEventListener('click', () => {
      form.classList.toggle('hidden');
    });
    submitBtn.addEventListener('click', async () => {
      msgEl.textContent = 'Connexion…';
      const { error } = await supabase.auth.signInWithPassword({
        email: emailInput.value.trim(),
        password: passwordInput.value,
      });
      if (error) {
        msgEl.textContent = `Échec : ${error.message}`;
      } else {
        location.reload(); // recharge avec les vrais souvenirs
      }
    });
  }
}
