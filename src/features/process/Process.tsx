import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './process.css';

export type ProcessActor = 'Remitente' | 'Transportista' | 'Receptor' | 'Administrador' | 'Sistema';
export type ProcessTone =
  | 'start'
  | 'pickup'
  | 'transit'
  | 'success'
  | 'closed'
  | 'return'
  | 'danger'
  | 'muted';

export type ProcessTransition = {
  to: string;
  toLabel: string;
  via: string;
  tone: ProcessTone;
  actors: ProcessActor[];
  description: string;
  functionality: string[];
};

export type ProcessStep = {
  code: string;
  label: string;
  tone: ProcessTone;
  actors: ProcessActor[];
  description: string;
  transitions: ProcessTransition[];
  terminalNote?: string;
  functions?: string[];
};

export type ShipmentCreationStep = {
  title: string;
  detail: string;
};

export type ShipmentTypeOption = {
  id: string;
  title: string;
  short: string;
  access: string;
  description: string;
  steps: ShipmentCreationStep[];
  note: string;
  publishLabel: string;
  publishDetail: string;
  publishFeatures: string[];
};

export const SHIPMENT_TYPES: ShipmentTypeOption[] = [
  {
    id: 'single_package',
    title: 'Paquetería un paquete',
    short: '1 paquete',
    access: 'Enviar',
    description: 'Un paquete para un solo destinatario. Recomendado para paquetes de hasta 32 kg.',
    steps: [
      { title: 'Datos del remitente', detail: 'Dirección de origen validada, contacto y teléfono.' },
      { title: 'Datos del paquete', detail: 'Descripción, peso, largo, ancho, alto, valor declarado y distancia estimada.' },
      { title: 'Datos del destinatario', detail: 'Correo, dirección validada, contacto, teléfono y fecha de entrega deseada.' },
      { title: 'Adjuntos del envío', detail: 'Documentos opcionales del paquete.' },
      { title: 'Pago del flete', detail: 'Momento del pago (contra entrega o recogida), método (efectivo o transferencia) y observación.' },
    ],
    note: 'Si el paquete supera 32 kg, el sistema sugiere gestionarlo como Carga un viaje.',
    publishLabel: 'Crear solicitud de envío',
    publishDetail: 'Al confirmar Crear Solicitud se registra el envío con su origen, destino, paquete y forma de pago. Queda en EN_PUJA y disponible para recibir pujas.',
    publishFeatures: ['Crear solicitud', 'Publicar en pujas'],
  },
  {
    id: 'multi_package',
    title: 'Paquetería varios paquetes',
    short: 'Varios paquetes',
    access: 'Rutas',
    description: 'Varios paquetes para uno o varios destinatarios mediante una ruta con paradas.',
    steps: [
      { title: 'Datos del remitente', detail: 'Contacto, teléfono y dirección de recogida validada.' },
      { title: 'Información de paquetes', detail: 'Descripción, peso, dimensiones, valor declarado, paquetes iguales y destinatario por paquete o mismo destinatario.' },
      { title: 'Adjuntos del envío', detail: 'Documentos por paquete.' },
      { title: 'Datos del destinatario', detail: 'Destinatarios registrados con correo, dirección y contacto.' },
      { title: 'Pago del flete', detail: 'Momento del pago, método y observación.' },
    ],
    note: 'Se crea una ruta con paradas. Si todos los paquetes van al mismo destinatario, se solicita un destinatario común.',
    publishLabel: 'Publicar ruta de paquetes',
    publishDetail: 'Al guardar la ruta se crean los paquetes y sus paradas. La ruta queda en EN_PUJA para recibir pujas por ruta.',
    publishFeatures: ['Crear ruta', 'Adjuntos por paquete', 'Publicar ruta'],
  },
  {
    id: 'cargo_single',
    title: 'Carga un viaje',
    short: '1 viaje',
    access: 'Carga un viaje',
    description: 'Carga para un solo viaje y un destinatario. Adecuada para cargas pesadas o de más de 32 kg.',
    steps: [
      { title: 'Datos del remitente', detail: 'Contacto, teléfono y dirección de recogida validada.' },
      { title: 'Datos de la carga', detail: 'Descripción, peso, largo, ancho, alto, valor declarado y distancia estimada.' },
      { title: 'Datos del destinatario', detail: 'Correo, dirección validada, contacto, teléfono y fecha de entrega deseada.' },
      { title: 'Adjuntos del envío', detail: 'Documentos opcionales de la carga.' },
      { title: 'Pago del flete', detail: 'Momento del pago, método y observación.' },
    ],
    note: 'Crea una sola solicitud de envío para la carga completa.',
    publishLabel: 'Crear solicitud de carga',
    publishDetail: 'Al confirmar Crear Solicitud se registra el envío de carga con su origen, destino, peso, dimensiones y forma de pago. Queda en EN_PUJA para recibir pujas.',
    publishFeatures: ['Crear solicitud', 'Publicar en pujas'],
  },
  {
    id: 'cargo_multiple',
    title: 'Carga varios viajes',
    short: 'Varios viajes',
    access: 'Carga varios viajes',
    description: 'Carga fraccionada en varios viajes con programación y uno o varios destinatarios.',
    steps: [
      { title: 'Datos del remitente', detail: 'Contacto, teléfono y dirección de recogida validada.' },
      { title: 'Información de viajes', detail: 'Contenido, valor declarado, peso total, fraccionamiento en número de viajes, programación y destinatario.' },
      { title: 'Adjuntos del envío', detail: 'Documentos por viaje.' },
      { title: 'Datos del destinatario', detail: 'Destinatario común cuando los viajes son para la misma persona.' },
      { title: 'Pago del flete', detail: 'Momento del pago, método y observación.' },
    ],
    note: 'Cada viaje requiere programación de fecha y horario; se agrupan en una ruta de carga.',
    publishLabel: 'Publicar ruta de carga',
    publishDetail: 'Al guardar los viajes se crea la ruta de carga con sus paquetes y programación. Queda en EN_PUJA para recibir pujas por ruta.',
    publishFeatures: ['Crear ruta de carga', 'Programación de viajes', 'Publicar ruta'],
  },
];

