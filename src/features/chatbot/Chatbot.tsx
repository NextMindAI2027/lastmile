import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { askChatbot, getSession, type ChatbotRelatedQuestion } from '../../services/auth';
import { useActiveChatbotContext } from './useChatbotContext';
import {
  getFocusedChatbotControl,
  subscribeChatbotControlHelp,
  type ChatbotControlHelp,
} from './controlHelp';
import { getDashboardHelpText } from './dashboardHelp';
import HelpIcon from './HelpIcon';
import './chatbot.css';

type ChatMessage = {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  meta?: string;
  related?: ChatbotRelatedQuestion[];
};

function introMessage(): ChatMessage {
  return {
    id: 'intro',
    role: 'assistant',
    text: 'Hola. Soy el asistente de Envío Fácil',
  };
}

function dashboardHelpMessage(text: string): ChatMessage {
  return {
    id: 'dashboard-help',
    role: 'assistant',
    text,
    meta: 'Opciones de la lista',
  };
}

function initialMessages(contextKey: string, includeGreeting: boolean): ChatMessage[] {
  const messages = includeGreeting ? [introMessage()] : [];
  const helpText = getDashboardHelpText(contextKey);
  if (helpText) {
    messages.push(dashboardHelpMessage(helpText));
  }
  return messages;
}

function controlHelpMessage(control: ChatbotControlHelp, id: string): ChatMessage {
  const lines = [
    `Control: ${control.label}`,
    `Tipo de dato: ${control.tipo_dato}`,
    `Requerido: ${control.requerido ? 'Sí' : 'No'}`,
  ];
  if (control.paso) lines.push(`Paso: ${control.paso}`);
  lines.push(`Utilidad del dato: ${control.Utilidad_Dato_Control}`);
  return {
    id,
    role: 'assistant',
    text: lines.join('\n'),
    meta: 'Información del control',
  };
}

export default function Chatbot() {
  const context = useActiveChatbotContext();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const counterRef = useRef(0);
  const requestIdRef = useRef(0);
  const previousContextKeyRef = useRef<string | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const contextKey = context?.key ?? null;

  const appendControlHelp = useCallback((control: ChatbotControlHelp) => {
    counterRef.current += 1;
    const message = controlHelpMessage(control, `control-help-${counterRef.current}`);
    setOpen(true);
    setMessages(previous => [...previous, message]);
  }, []);

  useEffect(() => subscribeChatbotControlHelp(appendControlHelp), [appendControlHelp]);

  useEffect(() => {
    if (!contextKey) return;
    const previousContextKey = previousContextKeyRef.current;
    previousContextKeyRef.current = contextKey;
    requestIdRef.current += 1;
    if (previousContextKey === null) {
      setMessages(initialMessages(contextKey, true));
    } else if (previousContextKey !== contextKey) {
      setMessages(initialMessages(contextKey, false));
    }
    setInput('');
    setError(null);
    setSending(false);
  }, [contextKey]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const node = messagesRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, sending, open]);

  if (!context) return null;

  const session = getSession();
  if (!session) return null;

  const nextId = (prefix: string) => {
    counterRef.current += 1;
    return `${prefix}-${counterRef.current}`;
  };

  const sendPrompt = async (rawPrompt: string) => {
    const prompt = rawPrompt.trim();
    if (!prompt || sending) return;
    setInput('');
    setError(null);
    setMessages(previous => [...previous, { id: nextId('user'), role: 'user', text: prompt }]);
    setSending(true);
    const requestId = ++requestIdRef.current;
    try {
      const result = await askChatbot(session, {
        context_key: context.key,
        prompt,
        fallback_context_keys: context.fallbackKeys ?? [],
      });
      if (requestId !== requestIdRef.current) return;
      if (result.source === 'qa' && result.answer) {
        setMessages(previous => [
          ...previous,
          {
            id: nextId('assistant'),
            role: 'assistant',
            text: result.answer ?? '',
            meta: result.matched_question ? `Coincide con: ${result.matched_question}` : undefined,
          },
        ]);
      } else {
        setMessages(previous => [
          ...previous,
          {
            id: nextId('assistant'),
            role: 'assistant',
            text: 'No encontré una respuesta, intente con otra pregunta.',
            related: result.related_questions,
          },
        ]);
      }
    } catch (caught) {
      if (requestId !== requestIdRef.current) return;
      setError(
        caught instanceof Error
          ? caught.message
          : 'No fue posible consultar el chatbot en este momento.',
      );
    } finally {
      if (requestId === requestIdRef.current) setSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendPrompt(input);
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendPrompt(input);
    }
  };

  return (
    <>
      <button
        type="button"
        className="chatbot-fab"
        aria-label={`Abrir ayuda de ${context.label}`}
        title={`Abrir ayuda · ${context.label}`}
        onMouseDown={event => event.preventDefault()}
        onClick={() => {
          const focusedControl = getFocusedChatbotControl();
          if (focusedControl) {
            appendControlHelp(focusedControl);
          } else {
            setOpen(true);
          }
        }}
      >
        <HelpIcon />
      </button>

      {open &&
        createPortal(
          <div
            className="chatbot-overlay"
            onMouseDown={event => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <div
              ref={dialogRef}
              className="chatbot-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="chatbotTitle"
              aria-describedby="chatbotContextLabel"
            >
              <header className="chatbot-head">
                <div className="chatbot-avatar" aria-hidden="true"><HelpIcon /></div>
                <div className="chatbot-heading">
                  <span className="chatbot-eyebrow">Ayuda contextual</span>
                  <h3 id="chatbotTitle">Chatbot Envío Fácil</h3>
                  <p id="chatbotContextLabel">{context.label}</p>
                </div>
                <button
                  type="button"
                  className="chatbot-close"
                  aria-label="Cerrar chatbot"
                  onClick={() => setOpen(false)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </header>

              <div ref={messagesRef} className="chatbot-messages" role="log" aria-live="polite" aria-atomic="false">
                {messages.map(message => (
                  <div key={message.id} className={`chatbot-msg chatbot-msg-${message.role}`}>
                    <div className="chatbot-msg-bubble">
                      <span>{message.text}</span>
                      {message.meta && <small className="chatbot-msg-meta">{message.meta}</small>}
                    </div>
                    {message.related && message.related.length > 0 && (
                      <div className="chatbot-related" aria-label="Preguntas relacionadas">
                        {message.related.map(item => (
                          <button
                            key={item.id}
                            type="button"
                            className="chatbot-related-item"
                            onClick={() => void sendPrompt(item.question)}
                          >
                            {item.question}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {sending && (
                  <div className="chatbot-msg chatbot-msg-assistant" aria-live="polite">
                    <div className="chatbot-msg-bubble chatbot-typing">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                )}
              </div>

              {error && (
                <div className="chatbot-error" role="alert">{error}</div>
              )}

              <form className="chatbot-form" onSubmit={handleSubmit}>
                <label className="chatbot-sr-only" htmlFor="chatbotPrompt">Escribe tu pregunta</label>
                <textarea
                  id="chatbotPrompt"
                  className="chatbot-input"
                  rows={3}
                  value={input}
                  onChange={event => setInput(event.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Escribe tu pregunta para este contexto..."
                  autoComplete="off"
                  maxLength={1000}
                  disabled={sending}
                />
                <button
                  type="submit"
                  className="chatbot-send"
                  disabled={sending || !input.trim()}
                >
                  Enviar
                </button>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
