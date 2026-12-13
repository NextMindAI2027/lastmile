import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import termsDocumentCss from './terms-document.css?raw';

type TermsDocumentProps = {
  accepted: boolean;
  onAccepted: () => void;
  onClose: () => void;
};

type ToastType = 'success' | 'error' | 'info';
type ToastState = { message: string; type: ToastType } | null;

type InfoItem = {
  id: string;
  number: string;
  title: string;
  text: ReactNode;
  sla?: boolean;
};

const PRIVACY_CHECKS = ['privacy-1', 'privacy-2', 'privacy-3'];
const SLA_CHECKS = ['sla-1', 'sla-2', 'sla-3'];
const ALL_CHECKS = [...PRIVACY_CHECKS, ...SLA_CHECKS];

const NAV_TABS = [
  { id: 'introduccion', label: 'Introducción' },
  { id: 'definiciones', label: 'Definiciones' },
  { id: 'servicio', label: 'Servicio' },
  { id: 'usuarios', label: 'Usuarios' },
  { id: 'responsabilidades', label: 'Responsabilidades' },
  { id: 'pagos', label: 'Pagos' },
  { id: 'personalizables', label: 'Condiciones' },
  { id: 'privacidad', label: 'Privacidad' },
  { id: 'sla', label: 'SLA' },
  { id: 'aceptacion', label: 'Aceptación' },
];

const PRIVACY_ITEMS: InfoItem[] = [
  {
    id: 'privacy-1',
    number: '1.1',
    title: '¿Qué datos se recogen?',
    text: (
      <>
        Se recogen datos públicos de la persona, entre otros: documentos de identidad,
        dirección de residencia o trabajo, número de teléfono celular, correo electrónico
        y otros datos necesarios para la prestación del servicio. En el caso de los
        Transportistas, también se recopila información sobre su vehículo, licencia de
        conducción y antecedentes verificados.
      </>
    ),
  },
  {
    id: 'privacy-2',
    number: '1.2',
    title: '¿Para qué se recogen los datos?',
    text: (
      <>
        Los datos son usados para conformar la información de contacto necesaria para
        la gestión total de los envíos, reportes y estadísticas. En el caso de la
        ubicación GPS, se utiliza para monitorear el transcurso del envío, la entrega
        y la generación de códigos QR para completar transacciones. Asimismo, los datos
        permiten mejorar continuamente la calidad del servicio y cumplir con obligaciones
        legales y regulatorias.
      </>
    ),
  },
  {
    id: 'privacy-3',
    number: '1.3',
    title: 'Protección y tratamiento de datos',
    text: (
      <>
        Entrega-Chain se compromete a tratar los datos personales conforme a la
        legislación aplicable en materia de protección de datos (Ley 1581 de 2012 de
        Colombia y sus decretos reglamentarios). Los datos no serán compartidos con
        terceros sin el consentimiento expreso del titular, salvo cuando sea requerido
        por autoridad competente o necesario para la prestación del servicio.
      </>
    ),
  },
];

const SLA_ITEMS: InfoItem[] = [
  {
    id: 'sla-1',
    number: '2.1',
    title: '¿Qué pasa si la plataforma se cae?',
    sla: true,
    text: (
      <>
        Entrega-Chain depende tecnológicamente para conectar remitentes, transportadores
        y destinatarios. Si la plataforma falla,{' '}
        <strong>
          Entrega-Chain no se hace responsable por ningún daño colateral ocasionado por
          esta circunstancia
        </strong>
        . Entrega-Chain no se compromete con la facturación que se deje de realizar con
        ocasión de la caída de la plataforma.
      </>
    ),
  },
  {
    id: 'sla-2',
    number: '2.2',
    title: 'Mantenimiento programado',
    sla: true,
    text: (
      <>
        Entrega-Chain se reserva el derecho de realizar mantenimientos programados de
        la Plataforma, los cuales serán notificados a los Usuarios con una antelación
        razonable. Durante estos períodos, el servicio podrá no estar disponible
        temporalmente sin que ello genere responsabilidad para la Plataforma.
      </>
    ),
  },
  {
    id: 'sla-3',
    number: '2.3',
    title: 'Fuerza mayor y caso fortuito',
    sla: true,
    text: (
      <>
        Entrega-Chain no será responsable por interrupciones del servicio derivadas de
        causas de fuerza mayor o caso fortuito, incluyendo pero no limitado a: fallas
        en infraestructura de terceros (proveedores de internet, servicios en la nube),
        desastres naturales, eventos políticos, ciberataques, o cualquier otra
        circunstancia fuera de su control razonable.
      </>
    ),
  },
];

