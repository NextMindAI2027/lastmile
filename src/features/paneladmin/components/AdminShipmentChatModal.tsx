import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  getShipmentMessages,
  markShipmentMessagesRead,
  sendShipmentMessage,
  sendShipmentVoiceMessage,
  type AuthSession,
  type ChatMessageDto,
  type VisibleShipment,
} from '../../../services/auth';
import ChatMessageText from '../../../shared/chat/ChatMessageText';
import VoiceMessagePlayer from '../../../shared/chat/VoiceMessagePlayer';
import useVoiceRecorder, {
  formatVoiceDuration,
  MAX_VOICE_DURATION_MS,
  MAX_VOICE_NOTES_PER_ACTOR,
} from '../../../shared/chat/useVoiceRecorder';
import { errorMessage, initialsOf, roleLabel } from '../utils/paneladmin.helpers';
import { AdminStatusPill } from './AdminTableParts';

type Props = {
  session: AuthSession;
  shipment: VisibleShipment;
  onClose: () => void;
};

type AdminChatMessage = {
  id: string;
  own: boolean;
  senderName: string;
  role: string;
  text: string;
  time: string;
  date: string;
  kind: 'text' | 'voice';
  audioDurationMs: number | null;
};

const pad = (value: number) => String(value).padStart(2, '0');

function dateLabel(date: Date): string {
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return 'Hoy';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Ayer';
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
}

function roleTagClass(role: string): string {
  const normalized = role.trim().toLowerCase();
  if (normalized === 'transportista') return 'transportista';
  if (normalized === 'receptor') return 'receptor';
  if (normalized === 'administrador' || normalized === 'admin') return 'administrador';
  return 'remitente';
}

function roleText(role: string): string {
  const normalized = role.trim().toLowerCase();
  if (normalized === 'remitente' || normalized === 'transportista' || normalized === 'receptor'
    || normalized === 'administrador' || normalized === 'admin') {
    return roleLabel(normalized);
  }
  return 'Usuario';
}

function mapMessage(dto: ChatMessageDto, currentUserId: string): AdminChatMessage {
  const created = dto.created_at ? new Date(dto.created_at) : new Date();
  const validDate = Number.isNaN(created.getTime()) ? new Date() : created;
  const own = String(dto.author_id) === currentUserId;
  return {
    id: dto.id,
    own,
    senderName: own ? 'Tú' : dto.author_name || 'Usuario',
    role: dto.author_role || 'remitente',
    text: dto.body || '',
    time: `${pad(validDate.getHours())}:${pad(validDate.getMinutes())}`,
    date: dateLabel(validDate),
    kind: dto.kind === 'voice' ? 'voice' : 'text',
    audioDurationMs: dto.audio_duration_ms ?? null,
  };
}

