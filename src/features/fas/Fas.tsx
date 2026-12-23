import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getSession, type UserRole } from '../../services/auth';
import './fas.css';

type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

type RoleFaqContent = {
  label: string;
  subtitle: string;
  items: FaqItem[];
};

const ROLE_FAQS: Record<UserRole, RoleFaqContent> = {
  remitente: {
    label: 'Remitente',
    subtitle: 'Respuestas sobre envíos, pujas, pagos, rutas y entregas.',
    items: [
      {
        id: 'remitente-crear-envio',
        question: '¿Cómo creo y publico un envío?',
        answer: 'En la opción Enviar completa origen, destino, datos del destinatario, descripción del paquete, valor declarado y forma de pago. Al publicarlo, el envío queda En Puja para recibir ofertas de transportistas.',
      },
      {
        id: 'remitente-pujas',
        question: '¿Cómo recibo y acepto pujas?',
        answer: 'Abre Envíos o Pujas para comparar ofertas por valor, tiempo de entrega, servicios y vehículos del transportista. Al aceptar una puja, el envío queda asignado y pasa a Pendiente de recogida.',
      },
      {
        id: 'remitente-pagos',
        question: '¿Cómo funcionan los pagos?',
        answer: 'Puedes acordar pago contra entrega o pago en recogida, con efectivo, transferencia o proveedor. La plataforma registra las condiciones acordadas y no realiza débitos automáticos con pasarela.',
      },
      {
        id: 'remitente-recogida',
        question: '¿Cómo preparo y confirmo la recogida?',
        answer: 'Con la puja aceptada, registra la evidencia de recogida y emite el QR de recogida. El transportista debe escanear un QR vigente para confirmar; después puedes validar la recogida desde el detalle del envío.',
      },
      {
        id: 'remitente-rutas',
        question: '¿Cómo creo una ruta con varios destinatarios?',
        answer: 'Usa Rutas o Múltiples paquetes para agregar destinatarios, paquetes, adjuntos y valores declarados. Publica la ruta para recibir pujas y acepta la oferta; podrás seguir cada parada desde Rutas.',
      },
      {
        id: 'remitente-seguimiento-devolucion',
        question: '¿Cómo hago seguimiento o gestiono una devolución?',
        answer: 'En Seguimiento e Historial consultas el timeline, el chat y las notificaciones. Si el receptor rechaza el paquete, el transportista gestiona la devolución y tú confirmas su recepción con el QR de devolución; después puedes cerrar el envío.',
      },
    ],
  },
  transportista: {
    label: 'Transportista',
    subtitle: 'Respuestas sobre pujas, recogidas, entregas, vehículos y cobros.',
    items: [
      {
        id: 'transportista-pujas',
        question: '¿Cómo encuentro cargas y envío pujas?',
        answer: 'En Rutas disponibles o en el inicio del transportista ves cargas y rutas publicadas. Envía tu oferta con valor y tiempo de entrega; el remitente decidirá si la acepta.',
      },
      {
        id: 'transportista-vehiculos',
        question: '¿Dónde consulto mis vehículos?',
        answer: 'En Configuración → Perfil → Vehículos ves los vehículos registrados con placa, tipo, capacidad, modelo, conductor y ayudante. Esta opción aparece solo para el rol transportista.',
      },
      {
        id: 'transportista-recogida',
        question: '¿Cómo confirmo la recogida?',
        answer: 'Solicita o escanea el QR de recogida del remitente. Al validarlo y confirmar, el envío pasa a En Tránsito y el QR deja de estar disponible.',
      },
      {
        id: 'transportista-entrega',
        question: '¿Cómo confirmo la entrega?',
        answer: 'El receptor confirma con su QR de entrega, checklist, firma y fotos. Si el destinatario no está registrado, usa Entrega a tercero con nombre, documento, teléfono, parentesco, ubicación, firma y foto.',
      },
      {
        id: 'transportista-incidentes',
        question: '¿Qué hago ante un incidente o devolución?',
        answer: 'Reporta el incidente desde el envío con tipo, severidad, descripción, ubicación y evidencia. Si el receptor rechaza la entrega, escanea y acepta la devolución con su QR y luego entrega el paquete al remitente.',
      },
      {
        id: 'transportista-cobros',
        question: '¿Cómo se calculan mis cobros?',
        answer: 'Las tarifas se aplican según tu cuenta Premium y el momento de pago del envío: la comisión de flete se liquida en recogida o entrega, y los servicios VAS se cobran por uso cuando superan el tope libre. Revisa el detalle en el recibo.',
      },
    ],
  },
  receptor: {
    label: 'Receptor',
    subtitle: 'Respuestas sobre confirmación de recepción, devoluciones y seguimiento.',
    items: [
      {
        id: 'receptor-confirmar',
        question: '¿Cómo confirmo la recepción?',
        answer: 'Abre el enlace o escanea el QR de entrega del transportista; completa el checklist, firma y adjunta fotos si aplica. Al confirmar, el envío pasa a Entregado.',
      },
      {
        id: 'receptor-sin-cuenta',
        question: '¿Qué pasa si no tengo cuenta?',
        answer: 'Si el remitente te registra como receptor no registrado, el transportista podrá hacer entrega a tercero con tus datos, firma, foto y ubicación; no necesitas iniciar sesión.',
      },
      {
        id: 'receptor-rechazo',
        question: '¿Qué hago si el paquete llegó en mal estado?',
        answer: 'No confirmes la recepción; usa la opción de rechazo/devolución para reportar el problema. El transportista aceptará la devolución y el remitente recibirá el paquete.',
      },
      {
        id: 'receptor-grupal',
        question: '¿Cómo recibo varios paquetes de una parada?',
        answer: 'Si tu parada de ruta agrupa varios paquetes, el QR grupal abre una confirmación para todos los paquetes de tu parada en un mismo formulario.',
      },
      {
        id: 'receptor-seguimiento',
        question: '¿Dónde veo tracking, chat y notificaciones?',
        answer: 'En tu dashboard, Seguimiento y Chat puedes revisar el estado, el timeline y los mensajes con el remitente y el transportista; las notificaciones importantes aparecen en la campana.',
      },
      {
        id: 'receptor-recibo',
        question: '¿Cómo descargo el recibo y califico?',
        answer: 'Con el envío entregado, abre Confirmación exitosa o el recibo para revisar y descargar el PDF y calificar al transportista. Solo verás los cobros correspondientes a tu propio usuario.',
      },
    ],
  },
  administrador: {
    label: 'Administrador',
    subtitle: 'Respuestas sobre usuarios, tarifas, cobros, rutas y configuración.',
    items: [
      {
        id: 'administrador-usuarios',
        question: '¿Cómo administro usuarios y transportadores bloqueados?',
        answer: 'En Usuarios crea, edita, activa o desactiva cuentas y cambia rol o tipo de cuenta. En Transportadores bloqueados puedes revisar y desbloquear transportadores para que vuelvan a pujar.',
      },
      {
        id: 'administrador-tarifas',
        question: '¿Cómo configuro tarifas y topes libres?',
        answer: 'En Gestión Tarifas administras comisiones, VAS, suscripciones y publicidad: valores, topes libres, TRM, asignaciones y tarifas por defecto. Los cambios aplican a los nuevos cálculos.',
      },
      {
        id: 'administrador-cobros',
        question: '¿Dónde reviso cobros y finanzas?',
        answer: 'En Cobros consultas el maestro de envíos con cargos y el detalle por actor; puedes generar cuentas de cobro por correo. En Liquidación y Recaudo ves el resumen financiero y las cuentas de cobro.',
      },
      {
        id: 'administrador-rutas-incidentes',
        question: '¿Cómo gestiono rutas e incidentes?',
        answer: 'En Rutas administras las rutas publicadas; en Apoyo incidente evalúas incidentes no críticos y activas una recogida de apoyo con notificación a conductores.',
      },
      {
        id: 'administrador-menu',
        question: '¿Cómo configuro el menú de la app?',
        answer: 'En Configuración → Menú activas o desactivas opciones de creación por rol, clase de cuenta (Freemium/Premium) y uso (Personal/Empresarial); los usuarios solo verán las opciones habilitadas.',
      },
      {
        id: 'administrador-metricas',
        question: '¿Dónde consulto métricas y auditoría?',
        answer: 'En Métricas y Métricas Estándar revisas los indicadores operativos; las acciones administrativas sensibles quedan registradas en la auditoría del sistema.',
      },
    ],
  },
};