export const MAIN_STEPS: ProcessStep[] = [
  {
    code: 'EN_PUJA',
    label: 'En puja',
    tone: 'start',
    actors: ['Remitente', 'Transportista'],
    description: 'Una vez creado y publicado el envío, los transportistas disponibles pueden ofertar por él. El remitente revisa las ofertas recibidas mientras el envío permanece en este estado.',
    transitions: [
      {
        to: 'PENDIENTE_RECOGIDA',
        toLabel: 'Pendiente de recogida',
        via: 'Aceptar puja',
        tone: 'pickup',
        actors: ['Remitente'],
        description: 'El remitente compara ofertas por valor, tiempo, servicios y vehículos del transportista y acepta una puja desde Envíos o Pujas. Se asigna transportista y precio, se rechazan las demás ofertas y el envío queda listo para coordinar la recogida.',
        functionality: ['Crear envío', 'Pujas', 'Aceptar oferta'],
      },
    ],
  },
  {
    code: 'PENDIENTE_RECOGIDA',
    label: 'Pendiente de recogida',
    tone: 'pickup',
    actors: ['Remitente', 'Transportista'],
    description: 'El envío ya tiene transportista asignado. El remitente prepara el paquete y la evidencia de recogida mientras el transportista coordina el retiro.',
    transitions: [
      {
        to: 'EN_TRANSITO',
        toLabel: 'En tránsito',
        via: 'Confirmar recogida con QR',
        tone: 'transit',
        actors: ['Remitente', 'Transportista'],
        description: 'El remitente registra la foto y ubicación GPS de la evidencia de recogida y emite o renueva el QR de recogida (individual o por parada). El transportista escanea un QR vigente y confirma la recogida; el token es de un solo uso y el envío pasa a tránsito.',
        functionality: ['Evidencia de recogida', 'QR de recogida', 'Confirmar recogida', 'Recogida grupal'],
      },
    ],
  },
  {
    code: 'EN_TRANSITO',
    label: 'En tránsito',
    tone: 'transit',
    actors: ['Remitente', 'Transportista', 'Receptor'],
    description: 'El paquete fue recogido y está en camino al destino. Desde este estado el proceso puede continuar por una entrega, una devolución o un incidente.',
    transitions: [
      {
        to: 'ENTREGADO',
        toLabel: 'Entregado',
        via: 'Confirmación de entrega',
        tone: 'success',
        actors: ['Receptor', 'Transportista'],
        description: 'El receptor escanea el QR de entrega y confirma con checklist, firma y fotos; en rutas puede confirmar todos los paquetes de su parada. Si el destinatario no está registrado, el transportista usa Entrega a tercero con nombre, documento, teléfono, parentesco, ubicación, firma y foto.',
        functionality: ['QR de entrega', 'Confirmación de recepción', 'Entrega a tercero', 'Confirmación grupal'],
      },
      {
        to: 'DEVOLUCION',
        toLabel: 'Devolución',
        via: 'Rechazo del receptor',
        tone: 'return',
        actors: ['Receptor'],
        description: 'El receptor rechaza la recepción indicando el motivo y los puntos de verificación no cumplidos. Se registra la devolución y se genera el QR de devolución con ubicación para que el transportista pueda aceptarla.',
        functionality: ['Rechazo de recepción', 'QR de devolución'],
      },
      {
        to: 'INCIDENTE / NO_ENTREGADO',
        toLabel: 'Incidente o no entregado',
        via: 'Reporte de incidente',
        tone: 'danger',
        actors: ['Transportista', 'Sistema'],
        description: 'El transportista reporta un incidente con tipo, severidad, descripción, ubicación y foto. La severidad crítica pasa a INCIDENTE; la no crítica pasa a NO_ENTREGADO. El sistema también puede generar un incidente automático cuando se excede la fecha de entrega.',
        functionality: ['Reporte de incidente', 'Evidencias', 'Correos y notificaciones'],
      },
    ],
  },
  {
    code: 'ENTREGADO',
    label: 'Entregado',
    tone: 'success',
    actors: ['Remitente', 'Receptor', 'Transportista'],
    description: 'La entrega quedó registrada. Se generan el recibo, las evidencias, la calificación y la liquidación de comisiones según la tarifa y la forma de pago acordada.',
    transitions: [
      {
        to: 'CERRADO',
        toLabel: 'Cerrado',
        via: 'Cierre del envío',
        tone: 'closed',
        actors: ['Remitente'],
        description: 'El remitente (o un administrador) cierra el envío desde el detalle o el recibo. Al cerrar se bloquean nuevos adjuntos, mensajes y acciones, y el envío deja de aparecer en los dashboards activos.',
        functionality: ['Recibo PDF', 'Calificación', 'Cierre de envío'],
      },
    ],
  },
  {
    code: 'CERRADO',
    label: 'Cerrado',
    tone: 'closed',
    actors: ['Remitente', 'Administrador'],
    description: 'Estado final del proceso. El envío conserva su historial, evidencias y recibo para consulta, pero no admite nuevas transiciones ni operaciones.',
    transitions: [],
    terminalNote: 'No tiene transición posterior. El envío queda finalizado y disponible solo para consulta.',
  },
];

