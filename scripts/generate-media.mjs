// Génère de vrais fichiers médias de test dans public/media/ :
// 12 images JPEG, 2 vidéos MP4 (ffmpeg-static) et 2 sons WAV.
// Usage : node scripts/generate-media.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import jpeg from 'jpeg-js';
import ffmpegPath from 'ffmpeg-static';

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'media');
mkdirSync(outDir, { recursive: true });

// ---------- Images : dégradé + cercles translucides, palette par index ----------
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] :
    h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

function makePhoto(index) {
  const width = 1024, height = 768;
  const data = Buffer.alloc(width * height * 4);
  const hue = (index * 47) % 360;
  const from = hslToRgb(hue, 0.5, 0.42);
  const to = hslToRgb(hue + 70, 0.55, 0.2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = (x / width + y / height) / 2;
      const i = (y * width + x) * 4;
      data[i] = from[0] + (to[0] - from[0]) * t;
      data[i + 1] = from[1] + (to[1] - from[1]) * t;
      data[i + 2] = from[2] + (to[2] - from[2]) * t;
      data[i + 3] = 255;
    }
  }
  // cercles translucides pseudo-aléatoires déterministes
  for (let n = 0; n < 12; n++) {
    const cx = ((index * 131 + n * 379) % width);
    const cy = ((index * 89 + n * 233) % height);
    const radius = 50 + ((n * 97 + index * 31) % 130);
    const [cr, cg, cb] = hslToRgb(hue + n * 25, 0.6, 0.6);
    const alpha = 0.16;
    for (let y = Math.max(0, cy - radius); y < Math.min(height, cy + radius); y++) {
      for (let x = Math.max(0, cx - radius); x < Math.min(width, cx + radius); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > radius * radius) continue;
        const i = (y * width + x) * 4;
        data[i] = data[i] * (1 - alpha) + cr * alpha;
        data[i + 1] = data[i + 1] * (1 - alpha) + cg * alpha;
        data[i + 2] = data[i + 2] * (1 - alpha) + cb * alpha;
      }
    }
  }
  return jpeg.encode({ data, width, height }, 85).data;
}

for (let i = 0; i < 12; i++) {
  const file = path.join(outDir, `photo-${String(i + 1).padStart(2, '0')}.jpg`);
  writeFileSync(file, makePhoto(i));
  console.log('écrit', file);
}

// ---------- Sons : carillons WAV synthétisés ----------
function makeChime(noteSets) {
  const sampleRate = 22050;
  const duration = 6;
  const total = sampleRate * duration;
  const samples = new Float32Array(total);
  noteSets.forEach((freq, n) => {
    const start = Math.floor(n * 0.7 * sampleRate);
    for (let i = 0; i < sampleRate * 2.5 && start + i < total; i++) {
      const t = i / sampleRate;
      samples[start + i] += Math.sin(2 * Math.PI * freq * t) * 0.22 * Math.exp(-1.8 * t);
      samples[start + i] += Math.sin(2 * Math.PI * freq * 2 * t) * 0.06 * Math.exp(-2.6 * t);
    }
  });
  const buffer = Buffer.alloc(44 + total * 2);
  buffer.write('RIFF', 0); buffer.writeUInt32LE(36 + total * 2, 4); buffer.write('WAVE', 8);
  buffer.write('fmt ', 12); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22); buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36); buffer.writeUInt32LE(total * 2, 40);
  for (let i = 0; i < total; i++) {
    buffer.writeInt16LE(Math.max(-1, Math.min(1, samples[i])) * 32767, 44 + i * 2);
  }
  return buffer;
}

writeFileSync(path.join(outDir, 'audio-01.wav'), makeChime([523.25, 659.25, 783.99, 1046.5]));
writeFileSync(path.join(outDir, 'audio-02.wav'), makeChime([440, 554.37, 659.25, 880]));
console.log('écrit audio-01.wav, audio-02.wav');

// ---------- Vidéos : motifs animés générés par ffmpeg (filtres lavfi) ----------
function makeVideo(filename, videoFilter, tone) {
  execFileSync(ffmpegPath, [
    '-y',
    '-f', 'lavfi', '-i', videoFilter,
    '-f', 'lavfi', '-i', `sine=frequency=${tone}:duration=8`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'fast',
    '-c:a', 'aac', '-shortest', '-movflags', '+faststart',
    path.join(outDir, filename),
  ], { stdio: 'inherit' });
}

makeVideo('video-01.mp4', 'gradients=size=640x480:duration=8:speed=0.08', 330);
makeVideo('video-02.mp4', 'testsrc2=size=640x480:duration=8:rate=24', 262);
console.log('écrit video-01.mp4, video-02.mp4');