export default function TermsDocument({ accepted, onAccepted, onClose }: TermsDocumentProps) {
  const [checkedIds, setCheckedIds] = useState<Set<string>>(
    () => new Set(accepted ? ALL_CHECKS : []),
  );
  const [toast, setToast] = useState<ToastState>(null);
  const [activeTab, setActiveTab] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const privacyChecked = PRIVACY_CHECKS.filter(id => checkedIds.has(id)).length;
  const slaChecked = SLA_CHECKS.filter(id => checkedIds.has(id)).length;
  const allChecked = privacyChecked === PRIVACY_CHECKS.length && slaChecked === SLA_CHECKS.length;
  const remaining = ALL_CHECKS.length - privacyChecked - slaChecked;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '';
    const style = document.createElement('style');
    style.textContent = termsDocumentCss;
    const mount = document.createElement('div');
    mount.dataset.termsMount = 'true';
    shadow.append(style, mount);
    setPortalHost(mount);
    return () => {
      setPortalHost(null);
      shadow.innerHTML = '';
    };
  }, []);

  useEffect(() => {
    if (!accepted) return;
    setCheckedIds(new Set(ALL_CHECKS));
  }, [accepted]);

  useEffect(() => () => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const scroller = hostRef.current?.closest('.legal-modal') as HTMLElement | null;
    if (!root || !scroller) return undefined;
    const sections = Array.from(root.querySelectorAll<HTMLElement>('.terms-section[id]'));
    const updateActiveTab = () => {
      const scrollerTop = scroller.getBoundingClientRect().top;
      let current = '';
      for (const section of sections) {
        if (section.getBoundingClientRect().top - scrollerTop <= 220) current = section.id;
      }
      setActiveTab(current);
    };
    updateActiveTab();
    scroller.addEventListener('scroll', updateActiveTab, { passive: true });
    return () => scroller.removeEventListener('scroll', updateActiveTab);
  }, [portalHost]);

  const showToast = (message: string, type: ToastType = 'info') => {
    setToast({ message, type });
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  };

  const toggleItem = (id: string) => {
    if (accepted) return;
    setCheckedIds(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const scrollToSection = (id: string) => {
    const target = rootRef.current?.querySelector<HTMLElement>(`#${id}`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleAccept = () => {
    if (accepted) {
      showToast('Ya has aceptado los Términos y Condiciones.', 'info');
      return;
    }
    if (!allChecked) {
      showToast('Debes revisar todos los puntos de privacidad y SLA.', 'error');
      return;
    }
    showToast('Términos y Condiciones aceptados correctamente.', 'success');
    onAccepted();
  };

  const renderInfoItem = (item: InfoItem) => {
    const isChecked = checkedIds.has(item.id);
    return (
      <div
        key={item.id}
        className={`info-item${item.sla ? ' sla-item' : ''}${isChecked ? ' checked' : ''}`}
        role="checkbox"
        aria-checked={isChecked}
        tabIndex={0}
        onClick={() => toggleItem(item.id)}
        onKeyDown={event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          toggleItem(item.id);
        }}
      >
        <div className="custom-checkbox">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </div>
        <div className="info-item-number">{item.number}</div>
        <div className="info-item-content">
          <div className="info-item-title">{item.title}</div>
          <div className="info-item-text">{item.text}</div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div ref={hostRef} className="legal-document-host terms-document-host" />
      {portalHost && createPortal(
        <div className="terms-document" ref={rootRef}>
      {toast && (
        <div className={`toast ${toast.type} show`} role="status" aria-live="polite">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>{toast.message}</span>
        </div>
      )}
      <div className="container">
        
              <div className="page-header">
                  <button className="back-btn" id="backBtn" type="button" title="Volver" onClick={onClose}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="19" y1="12" x2="5" y2="12"></line>
                          <polyline points="12 19 5 12 12 5"></polyline>
                      </svg>
                  </button>
                  <div className="page-title">
                      <h1>📜 Términos y Condiciones</h1>
                      <p>Última actualización: 30 de octubre de 2026</p>
                  </div>
              </div>

        
              <div className="hero-banner">
                  <div className="hero-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                          <polyline points="14 2 14 8 20 8"></polyline>
                          <line x1="16" y1="13" x2="8" y2="13"></line>
                          <line x1="16" y1="17" x2="8" y2="17"></line>
                          <polyline points="10 9 9 9 8 9"></polyline>
                      </svg>
                  </div>
                  <h1>Términos y Condiciones de Uso</h1>
                  <p className="subtitle">
                      Bienvenido a <strong style={{ color: 'var(--primary-light)' }}>Entrega-Chain</strong>. 
                      Al utilizar nuestra plataforma de transporte de paquetes de última milla, usted acepta 
                      estar legalmente vinculado por los presentes términos y condiciones. Le rogamos leer 
                      cuidadosamente este documento antes de utilizar nuestros servicios.
                  </p>
                  <div className="hero-meta">
                      <div className="hero-meta-item">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                              <line x1="16" y1="2" x2="16" y2="6"></line>
                              <line x1="8" y1="2" x2="8" y2="6"></line>
                              <line x1="3" y1="10" x2="21" y2="10"></line>
                          </svg>
                          Vigente desde: 30/10/2026
                      </div>
                      <div className="hero-meta-item">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <circle cx="12" cy="12" r="10"></circle>
                              <line x1="12" y1="8" x2="12" y2="12"></line>
                              <line x1="12" y1="16" x2="12.01" y2="16"></line>
                          </svg>
                          Versión 2.1.0
                      </div>
                      <div className="hero-meta-item">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                          </svg>
                          Idioma: Español
                      </div>
                  </div>
              </div>
          <div className="nav-tabs">
            {NAV_TABS.map(tab => (
              <a
                key={tab.id}
                href={`#${tab.id}`}
                className={`nav-tab${activeTab === tab.id ? ' active' : ''}`}
                onClick={event => {
                  event.preventDefault();
                  scrollToSection(tab.id);
                }}
              >
                {tab.label}
              </a>
            ))}
          </div>
              <div className="glass-card">
                  <div className="terms-section" id="introduccion">
                      <div className="section-title">
                          <span className="section-number">1</span>
                          Introducción y Aceptación
                      </div>
                      <div className="section-content">
                          <p>
                              Los presentes Términos y Condiciones (en adelante, los <strong>"Términos"</strong>) 
                              constituyen un acuerdo legal vinculante entre usted (en adelante, el <strong>"Usuario"</strong>) 
                              y <strong>Entrega-Chain S.A.S.</strong> (en adelante, la <strong>"Plataforma"</strong> o{' '}
                              <strong>"Entrega-Chain"</strong>), sociedad comercial debidamente constituida conforme a las 
                              leyes de la República de Colombia.
                          </p>
                          <p>
                              Al registrarse, acceder o utilizar la plataforma Entrega-Chain, sus servicios asociados, 
                              aplicaciones móviles, sitio web y cualquier otro medio digital a través del cual se presten 
                              servicios de transporte y logística de paquetes de última milla, usted declara haber leído, 
                              comprendido y aceptado íntegramente estos Términos, así como nuestra Política de Privacidad.
                          </p>
                          <p>
                              Si usted no está de acuerdo con cualquiera de las disposiciones contenidas en estos Términos, 
                              le rogamos abstenerse de utilizar la Plataforma. El uso continuado de la Plataforma después 
                              de cualquier modificación de estos Términos constituirá su aceptación de dichos cambios.
                          </p>
                      </div>
                  </div>
              </div>

        
              <div className="glass-card">
                  <div className="terms-section" id="definiciones">
                      <div className="section-title">
                          <span className="section-number">2</span>
                          Definiciones
                      </div>
                      <div className="section-content">
                          <p>Para los efectos de estos Términos, se entenderá por:</p>
                          <ul>
                              <li><strong>Plataforma:</strong> El conjunto de aplicaciones, sitios web, APIs y servicios digitales operados por Entrega-Chain que facilitan la conexión entre remitentes, transportistas y destinatarios.</li>
                              <li><strong>Usuario:</strong> Toda persona natural o jurídica que acceda, se registre o utilice la Plataforma, incluyendo remitentes, transportistas, destinatarios y ayudantes.</li>
                              <li><strong>Remitente:</strong> El Usuario que solicita el servicio de transporte de un paquete, proporcionando la información de origen, destino y características del mismo.</li>
                              <li><strong>Transportista:</strong> El Usuario que, habiendo aceptado una solicitud de envío mediante el sistema de pujas, se compromete a realizar el transporte físico del paquete desde el punto de origen hasta el destino.</li>
                              <li><strong>Destinatario:</strong> La persona natural o jurídica designada por el Remitente para recibir el paquete en el punto de destino final.</li>
                              <li><strong>Ayudante:</strong> Persona que acompaña al Transportista durante el servicio de entrega y asiste en las operaciones de carga, descarga y verificación.</li>
                              <li><strong>Paquete:</strong> Bien o mercancía objeto del servicio de transporte, cuyas características (peso, dimensiones, valor declarado) son declaradas por el Remitente.</li>
                              <li><strong>Envío:</strong> El servicio integral de transporte de un paquete desde su origen hasta su destino final, incluyendo todas las etapas del proceso.</li>
                              <li><strong>Código QR:</strong> Código de respuesta rápida generado por la Plataforma para verificar y registrar cada etapa del proceso de envío.</li>
                              <li><strong>Última Milla:</strong> La etapa final del proceso logístico que comprende la entrega física del paquete al destinatario en su ubicación designada.</li>
                          </ul>
                      </div>
                  </div>
              </div>

        
              <div className="glass-card">
                  <div className="terms-section" id="servicio">
                      <div className="section-title">
                          <span className="section-number">3</span>
                          Descripción del Servicio
                      </div>
                      <div className="section-content">
                          <p>
                              Entrega-Chain es una plataforma tecnológica que conecta a Remitentes, Transportistas y 
                              Destinatarios para facilitar el transporte de paquetes de última milla mediante un sistema 
                              basado en tecnología blockchain que garantiza la trazabilidad, seguridad y transparencia 
                              de cada transacción.
                          </p>
                          <p>El servicio incluye, entre otros:</p>
                          <ul>
                              <li>Publicación de solicitudes de envío por parte de los Remitentes.</li>
                              <li>Sistema de pujas donde los Transportistas ofrecen tarifas por el servicio.</li>
                              <li>Asignación del Transportista seleccionado por el Remitente.</li>
                              <li>Generación de códigos QR para verificar cada etapa del envío.</li>
                              <li>Seguimiento en tiempo real de la ubicación del paquete.</li>
                              <li>Confirmación digital de la entrega por parte del Destinatario.</li>
                              <li>Gestión documental asociada al envío (facturas, remisiones, notas crédito).</li>
                              <li>Registro histórico y reportes de transacciones completadas.</li>
                          </ul>
                          <p>
                              <strong>Importante:</strong> Entrega-Chain actúa exclusivamente como intermediario tecnológico 
                              entre las partes. No es propietario de los vehículos, ni empleador de los Transportistas o 
                              Ayudantes, ni responsable directo de la ejecución física del transporte.
                          </p>
                      </div>
                  </div>
              </div>

        
              <div className="glass-card">
                  <div className="terms-section" id="usuarios">
                      <div className="section-title">
                          <span className="section-number">4</span>
                          Registro y Uso de la Cuenta
                      </div>
                      <div className="section-content">
                          <p>
                              Para utilizar la Plataforma, el Usuario debe crear una cuenta proporcionando información 
                              veraz, actualizada y completa. El Usuario se compromete a:
                          </p>
                          <ul>
                              <li>Ser mayor de edad (18 años) y tener capacidad legal para contratar.</li>
                              <li>Proporcionar información verídica durante el registro.</li>
                              <li>Mantener la confidencialidad de sus credenciales de acceso.</li>
                              <li>No compartir su cuenta con terceros no autorizados.</li>
                              <li>Notificar inmediatamente a Entrega-Chain sobre cualquier uso no autorizado.</li>
                              <li>Actualizar sus datos personales cuando sea necesario.</li>
                          </ul>
                          <p>
                              Entrega-Chain se reserva el derecho de suspender o cancelar cuentas que incumplan estos 
                              Términos, proporcionen información falsa, o realicen actividades ilícitas, fraudulentas 
                              o que afecten el normal funcionamiento de la Plataforma.
                          </p>
                      </div>
                  </div>
              </div>

        
              <div className="glass-card">
                  <div className="terms-section" id="responsabilidades">
                      <div className="section-title">
                          <span className="section-number">5</span>
                          Responsabilidades del Usuario
                      </div>
                      <div className="section-content">
                          <p>El Usuario asume las siguientes responsabilidades al utilizar la Plataforma:</p>
                          <ul>
                              <li>Verificar que los paquetes a transportar no contengan materiales ilegales, peligrosos, perecederos sin autorización, o prohibidos por la legislación vigente.</li>
                              <li>Declarar correctamente el peso, dimensiones y valor de los paquetes.</li>
                              <li>Garantizar que la información de contacto del Destinatario sea precisa y actualizada.</li>
                              <li>Cumplir con todas las normas legales aplicables al transporte de mercancías.</li>
                              <li>Utilizar la Plataforma exclusivamente para fines lícitos.</li>
                              <li>No realizar actividades que comprometan la seguridad, integridad o disponibilidad de la Plataforma.</li>
                          </ul>
                          <p>
                              <strong>Limitación de responsabilidad:</strong> Entrega-Chain no se hace responsable por 
                              daños directos, indirectos, incidentales, especiales o consecuentes derivados del uso o 
                              imposibilidad de uso de la Plataforma, incluyendo pero no limitado a pérdida de datos, 
                              interrupción del servicio, o daños a paquetes durante el transporte, salvo que exista 
                              dolo o culpa grave demostrable de la Plataforma.
                          </p>
                      </div>
                  </div>
              </div>

        
              <div className="glass-card">
                  <div className="terms-section" id="pagos">
                      <div className="section-title">
                          <span className="section-number">6</span>
                          Pagos y Tarifas
                      </div>
                      <div className="section-content">
                          <p>
                              Las tarifas por el servicio de transporte se establecen mediante el sistema de pujas entre 
                              Remitentes y Transportistas. Una vez aceptada una puja, el monto acordado se convierte en 
                              obligatorio para ambas partes.
                          </p>
                          <p>Entrega-Chain podrá cobrar:</p>
                          <ul>
                              <li>Una comisión por servicio sobre cada transacción completada.</li>
                              <li>Tarifas por el uso de funcionalidades premium o adicionales.</li>
                              <li>Impuestos aplicables conforme a la legislación vigente.</li>
                          </ul>
                          <p>
                              Los pagos se procesan a través de los medios habilitados en la Plataforma. Entrega-Chain 
                              se reserva el derecho de modificar las tarifas y comisiones, notificando a los Usuarios 
                              con una antelación mínima de treinta (30) días calendario.
                          </p>
                      </div>
                  </div>
              </div>

        
              <div className="glass-card">
                  <div className="terms-section" id="personalizables">
                      <div className="section-title">
                          <span className="section-number">7</span>
                          Condiciones Particulares del Servicio
                      </div>
                      <div className="section-content">
                          <p>
                              Adicionalmente a las condiciones generales establecidas en estos Términos, se aplican las 
                              siguientes condiciones particulares que pueden variar según el tipo de servicio 
                              contratado, la región de operación o acuerdos específicos con el Usuario:
                          </p>

                          <div className="custom-conditions">
                              <div className="custom-condition-item">
                                  <div className="custom-condition-number">7.1</div>
                                  <div className="custom-condition-text">
                                      <strong>Tiempo máximo de entrega:</strong> Los Transportistas deberán completar la entrega del paquete dentro de las 24 horas siguientes a la aceptación de la solicitud, salvo acuerdo expreso en contrario con el Remitente.
                                  </div>
                              </div>

                              <div className="custom-condition-item">
                                  <div className="custom-condition-number">7.2</div>
                                  <div className="custom-condition-text">
                                      <strong>Zonas de cobertura:</strong> El servicio de última milla opera exclusivamente dentro del área metropolitana de las ciudades habilitadas en la Plataforma. Envíos fuera de estas zonas podrán estar sujetos a condiciones especiales.
                                  </div>
                              </div>

                              <div className="custom-condition-item">
                                  <div className="custom-condition-number">7.3</div>
                                  <div className="custom-condition-text">
                                      <strong>Embalaje y preparación:</strong> El Remitente es responsable de embalar adecuadamente los paquetes para garantizar su integridad durante el transporte. Entrega-Chain no se responsabiliza por daños derivados de un embalaje inadecuado.
                                  </div>
                              </div>

                              <div className="custom-condition-item">
                                  <div className="custom-condition-number">7.4</div>
                                  <div className="custom-condition-text">
                                      <strong>Verificación de identidad:</strong> Tanto el Transportista como el Destinatario deberán verificar su identidad mediante el escaneo de códigos QR en cada etapa del proceso de entrega.
                                  </div>
                              </div>
                          </div>
                      </div>
                  </div>
              </div>

        
          <div className="glass-card">
            <div className="terms-section" id="privacidad">
              <div className="section-title">
                <span className="section-number">8</span>
                Política de Privacidad y Acuerdo de Nivel de Servicio
              </div>
              <div className="section-content">
                <p>
                  A continuación se detallan los aspectos fundamentales relacionados con el tratamiento de
                  datos personales y los compromisos de disponibilidad del servicio.{' '}
                  <strong>Marque cada casilla para confirmar que ha leído y comprendido cada punto:</strong>
                </p>

                <div className="info-block">
                  <div className="info-block-title">
                    <div className="block-icon privacy">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                      </svg>
                    </div>
                    <span>1. Política de Privacidad</span>
                  </div>

                  {PRIVACY_ITEMS.map(item => renderInfoItem(item))}

                  <div className="check-progress privacy-progress">
                    <div className="check-progress-icon privacy">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                      </svg>
                    </div>
                    <div className="check-progress-text">
                      <strong>Política de Privacidad:</strong>{' '}
                      <span>{privacyChecked} de 3 puntos revisados</span>
                    </div>
                    <div className="check-progress-bar">
                      <div className="check-progress-fill privacy" style={{ width: `${(privacyChecked / 3) * 100}%` }} />
                    </div>
                  </div>
                </div>

                <div className="info-block" id="sla">
                  <div className="info-block-title">
                    <div className="block-icon sla">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                      </svg>
                    </div>
                    <span>2. Acuerdo de Nivel de Servicio (SLA)</span>
                  </div>

                  {SLA_ITEMS.map(item => renderInfoItem(item))}

                  <div className="check-progress sla-progress">
                    <div className="check-progress-icon sla">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                      </svg>
                    </div>
                    <div className="check-progress-text">
                      <strong>Acuerdo de Nivel de Servicio:</strong>{' '}
                      <span>{slaChecked} de 3 puntos revisados</span>
                    </div>
                    <div className="check-progress-bar">
                      <div className="check-progress-fill sla" style={{ width: `${(slaChecked / 3) * 100}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

        
              <div className="glass-card">
                  <div className="terms-section">
                      <div className="section-title">
                          <span className="section-number">9</span>
                          Disposiciones Finales
                      </div>
                      <div className="section-content">
                          <p>
                              Estos Términos se rigen por las leyes de la República de Colombia. Cualquier controversia 
                              derivada de la interpretación o ejecución de estos Términos será sometida a los jueces y 
                              tribunales competentes de la ciudad de Bogotá D.C.
                          </p>
                          <p>
                              Si alguna disposición de estos Términos es declarada nula o ineficaz, las demás disposiciones 
                              mantendrán su plena vigencia y eficacia. La tolerancia de Entrega-Chain frente al incumplimiento 
                              de cualquier obligación por parte del Usuario no constituirá renuncia a sus derechos.
                          </p>
                          <p>
                              Para dudas, reclamaciones o solicitudes relacionadas con estos Términos, puede contactarnos 
                              a través de los canales oficiales habilitados en la Plataforma o al correo electrónico{' '}
                              <strong style={{ color: 'var(--primary-light)' }}>legal@entrega-chain.com</strong>.
                          </p>
                      </div>
                  </div>
              </div>
          <div className="acceptance-section" id="aceptacion">
            <div className="acceptance-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
              </svg>
            </div>
            <h2 className="acceptance-title">Aceptación de los Términos</h2>
            <p className="acceptance-text">
              Para aceptar los Términos y Condiciones, debe haber revisado todos los puntos de la{' '}
              <strong style={{ color: 'var(--primary-light)' }}>Política de Privacidad</strong> y el{' '}
              <strong style={{ color: '#34d399' }}>Acuerdo de Nivel de Servicio</strong>.
              Marque cada casilla correspondiente y luego confirme su aceptación.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 20 }}>
              <div style={{ padding: '8px 14px', background: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(99, 102, 241, 0.3)', borderRadius: 20, fontSize: '0.82rem', color: 'var(--primary-light)' }}>
                🔒 Privacidad: <strong>{privacyChecked}/3</strong>
              </div>
              <div style={{ padding: '8px 14px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: 20, fontSize: '0.82rem', color: '#34d399' }}>
                ⚡ SLA: <strong>{slaChecked}/3</strong>
              </div>
            </div>
            <button
              type="button"
              className={`accept-btn${accepted ? ' accepted' : ''}`}
              disabled={!accepted && !allChecked}
              onClick={handleAccept}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              <span>
                {accepted
                  ? '✓ Términos Aceptados'
                  : allChecked
                    ? 'Acepto los Términos y Condiciones'
                    : `Faltan ${remaining} ${remaining === 1 ? 'punto' : 'puntos'} por revisar`}
              </span>
            </button>
          </div>
              <div className="footer-note">
                  <p>© 2026 Entrega-Chain S.A.S. — Todos los derechos reservados.</p>
                  <p style={{ marginTop: 8 }}>
                      <a href="#" onClick={event => event.preventDefault()}>Política de Privacidad</a> ·{' '}
                      <a href="#" onClick={event => event.preventDefault()}>Aviso Legal</a> ·{' '}
                      <a href="#" onClick={event => event.preventDefault()}>Contacto</a>
                  </p>
              </div>
      </div>
        </div>,
        portalHost,
      )}
    </>
  );
}