export default function AdminShipmentChatModal({ session, shipment, onClose }: Props) {
  const currentUserId = String(session.user.id || '');

  const [messages, setMessages] = useState<AdminChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sendingVoice, setSendingVoice] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const {
    status: voiceStatus,
    elapsedMs: voiceElapsedMs,
    recording: voiceRecording,
    start: startVoice,
    stop: stopVoice,
    reset: resetVoice,
  } = useVoiceRecorder(message => setSendError(message));

  const mounted = useRef(true);
  const messageRequest = useRef(0);
  const pollBusy = useRef(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const closed = String(shipment.status || '').toUpperCase() === 'CERRADO';
  const ownVoiceCount = useMemo(
    () => messages.filter(message => message.kind === 'voice' && message.own).length,
    [messages],
  );
  const voiceLimitReached = ownVoiceCount >= MAX_VOICE_NOTES_PER_ACTOR;

  const loadMessages = useCallback(async (silent = false) => {
    const request = ++messageRequest.current;
    if (!silent) setLoading(true);
    try {
      const rows = await getShipmentMessages(session, shipment.id);
      if (!mounted.current || request !== messageRequest.current) return;
      setMessages((Array.isArray(rows) ? rows : []).map(dto => mapMessage(dto, currentUserId)));
      setError(null);
    } catch (loadError) {
      if (!mounted.current || request !== messageRequest.current) return;
      if (!silent) setError(errorMessage(loadError, 'No fue posible cargar el chat del envío'));
    } finally {
      if (mounted.current && request === messageRequest.current) setLoading(false);
    }
  }, [currentUserId, session, shipment.id]);

  useEffect(() => {
    mounted.current = true;
    void loadMessages();
    void markShipmentMessagesRead(session, shipment.id).catch(markError => {
      console.warn('No fue posible marcar el chat como leído:', markError);
    });
    return () => {
      mounted.current = false;
    };
  }, [loadMessages, session, shipment.id]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden || pollBusy.current) return;
      pollBusy.current = true;
      void loadMessages(true).finally(() => {
        pollBusy.current = false;
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [loadMessages]);

  useEffect(() => {
    const element = messagesRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const resizeInput = () => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 96)}px`;
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || sending || closed) return;
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    setSending(true);
    setSendError(null);
    try {
      await sendShipmentMessage(session, shipment.id, text, []);
      await loadMessages(true);
    } catch (sendFailure) {
      setInput(previous => previous || text);
      setSendError(errorMessage(sendFailure, 'No fue posible enviar el mensaje'));
    } finally {
      if (mounted.current) setSending(false);
    }
  };

  useEffect(() => {
    resetVoice();
  }, [resetVoice, shipment.id]);

  const startVoiceRecording = async () => {
    if (closed || sending || sendingVoice || voiceLimitReached) {
      if (voiceLimitReached) {
        setSendError(`Ya alcanzaste el límite de ${MAX_VOICE_NOTES_PER_ACTOR} notas de voz en este envío`);
      }
      return;
    }
    await startVoice();
  };

  const sendVoiceMessage = async () => {
    if (!voiceRecording || sendingVoice || closed) return;
    if (voiceLimitReached) {
      setSendError(`Ya alcanzaste el límite de ${MAX_VOICE_NOTES_PER_ACTOR} notas de voz en este envío`);
      resetVoice();
      return;
    }
    setSendingVoice(true);
    setSendError(null);
    try {
      await sendShipmentVoiceMessage(
        session,
        shipment.id,
        voiceRecording.blob,
        voiceRecording.durationMs,
      );
      resetVoice();
      await loadMessages(true);
    } catch (sendFailure) {
      setSendError(errorMessage(sendFailure, 'No fue posible enviar la nota de voz'));
    } finally {
      if (mounted.current) setSendingVoice(false);
    }
  };

  const participants = useMemo(() => {
    const rows: Array<{ role: string; label: string; name: string }> = [
      { role: 'remitente', label: 'Remitente', name: shipment.sender_name || 'Sin asignar' },
      { role: 'receptor', label: 'Receptor', name: shipment.recipient_name || 'Sin asignar' },
    ];
    if (shipment.carrier_name) {
      rows.splice(1, 0, { role: 'transportista', label: 'Transportista', name: shipment.carrier_name });
    }
    return rows;
  }, [shipment.carrier_name, shipment.recipient_name, shipment.sender_name]);

  let lastDate = '';

  return createPortal(
    <div
      className="admin-chat-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adminShipmentChatTitle"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="admin-chat-modal">
        <div className="admin-chat-header">
          <div className="admin-chat-header-icon" aria-hidden="true">💬</div>
          <div className="admin-chat-header-text">
            <h3 id="adminShipmentChatTitle">Chat del envío</h3>
            <div className="admin-chat-header-sub">
              <span className="package-id admin-strong">{shipment.code}</span>
              <span>•</span>
              <span>{shipment.origin} → {shipment.destination}</span>
            </div>
            <div className="admin-chat-header-meta">
              <AdminStatusPill status={shipment.status} />
            </div>
          </div>
          <button className="admin-chat-close" type="button" aria-label="Cerrar chat del envío" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="admin-chat-participants">
          {participants.map(participant => (
            <div className="admin-chat-participant" key={participant.role} title={participant.name}>
              <span className={`admin-chat-participant-avatar ${participant.role}`}>
                {initialsOf(participant.name)}
              </span>
              <span className="admin-chat-participant-name">{participant.name}</span>
              <span className="admin-chat-participant-role">{participant.label}</span>
            </div>
          ))}
        </div>

        <div className="admin-chat-messages" ref={messagesRef}>
          {loading && !messages.length ? (
            <div className="admin-chat-empty">
              <div className="admin-chat-empty-icon" aria-hidden="true">💬</div>
              <div className="admin-chat-empty-title">Cargando conversación…</div>
            </div>
          ) : error ? (
            <div className="admin-chat-empty">
              <div className="admin-chat-empty-icon" aria-hidden="true">⚠️</div>
              <div className="admin-chat-empty-title">No fue posible cargar el chat</div>
              <div className="admin-chat-empty-text">{error}</div>
              <button className="btn btn-ghost" type="button" onClick={() => void loadMessages()}>Reintentar</button>
            </div>
          ) : !messages.length ? (
            <div className="admin-chat-empty">
              <div className="admin-chat-empty-icon" aria-hidden="true">💭</div>
              <div className="admin-chat-empty-title">Sin mensajes aún</div>
              <div className="admin-chat-empty-text">Inicia la conversación con los participantes de este envío.</div>
            </div>
          ) : messages.map(message => {
            const showDivider = Boolean(message.date && message.date !== lastDate);
            if (message.date) lastDate = message.date;
            const tagClass = roleTagClass(message.role);
            return (
              <div key={message.id}>
                {showDivider && <div className="admin-chat-date-divider"><span>{message.date}</span></div>}
                <div className={`admin-chat-msg${message.own ? ' own' : ''}`}>
                  <div className={`admin-chat-avatar ${tagClass}`}>
                    {message.own ? initialsOf(session.user.name) : initialsOf(message.senderName)}
                  </div>
                  <div className="admin-chat-msg-body">
                    <div className="admin-chat-msg-sender">
                      {message.senderName}
                      <span className={`admin-chat-role ${tagClass}`}>{roleText(message.role)}</span>
                    </div>
                    <div className="admin-chat-bubble">
                      {message.kind === 'voice' ? (
                        <VoiceMessagePlayer
                          session={session}
                          shipmentId={shipment.id}
                          messageId={message.id}
                          durationMs={message.audioDurationMs}
                        />
                      ) : message.text ? (
                        <ChatMessageText className="admin-chat-text" text={message.text} />
                      ) : null}
                    </div>
                    <div className="admin-chat-msg-time">{message.time}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {sendError && <p className="admin-chat-error" role="alert">{sendError}</p>}

        {closed ? (
          <div className="admin-chat-closed">El envío está cerrado y no admite nuevos mensajes.</div>
        ) : (
          <div className="admin-chat-composer">
            {voiceStatus === 'requesting' || voiceStatus === 'recording' ? (
              <div className="voice-recorder-bar">
                <span className="voice-recording-dot" aria-hidden="true" />
                <div className="voice-recording-text">
                  <strong>{voiceStatus === 'requesting' ? 'Solicitando micrófono…' : 'Grabando nota de voz'}</strong>
                  <span>Máximo {formatVoiceDuration(MAX_VOICE_DURATION_MS)}</span>
                </div>
                <span className="voice-recording-timer">{formatVoiceDuration(voiceElapsedMs)}</span>
                {voiceStatus === 'recording' && (
                  <button
                    type="button"
                    className="voice-round-btn recording-stop"
                    onClick={stopVoice}
                    aria-label="Detener grabación"
                    title="Detener grabación"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <rect x="6" y="6" width="12" height="12" rx="2" />
                    </svg>
                  </button>
                )}
                <button
                  type="button"
                  className="voice-round-btn danger"
                  onClick={resetVoice}
                  aria-label="Cancelar grabación"
                  title="Cancelar grabación"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            ) : voiceStatus === 'ready' && voiceRecording ? (
              <div className="voice-preview-bar">
                <audio className="voice-preview-audio" controls src={voiceRecording.previewUrl} />
                <span className="voice-recording-timer">{formatVoiceDuration(voiceRecording.durationMs)}</span>
                <button
                  type="button"
                  className="voice-round-btn danger"
                  onClick={resetVoice}
                  disabled={sendingVoice}
                  aria-label="Descartar nota de voz"
                  title="Descartar nota de voz"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="voice-round-btn primary"
                  onClick={() => void sendVoiceMessage()}
                  disabled={sendingVoice || voiceLimitReached}
                  aria-label="Enviar nota de voz"
                  title="Enviar nota de voz"
                >
                  {sendingVoice ? (
                    <span className="voice-msg-spinner" aria-hidden="true" />
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <line x1="22" y1="2" x2="11" y2="13" />
                      <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  )}
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="voice-mic-btn"
                  onClick={() => void startVoiceRecording()}
                  disabled={sending || sendingVoice || voiceLimitReached}
                  aria-label={
                    voiceLimitReached
                      ? `Límite de ${MAX_VOICE_NOTES_PER_ACTOR} notas de voz alcanzado`
                      : 'Grabar nota de voz'
                  }
                  title={
                    voiceLimitReached
                      ? `Límite de ${MAX_VOICE_NOTES_PER_ACTOR} notas de voz alcanzado`
                      : 'Grabar nota de voz'
                  }
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="9" y="2" width="6" height="12" rx="3" />
                    <path d="M5 10a7 7 0 0 0 14 0" />
                    <line x1="12" y1="17" x2="12" y2="22" />
                    <line x1="8" y1="22" x2="16" y2="22" />
                  </svg>
                </button>
                <textarea
                  ref={textareaRef}
                  className="admin-chat-input"
                  placeholder="Escribe un mensaje al grupo del envío…"
                  rows={1}
                  value={input}
                  disabled={sending}
                  onChange={event => setInput(event.target.value)}
                  onInput={resizeInput}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      void sendMessage();
                    }
                  }}
                />
                <button
                  className="admin-chat-send"
                  type="button"
                  disabled={!input.trim() || sending}
                  aria-label="Enviar mensaje"
                  title="Enviar mensaje"
                  onClick={() => void sendMessage()}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