export const ALTERNATE_STEPS: ProcessStep[] = [
  {
    code: 'DEVOLUCION',
    label: 'Devolución',
    tone: 'return',
    actors: ['Receptor', 'Transportista'],
    description: 'El receptor rechazó el paquete y se inició la devolución. El envío espera que el transportista acepte el retorno.',
    transitions: [
      {
        to: 'DEVOLUCION_EN_TRANSITO',
        toLabel: 'Devolución en tránsito',
        via: 'Aceptar devolución',
        tone: 'return',
        actors: ['Transportista'],
        description: 'El transportista escanea el QR de devolución generado por el receptor y acepta la devolución. El QR queda usado, se registra la aceptación y el paquete inicia su regreso.',
        functionality: ['QR de devolución', 'Aceptar devolución'],
      },
    ],
  },
  {
    code: 'DEVOLUCION_EN_TRANSITO',
    label: 'Devolución en tránsito',
    tone: 'return',
    actors: ['Transportista', 'Remitente'],
    description: 'El paquete va de regreso al remitente.',
    transitions: [
      {
        to: 'DEVOLUCION_RECIBIDA',
        toLabel: 'Devolución recibida',
        via: 'Entrega de devolución',
        tone: 'success',
        actors: ['Transportista', 'Remitente'],
        description: 'El transportista genera el QR de entrega de devolución con su ubicación. El remitente escanea ese QR y confirma la recepción del paquete devuelto.',
        functionality: ['QR de entrega de devolución', 'Recibir devolución'],
      },
    ],
  },
  {
    code: 'DEVOLUCION_RECIBIDA',
    label: 'Devolución recibida',
    tone: 'success',
    actors: ['Remitente'],
    description: 'El remitente confirmó la recepción del paquete devuelto.',
    transitions: [
      {
        to: 'CERRADO',
        toLabel: 'Cerrado',
        via: 'Cierre del envío',
        tone: 'closed',
        actors: ['Remitente'],
        description: 'El remitente cierra el envío desde el detalle; se bloquean nuevas operaciones y finaliza el proceso de devolución.',
        functionality: ['Cierre de envío'],
      },
    ],
  },
  {
    code: 'INCIDENTE',
    label: 'Incidente',
    tone: 'danger',
    actors: ['Transportista', 'Administrador'],
    description: 'Incidente crítico reportado. Se notifica al remitente y al destinatario, se registra el caso en el chat y requiere atención especializada.',
    transitions: [],
    terminalNote: 'Sin transición automática a otro estado. El equipo de soporte revisa el incidente; el envío permanece en este estado mientras se gestiona.',
    functions: ['Registro de incidente', 'Chat del envío', 'Correos de alerta', 'Apoyo incidente'],
  },
  {
    code: 'NO_ENTREGADO',
    label: 'No entregado',
    tone: 'muted',
    actors: ['Transportista', 'Administrador'],
    description: 'Incidente no crítico reportado. La entrega no se completó y el envío queda en revisión.',
    transitions: [],
    terminalNote: 'Sin transición automática. El administrador puede crear un plan de apoyo cuando el paquete está intacto y hay ubicación; se notifica a los transportistas disponibles.',
    functions: ['Incidente no crítico', 'Plan de apoyo', 'Notificaciones'],
  },
  {
    code: 'VENCIDO',
    label: 'Vencido',
    tone: 'muted',
    actors: ['Sistema'],
    description: 'El envío superó la fecha y hora de entrega deseada sin transportista asignado o sin recogida confirmada. El sistema lo retira de los dashboards activos.',
    transitions: [],
    terminalNote: 'Sin transición manual. El estado lo asigna automáticamente el proceso de vencimiento de envíos.',
    functions: ['Control de fecha de entrega', 'Job de vencimiento'],
  },
  {
    code: 'CANCELADA',
    label: 'Cancelada',
    tone: 'muted',
    actors: ['Remitente', 'Sistema'],
    description: 'La ruta se cancela antes de la recogida. Los paquetes asociados pasan a cancelados, se cancelan las pujas y se libera el transportista.',
    transitions: [],
    terminalNote: 'Sin transición posterior.',
    functions: ['Cancelar ruta', 'Liberar transportista'],
  },
];

