import { useCallback, useEffect, useRef, useState } from 'react';

export const MAX_VOICE_DURATION_MS = 30_000;
export const MAX_VOICE_NOTES_PER_ACTOR = 4;

export type VoiceRecorderStatus = 'idle' | 'requesting' | 'recording' | 'ready' | 'error';

export type VoiceRecording = {
  blob: Blob;
  durationMs: number;
  mimeType: string;
  previewUrl: string;
};

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
  'audio/mpeg',
];

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const candidate of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) return candidate;
    } catch {
      /* seguir con el siguiente formato */
    }
  }
  return '';
}

export function formatVoiceDuration(durationMs: number | null | undefined): string {
  const totalSeconds = Math.max(0, Math.round(Number(durationMs || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function recorderErrorMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Permiso de micrófono denegado. Habilita el micrófono para grabar notas de voz.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No se encontró un micrófono disponible en este dispositivo.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'El micrófono está siendo usado por otra aplicación.';
  }
  return 'No fue posible iniciar la grabación de la nota de voz.';
}

export default function useVoiceRecorder(onError?: (message: string) => void) {
  const [status, setStatus] = useState<VoiceRecorderStatus>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [recording, setRecording] = useState<VoiceRecording | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const sessionRef = useRef(0);
  const startedAtRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    stream.getTracks().forEach(track => track.stop());
    streamRef.current = null;
  }, []);

  const releasePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setRecording(null);
    setElapsedMs(0);
  }, []);

  const fail = useCallback((message: string) => {
    setStatus('error');
    setError(message);
    onErrorRef.current?.(message);
  }, []);

  const start = useCallback(async () => {
    if (status === 'requesting' || status === 'recording') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      fail('Tu navegador no permite grabar notas de voz.');
      return;
    }
    const session = ++sessionRef.current;
    setError(null);
    setStatus('requesting');
    releasePreview();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (session !== sessionRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current = stream;
      const preferredMime = pickMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      startedAtRef.current = performance.now();
      setElapsedMs(0);

      recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        if (session !== sessionRef.current) return;
        clearTimer();
        stopStream();
        mediaRecorderRef.current = null;
        fail('No fue posible grabar la nota de voz.');
      };
      recorder.onstop = () => {
        if (session !== sessionRef.current) return;
        clearTimer();
        stopStream();
        mediaRecorderRef.current = null;
        const duration = Math.min(
          MAX_VOICE_DURATION_MS,
          Math.max(1, Math.round(performance.now() - startedAtRef.current)),
        );
        const mimeType = recorder.mimeType || preferredMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        if (!blob.size) {
          setStatus('idle');
          setElapsedMs(0);
          fail('No se pudo capturar el audio. Intenta grabar nuevamente.');
          return;
        }
        const previewUrl = URL.createObjectURL(blob);
        previewUrlRef.current = previewUrl;
        setElapsedMs(duration);
        setRecording({ blob, durationMs: duration, mimeType, previewUrl });
        setStatus('ready');
      };

      recorder.start(250);
      setStatus('recording');

      timerRef.current = window.setInterval(() => {
        if (session !== sessionRef.current) return;
        const elapsed = performance.now() - startedAtRef.current;
        setElapsedMs(Math.min(elapsed, MAX_VOICE_DURATION_MS));
        if (elapsed >= MAX_VOICE_DURATION_MS && recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            /* el evento onstop limpiará el estado */
          }
        }
      }, 100);
    } catch (cause) {
      clearTimer();
      stopStream();
      mediaRecorderRef.current = null;
      fail(recorderErrorMessage(cause));
    }
  }, [clearTimer, fail, releasePreview, status, stopStream]);

  const stop = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;
    try {
      recorder.stop();
    } catch {
      setStatus('error');
      setError('No fue posible finalizar la grabación.');
    }
  }, []);

  const reset = useCallback(() => {
    sessionRef.current += 1;
    clearTimer();
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        /* ignorar */
      }
    }
    stopStream();
    releasePreview();
    setError(null);
    setStatus('idle');
  }, [clearTimer, releasePreview, stopStream]);

  useEffect(() => () => {
    sessionRef.current += 1;
    clearTimer();
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        /* ignorar */
      }
    }
    stopStream();
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, [clearTimer, stopStream]);

  return {
    status,
    elapsedMs,
    recording,
    error,
    start,
    stop,
    reset,
  };
}