function getAuthenticatedRole(): UserRole | null {
  const session = getSession();
  if (!session?.access_token) return null;
  const role = String(session.user.role || '').trim().toLowerCase() as UserRole;
  return role in ROLE_FAQS ? role : null;
}

export type FasProps = {
  open: boolean;
  onClose: () => void;
};

export function Fas({ open, onClose }: FasProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const role = open ? getAuthenticatedRole() : null;
  const content = role ? ROLE_FAQS[role] : null;

  useEffect(() => {
    if (!open) {
      setExpandedId(null);
      return;
    }
    const currentRole = getAuthenticatedRole();
    setExpandedId(currentRole ? ROLE_FAQS[currentRole].items[0]?.id ?? null : null);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => dialogRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fas-overlay"
      data-component="fas"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="fas-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fasTitle"
        aria-describedby="fasSubtitle"
        tabIndex={-1}
      >
        <header className="fas-head">
          <div className="fas-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <path d="M9.1 9a3 3 0 1 1 5.8 1c0 2-3 2-3 4" />
              <path d="M12 17h.01" />
            </svg>
          </div>
          <div className="fas-heading">
            <span className="fas-eyebrow">Ayuda</span>
            <h3 id="fasTitle">Preguntas frecuentes</h3>
            <p id="fasSubtitle">
              {content ? content.subtitle : 'Consulta las respuestas según tu rol de usuario.'}
            </p>
          </div>
          <button type="button" className="fas-close" aria-label="Cerrar preguntas frecuentes" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        {content && role ? (
          <>
            <div className="fas-context">
              <span className={`fas-role-badge role-${role}`}>{content.label}</span>
              <span className="fas-role-count">
                {content.items.length} preguntas para tu rol
              </span>
            </div>
            <div className="fas-list">
              {content.items.map((item, index) => {
                const isExpanded = expandedId === item.id;
                return (
                  <article className={`fas-item${isExpanded ? ' is-open' : ''}`} key={item.id}>
                    <h4 className="fas-question-heading">
                      <button
                        type="button"
                        id={`fas-question-${item.id}`}
                        className="fas-question"
                        aria-expanded={isExpanded}
                        aria-controls={`fas-answer-${item.id}`}
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      >
                        <span className="fas-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                        <span className="fas-question-text">{item.question}</span>
                        <span className="fas-chevron" aria-hidden="true">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m9 18 6-6-6-6" />
                          </svg>
                        </span>
                      </button>
                    </h4>
                    <div
                      id={`fas-answer-${item.id}`}
                      className="fas-answer"
                      role="region"
                      aria-labelledby={`fas-question-${item.id}`}
                      hidden={!isExpanded}
                    >
                      <p>{item.answer}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <div className="fas-empty" role="status">
            <p>
              {getSession()?.access_token
                ? 'No fue posible validar tu rol de usuario. Vuelve a iniciar sesión para consultar las preguntas frecuentes.'
                : 'No hay una sesión activa. Inicia sesión para consultar las preguntas frecuentes.'}
            </p>
          </div>
        )}

        <footer className="fas-footer">
          <button type="button" className="fas-footer-btn" onClick={onClose}>
            Cerrar
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

export default Fas;
