import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  createChatbotQa,
  deleteChatbotQa,
  listChatbotQa,
  updateChatbotQa,
  type AuthSession,
  type ChatbotQaEntry,
} from '../../services/auth';
import type { ChatbotContext } from './context';
import HelpIcon from './HelpIcon';
import './chatbot.css';

type Props = {
  session: AuthSession;
  context: ChatbotContext;
  onClose: () => void;
  onChanged?: () => void;
};

function readableError(error: unknown): string {
  return error instanceof Error ? error.message : 'No fue posible guardar la información.';
}

export default function ChatbotQaModal({ session, context, onClose, onChanged }: Props) {
  const [entries, setEntries] = useState<ChatbotQaEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await listChatbotQa(session, context.key);
      setEntries(Array.isArray(data) ? data : []);
    } catch (error) {
      setLoadError(readableError(error));
    } finally {
      setLoading(false);
    }
  }, [context.key, session]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => questionRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [context.key]);

  const resetForm = () => {
    setQuestion('');
    setAnswer('');
    setEditingId(null);
    setFormError(null);
  };

  const startEdit = (entry: ChatbotQaEntry) => {
    setEditingId(entry.id);
    setQuestion(entry.question);
    setAnswer(entry.answer);
    setFormError(null);
    setNotice(null);
    questionRef.current?.focus();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanQuestion = question.trim();
    const cleanAnswer = answer.trim();
    if (cleanQuestion.length < 2) {
      setFormError('Escribe una pregunta de al menos 2 caracteres.');
      return;
    }
    if (cleanAnswer.length < 2) {
      setFormError('Escribe una respuesta de al menos 2 caracteres.');
      return;
    }
    setSaving(true);
    setFormError(null);
    setNotice(null);
    try {
      if (editingId) {
        await updateChatbotQa(session, editingId, {
          question: cleanQuestion,
          answer: cleanAnswer,
          context_label: context.label,
        });
        setNotice('Pregunta y respuesta actualizadas.');
      } else {
        await createChatbotQa(session, {
          context_key: context.key,
          context_label: context.label,
          question: cleanQuestion,
          answer: cleanAnswer,
        });
        setNotice('Pregunta y respuesta guardadas.');
      }
      resetForm();
      await loadEntries();
      onChanged?.();
    } catch (error) {
      setFormError(readableError(error));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: ChatbotQaEntry) => {
    const confirmed = window.confirm(
      `¿Eliminar la pregunta «${entry.question}» y su respuesta de este contexto?`,
    );
    if (!confirmed) return;
    setDeletingId(entry.id);
    setFormError(null);
    setNotice(null);
    try {
      await deleteChatbotQa(session, entry.id);
      if (editingId === entry.id) resetForm();
      setNotice('Pregunta y respuesta eliminadas.');
      await loadEntries();
      onChanged?.();
    } catch (error) {
      setLoadError(readableError(error));
    } finally {
      setDeletingId(null);
    }
  };

  return createPortal(
    <div
      className="chatbot-qa-overlay"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="chatbot-qa-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chatbotQaTitle"
        aria-describedby="chatbotQaSubtitle"
      >
        <header className="chatbot-qa-head">
          <div className="chatbot-qa-head-icon" aria-hidden="true"><HelpIcon /></div>
          <div className="chatbot-qa-heading">
            <span className="chatbot-eyebrow">Configuración de ayuda</span>
            <h3 id="chatbotQaTitle">Preguntas y respuestas del contexto</h3>
            <p id="chatbotQaSubtitle">
              Lo que guardes aquí será la primera fuente que consulte el chatbot cuando se active en esta ubicación.
            </p>
          </div>
          <button
            type="button"
            className="chatbot-close"
            aria-label="Cerrar configuración de preguntas y respuestas"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div className="chatbot-qa-body">
          <div className="chatbot-qa-context-card">
            <div>
              <span className="chatbot-qa-context-kicker">Contexto seleccionado</span>
              <strong>{context.label}</strong>
            </div>
            <code className="chatbot-qa-context-code">{context.key}</code>
          </div>

          <form className="chatbot-qa-form" onSubmit={event => void handleSubmit(event)}>
            <div className="chatbot-qa-form-head">
              <h4>{editingId ? 'Editar pregunta y respuesta' : 'Crear pregunta y respuesta'}</h4>
              {editingId && (
                <button type="button" className="chatbot-btn chatbot-btn-ghost" onClick={resetForm}>
                  Cancelar edición
                </button>
              )}
            </div>
            <label className="chatbot-qa-field">
              <span>Posible pregunta</span>
              <textarea
                ref={questionRef}
                value={question}
                onChange={event => setQuestion(event.target.value)}
                placeholder="Ej.: ¿Cómo consulto el estado de un envío?"
                rows={2}
                maxLength={500}
                disabled={saving}
              />
            </label>
            <label className="chatbot-qa-field">
              <span>Respuesta</span>
              <textarea
                value={answer}
                onChange={event => setAnswer(event.target.value)}
                placeholder="Escribe la respuesta que debe dar el chatbot para esta pregunta y contexto."
                rows={4}
                maxLength={4000}
                disabled={saving}
              />
            </label>
            {formError && <div className="chatbot-error" role="alert">{formError}</div>}
            {notice && <div className="chatbot-notice" role="status">{notice}</div>}
            <div className="chatbot-qa-actions">
              <button
                type="submit"
                className="chatbot-btn chatbot-btn-primary"
                disabled={saving || !question.trim() || !answer.trim()}
              >
                {saving ? 'Guardando...' : editingId ? 'Actualizar pregunta' : 'Guardar pregunta'}
              </button>
            </div>
          </form>

          <section className="chatbot-qa-list-section" aria-label="Preguntas guardadas en este contexto">
            <div className="chatbot-qa-list-head">
              <h4>Preguntas guardadas</h4>
              <span className="chatbot-qa-count">{entries.length}</span>
            </div>
            {loading && <div className="chatbot-qa-state">Cargando preguntas y respuestas...</div>}
            {!loading && loadError && (
              <div className="chatbot-error" role="alert">
                {loadError}
                <button type="button" className="chatbot-link-btn" onClick={() => void loadEntries()}>
                  Reintentar
                </button>
              </div>
            )}
            {!loading && !loadError && entries.length === 0 && (
              <div className="chatbot-qa-empty">
                Aún no hay preguntas guardadas para este contexto. Crea la primera con el formulario anterior.
              </div>
            )}
            {!loading && !loadError && entries.length > 0 && (
              <ul className="chatbot-qa-list">
                {entries.map(entry => (
                  <li key={entry.id} className="chatbot-qa-item">
                    <div className="chatbot-qa-item-copy">
                      <strong>{entry.question}</strong>
                      <p>{entry.answer}</p>
                    </div>
                    <div className="chatbot-qa-item-actions">
                      <button
                        type="button"
                        className="chatbot-btn chatbot-btn-ghost"
                        onClick={() => startEdit(entry)}
                        disabled={saving || deletingId === entry.id}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="chatbot-btn chatbot-btn-danger"
                        onClick={() => void handleDelete(entry)}
                        disabled={deletingId === entry.id}
                      >
                        {deletingId === entry.id ? 'Eliminando...' : 'Eliminar'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
