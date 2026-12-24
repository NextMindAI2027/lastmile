const LIENZO_SOUND_SRC = '/lienzo-cut-a.wav';

let lienzoAudio: HTMLAudioElement | null = null;

function getLienzoAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof window.Audio === 'undefined') return null;
  if (!lienzoAudio) {
    lienzoAudio = new window.Audio(LIENZO_SOUND_SRC);
    lienzoAudio.preload = 'auto';
  }
  return lienzoAudio;
}

export function preloadLienzoSound(): void {
  getLienzoAudio();
}

export function playLienzoSound(): void {
  const audio = getLienzoAudio();
  if (!audio) return;
  try {
    audio.currentTime = 0;
    const playback = audio.play();
    if (playback && typeof playback.catch === 'function') {
      void playback.catch(() => undefined);
    }
  } catch {
    // El navegador puede bloquear la reproducción automática; no es un error de negocio.
  }
}

if (typeof window !== 'undefined' && typeof window.Audio !== 'undefined') {
  preloadLienzoSound();
}
