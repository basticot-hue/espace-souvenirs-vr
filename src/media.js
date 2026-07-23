// Utilitaires médias : résolution d'URL et gestion audio WebAudio.
// Le WebAudio permet de piloter le volume (aperçus doux, lecture pleine)
// sans dépendre des politiques d'autoplay une fois le contexte débloqué.

export function mediaUrl(path) {
  return /^(https?:|blob:|data:)/.test(path) ? path : import.meta.env.BASE_URL + path;
}

export class AudioManager {
  constructor() {
    this.context = null;
    this.buffers = new Map();   // url -> AudioBuffer | Promise
    this.handles = new Set();
  }

  /** À appeler sur un geste utilisateur (clic, entrée en VR) pour débloquer l'audio. */
  unlock() {
    if (!this.context) {
      this.context = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.context.state === 'suspended') {
      this.context.resume().catch(() => {});
    }
  }

  async _getBuffer(url) {
    if (!this.buffers.has(url)) {
      const promise = fetch(url)
        .then((r) => r.arrayBuffer())
        .then((data) => this.context.decodeAudioData(data));
      this.buffers.set(url, promise);
    }
    return this.buffers.get(url);
  }

  /**
   * Joue un son en boucle au gain donné. Renvoie un handle { setGain, stop }.
   * Sans effet tant que unlock() n'a pas été appelé.
   */
  playLoop(url, gain = 0.5) {
    const handle = { _source: null, _gain: null, _stopped: false };
    handle.setGain = (value, ramp = 0.15) => {
      if (handle._gain && this.context) {
        handle._gain.gain.cancelScheduledValues(this.context.currentTime);
        handle._gain.gain.linearRampToValueAtTime(value, this.context.currentTime + ramp);
      }
      handle._target = value;
    };
    handle.stop = () => {
      handle._stopped = true;
      this.handles.delete(handle);
      if (handle._source) {
        try { handle._source.stop(); } catch { /* déjà arrêté */ }
        handle._source.disconnect();
        handle._gain.disconnect();
      }
    };
    handle._target = gain;
    if (!this.context) return handle;

    this._getBuffer(url).then((buffer) => {
      if (handle._stopped) return;
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gainNode = this.context.createGain();
      gainNode.gain.value = 0;
      gainNode.gain.linearRampToValueAtTime(handle._target, this.context.currentTime + 0.2);
      source.connect(gainNode).connect(this.context.destination);
      source.start();
      handle._source = source;
      handle._gain = gainNode;
      this.handles.add(handle);
    }).catch(() => {});
    return handle;
  }
}
