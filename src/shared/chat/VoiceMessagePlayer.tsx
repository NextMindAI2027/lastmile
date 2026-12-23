import { useEffect, useRef, useState } from 'react';
import type { AuthSession } from '../../services/auth';
import { getShipmentMessageAudio } from '../../services/auth';
import { formatVoiceDuration } from './useVoiceRecorder';
import './voice.css';

type Props = {
  session: AuthSession | null;
  shipmentId: string;
  messageId: string;
  durationMs?: number | null;
};

export default function VoiceMessagePlayer({ session, shipmentId, messageId, durationMs }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [audioDurationMs, setAudioDurationMs] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => () => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, [messageId, shipmentId]);

  const loadAudio = async (): Promise<HTMLAudioElement | null> => {
    if (audioRef.current) return audioRef.current;
    if (!session) {
      setError('Sesión no disponible para reproducir el audio.');
      return null;
    }
    setLoading(true);
    setError(null);
    try {
      const blob = await getShipmentMessageAudio(session, shipmentId, messageId);
      const objectUrl = URL.createObjectURL(blob);
      objectUrlRef.current = objectUrl;
      const audio = new Audio(objectUrl);
      audio.preload = 'metadata';
      audio.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setAudioDurationMs(Math.round(audio.duration * 1000));
        }
      });
      audio.addEventListener('timeupdate', () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setProgress(Math.min(1, audio.currentTime / audio.duration));
        }
      });
      audio.addEventListener('play', () => setPlaying(true));
      audio.addEventListener('pause', () => setPlaying(false));
      audio.addEventListener('ended', () => {
        setPlaying(false);
        setProgress(0);
        audio.currentTime = 0;
      });
      audio.addEventListener('error', () => {
        setPlaying(false);
        setLoading(false);
        setError('No fue posible reproducir la nota de voz.');
      });
      audioRef.current = audio;
      return audio;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible cargar la nota de voz.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const togglePlay = async () => {
    if (loading) return;
    const audio = await loadAudio();
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
      } catch {
        setError('No fue posible reproducir la nota de voz.');
        setPlaying(false);
      }
    } else {
      audio.pause();
    }
  };

  const retry = () => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setProgress(0);
    setError(null);
    void togglePlay();
  };

  const totalDuration = audioDurationMs ?? (durationMs && durationMs > 0 ? durationMs : 0);

  return (
    <div className={`voice-msg-player${error ? ' has-error' : ''}`}>
      <button
        type="button"
        className="voice-msg-play"
        onClick={() => void togglePlay()}
        disabled={loading}
        aria-label={playing ? 'Pausar nota de voz' : 'Reproducir nota de voz'}
        title={playing ? 'Pausar' : 'Reproducir nota de voz'}
      >
        {loading ? (
          <span className="voice-msg-spinner" aria-hidden="true" />
        ) : playing ? (
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 8 5.5Z" />
          </svg>
        )}
      </button>
      <div className="voice-msg-track">
        <div className="voice-msg-label">
          <span>Nota de voz</span>
          <span>{formatVoiceDuration(totalDuration)}</span>
        </div>
        <div className="voice-msg-progress" aria-hidden="true">
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      </div>
      {error && (
        <button
          type="button"
          className="voice-msg-retry"
          onClick={retry}
          title={error}
          aria-label="Reintentar reproducción"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}