function actorClass(actor: ProcessActor): string {
  return `process-actor actor-${actor.toLowerCase()}`;
}

function ProcessTypeIcon({ typeId }: { typeId: string }) {
  if (typeId === 'single_package') {
    return <span className="process-type-icon package single" aria-hidden="true">📦</span>;
  }
  if (typeId === 'multi_package') {
    return <span className="process-type-icon package multiple" aria-hidden="true">📦📦</span>;
  }
  const multiple = typeId === 'cargo_multiple';
  const truck = (key: string) => (
    <svg key={key} viewBox="0 0 32 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="4" width="15" height="8" rx="1" />
      <path d="M17 6h5l5 4v2H17z" />
      <circle cx="7" cy="13" r="1.9" />
      <circle cx="23.5" cy="13" r="1.9" />
    </svg>
  );
  return (
    <span className={`process-type-icon cargo${multiple ? ' cargo-multiple' : ''}`} aria-hidden="true">
      {multiple ? [truck('a'), truck('b')] : truck('only')}
    </span>
  );
}

function ProcessCreationTimeline({
  selectedTypeId,
  onSelectType,
}: {
  selectedTypeId: string;
  onSelectType: (typeId: string) => void;
}) {
  const activeType = SHIPMENT_TYPES.find(type => type.id === selectedTypeId) ?? SHIPMENT_TYPES[0];
  return (
    <ol className="process-timeline process-timeline-start" aria-label="Selección del tipo de envío y creación">
      <li className="process-step tone-start">
        <div className="process-rail" aria-hidden="true">
          <span className="process-marker">01</span>
        </div>
        <div className="process-card">
          <div className="process-step-top">
            <div className="process-step-heading">
              <span className="process-step-kicker">Paso previo 01</span>
              <h5 className="process-state-title">
                <span className="process-state-label">Selección del tipo de envío</span>
              </h5>
            </div>
            <div className="process-actors" aria-label="Rol que elige el tipo de envío">
              <span className={actorClass('Remitente')}>Remitente</span>
            </div>
          </div>
          <p className="process-step-description">
            Al iniciar la creación, el remitente elige el tipo de servicio según la cantidad de paquetes, el peso y los destinatarios. Esta selección define el formulario y el tipo de envío o ruta que se generará.
          </p>
          <div className="process-type-grid" role="group" aria-label="Tipos de envío">
            {SHIPMENT_TYPES.map(type => {
              const selected = type.id === activeType.id;
              return (
                <button
                  key={type.id}
                  type="button"
                  className={`process-type-option${selected ? ' is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => onSelectType(type.id)}
                >
                  <span className="process-type-top">
                    <span className="process-type-title-wrap">
                      <ProcessTypeIcon typeId={type.id} />
                      <strong>{type.title}</strong>
                    </span>
                    <span className="process-type-badge">{type.short}</span>
                  </span>
                  <small>{type.description}</small>
                  <span className="process-type-access">Acceso: {type.access}</span>
                </button>
              );
            })}
          </div>
        </div>
      </li>
      <li className="process-step tone-pickup">
        <div className="process-rail" aria-hidden="true">
          <span className="process-marker">02</span>
        </div>
        <div className="process-card">
          <div className="process-step-top">
            <div className="process-step-heading">
              <span className="process-step-kicker">Paso previo 02</span>
              <h5 className="process-state-title">
                <span className="process-state-label">Creación del envío</span>
              </h5>
            </div>
            <div className="process-actors" aria-label="Rol que crea el envío">
              <span className={actorClass('Remitente')}>Remitente</span>
            </div>
          </div>
          <p className="process-step-description">
            El remitente completa el formulario del tipo seleccionado. Los cuatro tipos usan 5 pasos; cambian los datos de la carga o los paquetes y la asignación de destinatarios.
          </p>
          <div className="process-creation-panel" aria-live="polite">
            <div className="process-creation-head">
              <strong>Pasos para: {activeType.title}</strong>
              <span className="process-creation-count">5 pasos</span>
            </div>
            <ol className="process-creation-steps">
              {activeType.steps.map((step, index) => (
                <li key={step.title} className="process-creation-step">
                  <span className="process-creation-num" aria-hidden="true">{index + 1}</span>
                  <span className="process-creation-copy">
                    <strong>{step.title}</strong>
                    <span>{step.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="process-creation-note">{activeType.note}</p>
          </div>
          <div className="process-transition tone-start">
            <div className="process-transition-top">
              <span className="process-arrow" aria-hidden="true">→</span>
              <div>
                <span className="process-transition-kicker">Transición a</span>
                <div className="process-transition-title">
                  <code className="process-transition-code">EN_PUJA</code>
                  <strong>{activeType.publishLabel}</strong>
                </div>
              </div>
            </div>
            <p className="process-transition-description">{activeType.publishDetail}</p>
            <div className="process-transition-meta">
              <div className="process-actors" aria-label="Rol que publica el envío">
                <span className={actorClass('Remitente')}>Remitente</span>
              </div>
              <div className="process-functions">
                <span className="process-functions-label">Funcionalidades</span>
                {activeType.publishFeatures.map(feature => (
                  <span key={feature} className="process-function">{feature}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </li>
    </ol>
  );
}

function ProcessTimeline({ steps, alternate = false }: { steps: ProcessStep[]; alternate?: boolean }) {
  return (
    <ol className={`process-timeline${alternate ? ' process-timeline-alternate' : ''}`} aria-label={alternate ? 'Flujos alternos del envío' : 'Flujo principal del envío'}>
      {steps.map((step, index) => (
        <li key={step.code} className={`process-step tone-${step.tone}`}>
          <div className="process-rail" aria-hidden="true">
            <span className="process-marker">{String(index + 1).padStart(2, '0')}</span>
          </div>
          <div className="process-card">
            <div className="process-step-top">
              <div className="process-step-heading">
                <span className="process-step-kicker">{alternate ? 'Flujo alterno' : 'Estado'} {String(index + 1).padStart(2, '0')}</span>
                <h5 className="process-state-title">
                  <code className="process-state-code">{step.code}</code>
                  <span className="process-state-label">{step.label}</span>
                </h5>
              </div>
              <div className="process-actors" aria-label="Roles participantes">
                {step.actors.map(actor => (
                  <span key={actor} className={actorClass(actor)}>{actor}</span>
                ))}
              </div>
            </div>

            <p className="process-step-description">{step.description}</p>

            {step.transitions.length > 1 && (
              <p className="process-branch-hint">El proceso continúa por una de estas transiciones:</p>
            )}

            {step.transitions.map(transition => (
              <div key={`${step.code}-${transition.to}`} className={`process-transition tone-${transition.tone}`}>
                <div className="process-transition-top">
                  <span className="process-arrow" aria-hidden="true">→</span>
                  <div>
                    <span className="process-transition-kicker">Transición a</span>
                    <div className="process-transition-title">
                      <code className="process-transition-code">{transition.to}</code>
                      <strong>{transition.via}</strong>
                    </div>
                  </div>
                </div>
                <p className="process-transition-description">{transition.description}</p>
                <div className="process-transition-meta">
                  <div className="process-actors" aria-label="Roles que ejecutan la transición">
                    {transition.actors.map(actor => (
                      <span key={actor} className={actorClass(actor)}>{actor}</span>
                    ))}
                  </div>
                  <div className="process-functions">
                    <span className="process-functions-label">Funcionalidades</span>
                    {transition.functionality.map(feature => (
                      <span key={feature} className="process-function">{feature}</span>
                    ))}
                  </div>
                </div>
              </div>
            ))}

            {step.terminalNote && (
              <div className="process-terminal">
                <strong>Sin transición posterior</strong>
                <p>{step.terminalNote}</p>
                {step.functions && (
                  <div className="process-functions">
                    <span className="process-functions-label">Funcionalidades</span>
                    {step.functions.map(feature => (
                      <span key={feature} className="process-function">{feature}</span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

export type ProcessProps = {
  open: boolean;
  onClose: () => void;
};

export default function Process({ open, onClose }: ProcessProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [selectedTypeId, setSelectedTypeId] = useState(SHIPMENT_TYPES[0].id);

  useEffect(() => {
    if (!open) return;
    setSelectedTypeId(SHIPMENT_TYPES[0].id);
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
      className="process-overlay"
      data-component="process"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="process-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="processTitle"
        aria-describedby="processSubtitle"
        tabIndex={-1}
      >
        <header className="process-head">
          <div className="process-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
              <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
            </svg>
          </div>
          <div className="process-heading">
            <span className="process-eyebrow">Ayuda</span>
            <h3 id="processTitle">Proceso del envío</h3>
            <p id="processSubtitle">Timeline de estados y funcionalidades que permiten avanzar de un estado a otro.</p>
          </div>
          <button type="button" className="process-close" aria-label="Cerrar proceso del envío" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div className="process-summary" aria-label="Resumen del proceso">
          <span className="process-summary-chip">4 tipos de envío</span>
          <span className="process-summary-chip">5 estados principales</span>
          <span className="process-summary-chip">7 flujos alternos</span>
          <span className="process-summary-chip">Remitente · Transportista · Receptor · Administrador</span>
        </div>

        <div className="process-body">
          <section className="process-section">
            <div className="process-section-head">
              <div>
                <span className="process-section-kicker">Inicio del flujo</span>
                <h4>Selección y creación del envío</h4>
              </div>
              <span className="process-section-count">4 tipos</span>
            </div>
            <p className="process-section-note">
              Antes de EN_PUJA, el remitente elige el tipo de envío y completa los 5 pasos de creación correspondientes.
            </p>
            <ProcessCreationTimeline selectedTypeId={selectedTypeId} onSelectType={setSelectedTypeId} />
          </section>

          <section className="process-section">
            <div className="process-section-head">
              <div>
                <span className="process-section-kicker">Recorrido principal</span>
                <h4>Flujo del envío</h4>
              </div>
              <span className="process-section-count">5 estados</span>
            </div>
            <ProcessTimeline steps={MAIN_STEPS} />
          </section>

          <section className="process-section">
            <div className="process-section-head">
              <div>
                <span className="process-section-kicker">Ramas y contingencias</span>
                <h4>Devoluciones, incidentes y cierres</h4>
              </div>
              <span className="process-section-count">7 estados</span>
            </div>
            <p className="process-section-note">
              Estos estados se activan desde EN_TRANSITO o por automatizaciones del sistema; no reemplazan el flujo principal.
            </p>
            <ProcessTimeline steps={ALTERNATE_STEPS} alternate />
          </section>
        </div>

        <footer className="process-footer">
          <button type="button" className="process-footer-btn" onClick={onClose}>
            Cerrar
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
