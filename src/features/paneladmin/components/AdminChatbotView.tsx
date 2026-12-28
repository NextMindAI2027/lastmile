import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  listChatbotQa,
  type AuthSession,
  type ChatbotQaEntry,
} from '../../../services/auth';
import {
  ALTERNATE_STEPS,
  MAIN_STEPS,
  SHIPMENT_TYPES,
  type ProcessStep,
} from '../../process/Process';
import ChatbotAiButton from '../../chatbot/ChatbotAiButton';
import ChatbotQaModal from '../../chatbot/ChatbotQaModal';
import {
  getCreationPublishContext,
  DASHBOARD_CHATBOT_CONTEXTS,
  DASHBOARD_CHATBOT_ROLES,
  dashboardRoleLabel,
  getCreationStepContext,
  getProcessStateContext,
  getProcessTransitionContext,
  type ChatbotContext,
  type DashboardChatbotRole,
} from '../../chatbot/context';
import './admin-chatbot.css';

type Props = {
  session: AuthSession;
};

const TYPE_ROUTES: Record<string, string> = {
  single_package: '/app/crear',
  multi_package: '/app/ruta',
  cargo_single: '/app/carga-un-viaje',
  cargo_multiple: '/app/multiplecargo',
};

const DASHBOARD_DESCRIPTIONS: Record<DashboardChatbotRole, string> = {
  remitente: 'Mis Paquetes Activos, filtros por estado, destinatario, búsqueda y tarjetas de envío del remitente.',
  transportista: 'Pujas, envíos disponibles, envíos asignados en tránsito y entregas del transportista.',
  receptor: 'Envíos pendientes por recibir, confirmaciones de recepción, devoluciones y alertas del receptor.',
};

const DASHBOARD_ROUTES: Record<DashboardChatbotRole, string> = {
  remitente: '/dashboardremitente',
  transportista: '/dashboardtransportista',
  receptor: '/dashboardreceptor',
};

function readableError(error: unknown): string {
  return error instanceof Error ? error.message : 'No fue posible cargar las preguntas y respuestas.';
}

function ProcessContextTimeline({
  steps,
  alternate = false,
  counts,
  onOpenContext,
}: {
  steps: ProcessStep[];
  alternate?: boolean;
  counts: Map<string, number>;
  onOpenContext: (context: ChatbotContext) => void;
}) {
  return (
    <ol className="chatbot-admin-timeline" aria-label={alternate ? 'Flujos alternos configurados' : 'Flujo principal configurado'}>
      {steps.map((step, index) => {
        const stateContext = getProcessStateContext(step.code);
        return (
          <li key={step.code} className={`chatbot-admin-step tone-${step.tone}`}>
            <div className="chatbot-admin-step-rail" aria-hidden="true">
              <span>{String(index + 1).padStart(2, '0')}</span>
            </div>
            <div className="chatbot-admin-step-card">
              <div className="chatbot-admin-step-head">
                <div className="chatbot-admin-step-heading">
                  <span className="chatbot-admin-kicker">
                    {alternate ? 'Flujo alterno' : 'Estado'} {String(index + 1).padStart(2, '0')}
                  </span>
                  <h4>
                    <code>{step.code}</code>
                    <span>{step.label}</span>
                  </h4>
                </div>
                <div className="chatbot-admin-step-tools">
                  <div className="chatbot-admin-actors" aria-label="Roles participantes">
                    {step.actors.map(actor => (
                      <span key={actor} className="chatbot-admin-actor">{actor}</span>
                    ))}
                  </div>
                  <ChatbotAiButton
                    onClick={() => onOpenContext(stateContext)}
                    ariaLabel={`Configurar preguntas de ayuda del estado ${step.code}`}
                    title={`Configurar preguntas de ayuda · ${stateContext.label}`}
                    count={counts.get(stateContext.key)}
                  />
                </div>
              </div>

              <p className="chatbot-admin-step-description">{step.description}</p>

              {step.transitions.length > 1 && (
                <p className="chatbot-admin-branch-hint">
                  El proceso continúa por una de estas transiciones:
                </p>
              )}

              {step.transitions.map(transition => {
                const transitionContext = getProcessTransitionContext(
                  step.code,
                  transition.to,
                  transition.via,
                );
                return (
                  <div key={`${step.code}-${transition.to}`} className="chatbot-admin-transition">
                    <div className="chatbot-admin-transition-head">
                      <div className="chatbot-admin-transition-title">
                        <span className="chatbot-admin-arrow" aria-hidden="true">→</span>
                        <div>
                          <span className="chatbot-admin-kicker">Transición a</span>
                          <div>
                            <code>{transition.to}</code>
                            <strong>{transition.via}</strong>
                          </div>
                        </div>
                      </div>
                      <ChatbotAiButton
                        onClick={() => onOpenContext(transitionContext)}
                        ariaLabel={`Configurar preguntas de ayuda de la transición ${step.code} a ${transition.to}`}
                        title={`Configurar preguntas de ayuda · ${transitionContext.label}`}
                        count={counts.get(transitionContext.key)}
                      />
                    </div>
                    <p className="chatbot-admin-transition-description">{transition.description}</p>
                    <div className="chatbot-admin-transition-meta">
                      <div className="chatbot-admin-actors" aria-label="Roles que ejecutan la transición">
                        {transition.actors.map(actor => (
                          <span key={actor} className="chatbot-admin-actor">{actor}</span>
                        ))}
                      </div>
                      <div className="chatbot-admin-functions">
                        <span className="chatbot-admin-functions-label">Funcionalidades</span>
                        {transition.functionality.map(feature => (
                          <span key={feature} className="chatbot-admin-function">{feature}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}

              {step.terminalNote && (
                <div className="chatbot-admin-terminal">
                  <strong>Sin transición posterior</strong>
                  <p>{step.terminalNote}</p>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function AdminChatbotView({ session }: Props) {
  const [entries, setEntries] = useState<ChatbotQaEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTypeId, setSelectedTypeId] = useState(SHIPMENT_TYPES[0].id);
  const [selectedContext, setSelectedContext] = useState<ChatbotContext | null>(null);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listChatbotQa(session);
      setEntries(Array.isArray(data) ? data : []);
    } catch (caught) {
      setError(readableError(caught));
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of entries) {
      map.set(entry.context_key, (map.get(entry.context_key) ?? 0) + 1);
    }
    return map;
  }, [entries]);

  const configuredContexts = useMemo(() => {
    const keys = new Set(entries.map(entry => entry.context_key));
    return keys.size;
  }, [entries]);

  const activeType = SHIPMENT_TYPES.find(type => type.id === selectedTypeId) ?? SHIPMENT_TYPES[0];
  const publishContext = getCreationPublishContext(activeType.id);

  return (
    <div className="glass-card chatbot-admin-view">
      <div className="card-header chatbot-admin-top">
        <div>
          <div className="card-title">
            <span className="icon">🤖</span>
            <span>Contextos del chatbot</span>
          </div>
          <div className="card-subtitle">
            Configura preguntas y respuestas por cada paso, transición y lista de envíos. El chatbot consulta
            primero estas respuestas según el contexto donde se active.
          </div>
        </div>
        <div className="chatbot-admin-summary">
          <span className="chatbot-admin-summary-chip">{entries.length} respuestas</span>
          <span className="chatbot-admin-summary-chip">{configuredContexts} contextos con Q&amp;A</span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void loadEntries()}
            disabled={loading}
          >
            {loading ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>
      </div>

      {error && (
        <div className="chatbot-admin-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost" onClick={() => void loadEntries()}>
            Reintentar
          </button>
        </div>
      )}

      <div className="chatbot-admin-body">
        <section className="chatbot-admin-section" aria-labelledby="chatbotAdminCreationTitle">
          <div className="chatbot-admin-section-head">
            <div>
              <span className="chatbot-admin-kicker">Inicio del flujo</span>
              <h3 id="chatbotAdminCreationTitle">Selección y creación del envío</h3>
            </div>
            <span className="chatbot-admin-section-count">4 tipos</span>
          </div>
          <p className="chatbot-admin-note">
            Antes de EN_PUJA, el remitente elige el tipo de envío y completa 5 pasos. Cada paso y la
            publicación tienen su propio botón de ayuda para cargar preguntas y respuestas.
          </p>

          <div className="chatbot-admin-type-tabs" role="tablist" aria-label="Tipos de envío">
            {SHIPMENT_TYPES.map(type => {
              const selected = type.id === activeType.id;
              return (
                <button
                  key={type.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`chatbot-admin-type-tab${selected ? ' is-selected' : ''}`}
                  onClick={() => setSelectedTypeId(type.id)}
                >
                  <strong>{type.title}</strong>
                  <span>{type.short}</span>
                </button>
              );
            })}
          </div>

          <div className="chatbot-admin-type-panel">
            <div className="chatbot-admin-type-head">
              <div>
                <h4>{activeType.title}</h4>
                <p>{activeType.description}</p>
                <small>{activeType.note}</small>
              </div>
              <a
                className="btn btn-ghost chatbot-admin-open-link"
                href={TYPE_ROUTES[activeType.id] ?? '/app/crear'}
                target="_blank"
                rel="noreferrer"
              >
                Abrir formulario
              </a>
            </div>

            <ol className="chatbot-admin-creation-steps">
              {activeType.steps.map((step, index) => {
                const stepNumber = index + 1;
                const stepContext = getCreationStepContext(activeType.id, stepNumber);
                return (
                  <li key={step.title} className="chatbot-admin-creation-step">
                    <span className="chatbot-admin-creation-num" aria-hidden="true">{stepNumber}</span>
                    <div className="chatbot-admin-creation-copy">
                      <strong>{step.title}</strong>
                      <span>{step.detail}</span>
                    </div>
                    <ChatbotAiButton
                      onClick={() => setSelectedContext(stepContext)}
                      ariaLabel={`Configurar preguntas de ayuda del paso ${stepNumber} de ${activeType.title}`}
                      title={`Configurar preguntas de ayuda · ${stepContext.label}`}
                      count={counts.get(stepContext.key)}
                    />
                  </li>
                );
              })}
            </ol>

            <div className="chatbot-admin-publish">
              <div className="chatbot-admin-transition-head">
                <div className="chatbot-admin-transition-title">
                  <span className="chatbot-admin-arrow" aria-hidden="true">→</span>
                  <div>
                    <span className="chatbot-admin-kicker">Transición a</span>
                    <div>
                      <code>EN_PUJA</code>
                      <strong>{activeType.publishLabel}</strong>
                    </div>
                  </div>
                </div>
                <ChatbotAiButton
                  onClick={() => setSelectedContext(publishContext)}
                  ariaLabel={`Configurar preguntas de ayuda de la publicación de ${activeType.title}`}
                  title={`Configurar preguntas de ayuda · ${publishContext.label}`}
                  count={counts.get(publishContext.key)}
                />
              </div>
              <p className="chatbot-admin-transition-description">{activeType.publishDetail}</p>
            </div>
          </div>
        </section>

        <section className="chatbot-admin-section" aria-labelledby="chatbotAdminMainTitle">
          <div className="chatbot-admin-section-head">
            <div>
              <span className="chatbot-admin-kicker">Recorrido principal</span>
              <h3 id="chatbotAdminMainTitle">Flujo del envío</h3>
            </div>
            <span className="chatbot-admin-section-count">5 estados</span>
          </div>
          <p className="chatbot-admin-note">
            Cada estado y cada transición del flujo principal tiene su botón de ayuda. Las preguntas
            responden únicamente dentro del estado o transición donde fueron configuradas.
          </p>
          <ProcessContextTimeline
            steps={MAIN_STEPS}
            counts={counts}
            onOpenContext={setSelectedContext}
          />
        </section>

        <section className="chatbot-admin-section" aria-labelledby="chatbotAdminAlternateTitle">
          <div className="chatbot-admin-section-head">
            <div>
              <span className="chatbot-admin-kicker">Ramas y contingencias</span>
              <h3 id="chatbotAdminAlternateTitle">Devoluciones, incidentes y cierres</h3>
            </div>
            <span className="chatbot-admin-section-count">7 estados</span>
          </div>
          <p className="chatbot-admin-note">
            Estados alternos activados desde EN_TRANSITO o por automatizaciones del sistema. También
            cuentan con botón de ayuda por estado y por transición.
          </p>
          <ProcessContextTimeline
            steps={ALTERNATE_STEPS}
            alternate
            counts={counts}
            onOpenContext={setSelectedContext}
          />
        </section>

        <section className="chatbot-admin-section" aria-labelledby="chatbotAdminDashboardsTitle">
          <div className="chatbot-admin-section-head">
            <div>
              <span className="chatbot-admin-kicker">Listas de envíos</span>
              <h3 id="chatbotAdminDashboardsTitle">Dashboards por perfil</h3>
            </div>
            <span className="chatbot-admin-section-count">3 perfiles</span>
          </div>
          <p className="chatbot-admin-note">
            Agrega preguntas y respuestas para la lista de envíos que ve cada perfil. Si el chatbot se
            activa en el dashboard del remitente, solo consultará el contexto del remitente.
          </p>
          <div className="chatbot-admin-dashboard-grid">
            {DASHBOARD_CHATBOT_ROLES.map(role => {
              const context = DASHBOARD_CHATBOT_CONTEXTS[role];
              return (
                <article key={role} className="chatbot-admin-dashboard-card">
                  <div className="chatbot-admin-dashboard-head">
                    <div>
                      <span className="chatbot-admin-kicker">{dashboardRoleLabel(role)}</span>
                      <h4>{context.label}</h4>
                    </div>
                    <ChatbotAiButton
                      onClick={() => setSelectedContext(context)}
                      ariaLabel={`Configurar preguntas de ayuda del dashboard ${dashboardRoleLabel(role)}`}
                      title={`Configurar preguntas de ayuda · ${context.label}`}
                      count={counts.get(context.key)}
                    />
                  </div>
                  <p>{DASHBOARD_DESCRIPTIONS[role]}</p>
                  <div className="chatbot-admin-dashboard-foot">
                    <code>{context.key}</code>
                    <a
                      className="chatbot-admin-open-link"
                      href={DASHBOARD_ROUTES[role]}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Abrir dashboard
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>

      {selectedContext && (
        <ChatbotQaModal
          session={session}
          context={selectedContext}
          onClose={() => setSelectedContext(null)}
          onChanged={() => void loadEntries()}
        />
      )}
    </div>
  );
}
