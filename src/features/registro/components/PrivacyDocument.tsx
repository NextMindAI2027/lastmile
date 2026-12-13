import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import privacyDocumentCss from './privacy-document.css?raw';

type PrivacyDocumentProps = {
  accepted: boolean;
  onAccepted: () => void;
  onClose: () => void;
};

type ToastType = 'success' | 'error' | 'info';
type ToastState = { message: string; type: ToastType } | null;

export default function PrivacyDocument({ accepted, onAccepted, onClose }: PrivacyDocumentProps) {
  const [checked, setChecked] = useState(accepted);
  const [toast, setToast] = useState<ToastState>(null);
  const [progress, setProgress] = useState(0);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '';
    const style = document.createElement('style');
    style.textContent = privacyDocumentCss;
    const mount = document.createElement('div');
    mount.dataset.privacyMount = 'true';
    shadow.append(style, mount);
    setPortalHost(mount);
    return () => {
      setPortalHost(null);
      shadow.innerHTML = '';
    };
  }, []);

  useEffect(() => {
    if (accepted) setChecked(true);
  }, [accepted]);

  useEffect(() => () => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    const scroller = hostRef.current?.closest('.legal-modal') as HTMLElement | null;
    if (!scroller) return undefined;
    const handleScroll = () => {
      const maxScroll = scroller.scrollHeight - scroller.clientHeight;
      const percent = maxScroll > 0 ? (scroller.scrollTop / maxScroll) * 100 : 0;
      setProgress(percent);
      setShowScrollTop(scroller.scrollTop > 400);
    };
    handleScroll();
    scroller.addEventListener('scroll', handleScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', handleScroll);
  }, [portalHost]);

  const showToast = (message: string, type: ToastType = 'info') => {
    setToast({ message, type });
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  };

  const handleAccept = () => {
    if (accepted) {
      showToast('Ya has aceptado las Políticas de Calidad.', 'info');
      return;
    }
    if (!checked) {
      showToast('Debe aceptar las políticas para continuar.', 'error');
      return;
    }
    showToast('Políticas de Calidad aceptadas correctamente.', 'success');
    onAccepted();
  };

  const scrollToTop = () => {
    const scroller = hostRef.current?.closest('.legal-modal') as HTMLElement | null;
    scroller?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <div ref={hostRef} className="legal-document-host privacy-document-host" />
      {portalHost && createPortal(
        <div className="privacy-document">
          {toast && (
            <div className={`toast ${toast.type} show`} role="status" aria-live="polite">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              <span>{toast.message}</span>
            </div>
          )}

          <div className="reading-progress" style={{ width: `${progress}%` }} />

          <button
            type="button"
            className={`scroll-top-btn${showScrollTop ? ' visible' : ''}`}
            title="Volver arriba"
            onClick={scrollToTop}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="19" x2="12" y2="5"></line>
              <polyline points="5 12 12 5 19 12"></polyline>
            </svg>
          </button>

          <div className="container">
            <div className="page-header">
              <button className="back-btn" type="button" title="Volver" onClick={onClose}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="19" y1="12" x2="5" y2="12"></line>
                  <polyline points="12 19 5 12 12 5"></polyline>
                </svg>
              </button>
              <div className="page-title">
                <h1>🏆 Políticas de Calidad</h1>
                <p>Compromiso con la excelencia en el servicio de la plataforma</p>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '20px 24px' }}>
              <div className="terms-meta">
                <div className="terms-meta-item">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                    <line x1="16" y1="2" x2="16" y2="6"></line>
                    <line x1="8" y1="2" x2="8" y2="6"></line>
                    <line x1="3" y1="10" x2="21" y2="10"></line>
                  </svg>
                  <span>Versión: <strong>1.0.0</strong></span>
                </div>
                <div className="terms-meta-item">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                  </svg>
                  <span>Vigencia: <strong>Indefinida</strong></span>
                </div>
                <div className="terms-meta-item">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                  </svg>
                  <span>Secciones: <strong>12</strong></span>
                </div>
              </div>
            </div>

            <div className="glass-card">
              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">1</div>
                  <div className="terms-section-title">Objeto y Alcance</div>
                </div>
                <div className="terms-section-content">
                  <p>Las presentes <strong>Políticas de Calidad</strong> establecen los lineamientos, principios y compromisos que rigen la operación de la plataforma <strong>Entrega-Chain</strong>, entendida como un servicio tecnológico de intermediación que conecta a tres tipos de usuarios registrados:</p>
                  <ul>
                    <li><strong>Remitentes:</strong> personas que necesitan enviar paquetes.</li>
                    <li><strong>Transportistas:</strong> personas interesadas en transportar paquetes.</li>
                    <li><strong>Receptores:</strong> personas que reciben los paquetes.</li>
                  </ul>
                  <p>La plataforma <strong>no realiza directamente el transporte físico de paquetes</strong>, sino que provee la infraestructura tecnológica para facilitar la conexión, coordinación, trazabilidad y verificación entre las partes involucradas en el proceso logístico de última milla.</p>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">2</div>
                  <div className="terms-section-title">Compromiso de la Dirección</div>
                </div>
                <div className="terms-section-content">
                  <p>La dirección de Entrega-Chain se compromete a:</p>
                  <ul>
                    <li>Proveer una plataforma tecnológica <strong>confiable, segura y disponible</strong> las 24 horas del día, los 7 días de la semana.</li>
                    <li>Garantizar que todos los usuarios (Remitentes, Transportistas y Receptores) estén <strong>debidamente registrados y verificados</strong> antes de participar en el servicio.</li>
                    <li>Mantener un sistema de <strong>trazabilidad basado en blockchain</strong> que asegure la transparencia e inmutabilidad de cada operación.</li>
                    <li>Implementar <strong>mejoras continuas</strong> en la experiencia de usuario, la seguridad de la información y la eficiencia del servicio.</li>
                    <li>Cumplir con la <strong>normativa legal vigente</strong> en materia de protección de datos, comercio electrónico y servicios digitales.</li>
                  </ul>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">3</div>
                  <div className="terms-section-title">Principios de Calidad</div>
                </div>
                <div className="terms-section-content">
                  <p>El servicio se rige por los siguientes principios fundamentales:</p>
                  <ul>
                    <li><strong>Transparencia:</strong> Toda la información del proceso de envío es visible y verificable por las partes autorizadas.</li>
                    <li><strong>Seguridad:</strong> Protección de los datos personales, financieros y logísticos de todos los usuarios.</li>
                    <li><strong>Confiabilidad:</strong> La plataforma opera con altos estándares de disponibilidad y precisión.</li>
                    <li><strong>Trazabilidad:</strong> Cada envío cuenta con un registro inmutable desde su creación hasta su entrega final.</li>
                    <li><strong>Imparcialidad:</strong> El sistema de pujas opera de manera justa y equitativa para todos los Transportistas.</li>
                    <li><strong>Mejora continua:</strong> Revisión y actualización permanente de procesos, tecnología y atención al usuario.</li>
                  </ul>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">4</div>
                  <div className="terms-section-title">Gestión de Usuarios Registrados</div>
                </div>
                <div className="terms-section-content">
                  <p>Para garantizar la calidad del servicio, todos los participantes deben cumplir con el proceso de registro y verificación establecido por la plataforma.</p>

                  <div className="roles-grid">
                    <div className="role-card">
                      <div className="role-card-header">
                        <div className="role-icon remitente">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
                          </svg>
                        </div>
                        <div>
                          <div className="role-title">Remitente</div>
                          <div className="role-subtitle">Quien envía</div>
                        </div>
                      </div>
                      <ul>
                        <li>Registro con datos verificados</li>
                        <li>Información precisa del paquete</li>
                        <li>Validación de identidad</li>
                        <li>Confirmación de entrega al transportista</li>
                      </ul>
                    </div>

                    <div className="role-card">
                      <div className="role-card-header">
                        <div className="role-icon transportista">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="1" y="3" width="15" height="13"></rect>
                            <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
                            <circle cx="5.5" cy="18.5" r="2.5"></circle>
                            <circle cx="18.5" cy="18.5" r="2.5"></circle>
                          </svg>
                        </div>
                        <div>
                          <div className="role-title">Transportista</div>
                          <div className="role-subtitle">Quien transporta</div>
                        </div>
                      </div>
                      <ul>
                        <li>Registro y verificación de identidad</li>
                        <li>Datos del vehículo validados</li>
                        <li>Historial de desempeño</li>
                        <li>Calificación por parte de usuarios</li>
                      </ul>
                    </div>

                    <div className="role-card">
                      <div className="role-card-header">
                        <div className="role-icon receptor">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                            <polyline points="9 22 9 12 15 12 15 22"></polyline>
                          </svg>
                        </div>
                        <div>
                          <div className="role-title">Receptor</div>
                          <div className="role-subtitle">Quien recibe</div>
                        </div>
                      </div>
                      <ul>
                        <li>Registro en la plataforma</li>
                        <li>Datos de entrega verificados</li>
                        <li>Confirmación de recepción</li>
                        <li>Calificación del servicio</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">5</div>
                  <div className="terms-section-title">Calidad del Servicio de la Plataforma</div>
                </div>
                <div className="terms-section-content">
                  <p>La plataforma se compromete a brindar un servicio tecnológico de calidad, que incluye:</p>
                  <ul>
                    <li><strong>Disponibilidad:</strong> Operación continua con un tiempo de actividad (uptime) superior al 99.5%.</li>
                    <li><strong>Rendimiento:</strong> Tiempos de respuesta óptimos en todas las operaciones críticas.</li>
                    <li><strong>Funcionalidad:</strong> Todas las características prometidas operan según lo especificado.</li>
                    <li><strong>Usabilidad:</strong> Interfaz intuitiva y accesible para todos los roles de usuario.</li>
                    <li><strong>Soporte técnico:</strong> Canales de atención disponibles para resolver incidencias.</li>
                  </ul>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">6</div>
                  <div className="terms-section-title">Seguridad de la Información</div>
                </div>
                <div className="terms-section-content">
                  <p>La plataforma implementa medidas técnicas y organizativas para proteger la información de sus usuarios:</p>
                  <ul>
                    <li>Cifrado de datos en tránsito (HTTPS/TLS) y en reposo.</li>
                    <li>Autenticación multifactor para cuentas de alto privilegio.</li>
                    <li>Control de acceso basado en roles (RBAC).</li>
                    <li>Registros de auditoría inmutables.</li>
                    <li>Evaluaciones periódicas de seguridad y pruebas de penetración.</li>
                    <li>Cumplimiento con la <strong>Ley 1581 de 2012</strong> y el <strong>RGPD</strong> cuando aplique.</li>
                  </ul>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">7</div>
                  <div className="terms-section-title">Gestión de Quejas, Reclamos y Sugerencias</div>
                </div>
                <div className="terms-section-content">
                  <p>La plataforma cuenta con un sistema formal para atender las manifestaciones de los usuarios:</p>
                  <ul>
                    <li><strong>Canales de atención:</strong> Correo electrónico, chat en la plataforma y formulario de contacto.</li>
                    <li><strong>Tiempo de respuesta:</strong> Quejas y reclamos se atienden en un máximo de 5 días hábiles.</li>
                    <li><strong>Trazabilidad:</strong> Cada caso recibe un número de radicado para su seguimiento.</li>
                    <li><strong>Resolución:</strong> Se busca una solución justa y oportuna para todas las partes.</li>
                    <li><strong>Mejora:</strong> Las quejas recurrentes alimentan el proceso de mejora continua.</li>
                  </ul>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">8</div>
                  <div className="terms-section-title">Indicadores de Calidad (KPIs)</div>
                </div>
                <div className="terms-section-content">
                  <p>La plataforma monitorea de forma continua los siguientes indicadores para garantizar la calidad del servicio:</p>

                  <div className="indicators-grid">
                    <div className="indicator-card">
                      <div className="indicator-value">99.5%</div>
                      <div className="indicator-label">Disponibilidad de la plataforma</div>
                    </div>
                    <div className="indicator-card">
                      <div className="indicator-value">&lt; 2s</div>
                      <div className="indicator-label">Tiempo de respuesta promedio</div>
                    </div>
                    <div className="indicator-card">
                      <div className="indicator-value">&gt; 4.5</div>
                      <div className="indicator-label">Calificación promedio de usuarios</div>
                    </div>
                    <div className="indicator-card">
                      <div className="indicator-value">95%</div>
                      <div className="indicator-label">Entregas exitosas a tiempo</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">9</div>
                  <div className="terms-section-title">Proceso de Verificación de Transportistas</div>
                </div>
                <div className="terms-section-content">
                  <p>Para garantizar la seguridad de los envíos, todos los Transportistas deben superar un proceso de verificación que incluye:</p>
                  <ul>
                    <li>Validación de identidad con documento oficial.</li>
                    <li>Verificación de antecedentes (cuando aplique).</li>
                    <li>Registro y validación del vehículo a utilizar.</li>
                    <li>Aceptación de los términos y políticas de la plataforma.</li>
                    <li>Capacitación inicial sobre el uso correcto de la aplicación.</li>
                  </ul>
                  <p>Los Transportistas que no cumplan con los estándares de calidad establecidos podrán ser suspendidos o removidos de la plataforma.</p>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">10</div>
                  <div className="terms-section-title">Sistema de Calificaciones y Reputación</div>
                </div>
                <div className="terms-section-content">
                  <p>La plataforma implementa un sistema bidireccional de calificaciones que permite:</p>
                  <ul>
                    <li>A los <strong>Remitentes</strong> calificar el servicio recibido del Transportista.</li>
                    <li>A los <strong>Receptores</strong> confirmar y calificar la entrega recibida.</li>
                    <li>A los <strong>Transportistas</strong> reportar incidencias durante el servicio.</li>
                  </ul>
                  <p>Las calificaciones son públicas dentro de la plataforma y constituyen un factor determinante para la asignación de futuros envíos. Los usuarios con calificaciones consistentemente bajas serán sujetos a revisión y posibles restricciones de uso.</p>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">11</div>
                  <div className="terms-section-title">Mejora Continua</div>
                </div>
                <div className="terms-section-content">
                  <p>La plataforma se compromete con un ciclo permanente de mejora continua basado en:</p>
                  <ul>
                    <li><strong>Revisión periódica</strong> de indicadores de calidad y satisfacción del usuario.</li>
                    <li><strong>Análisis de incidencias</strong> para identificar causas raíz y aplicar acciones correctivas.</li>
                    <li><strong>Actualización tecnológica</strong> constante de la infraestructura y funcionalidades.</li>
                    <li><strong>Retroalimentación de usuarios</strong> como insumo principal para la evolución del servicio.</li>
                    <li><strong>Auditorías internas y externas</strong> para validar el cumplimiento de los estándares de calidad.</li>
                  </ul>
                </div>
              </div>

              <div className="terms-section">
                <div className="terms-section-header">
                  <div className="terms-section-number">12</div>
                  <div className="terms-section-title">Vigencia y Actualización</div>
                </div>
                <div className="terms-section-content">
                  <p>Las presentes Políticas de Calidad entran en vigor a partir de su publicación en la plataforma y permanecen vigentes mientras el servicio esté operativo. Cualquier modificación sustancial será comunicada a los usuarios registrados con una antelación mínima de <strong>30 días calendario</strong>, a través de los canales oficiales de comunicación (correo electrónico y notificaciones dentro de la aplicación).</p>
                  <p>El uso continuado de la plataforma después de la entrada en vigor de las modificaciones implica la aceptación de las nuevas Políticas de Calidad.</p>
                </div>
              </div>

              <div className="custom-conditions">
                <div className="custom-conditions-header">
                  <div className="custom-conditions-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                  </div>
                  <div>
                    <div className="custom-conditions-title">Condiciones de Calidad Personalizables</div>
                    <div className="custom-conditions-subtitle">Cláusulas adicionales configurables por el administrador</div>
                  </div>
                </div>

                <div>
                  <div className="custom-condition-item">
                    <span className="custom-condition-number">A</span>
                    <span className="custom-condition-text"><strong>Tiempo máximo de respuesta:</strong> La plataforma garantiza una respuesta inicial a cualquier solicitud de soporte en un plazo no mayor a 2 horas hábiles.</span>
                  </div>
                  <div className="custom-condition-item">
                    <span className="custom-condition-number">B</span>
                    <span className="custom-condition-text"><strong>Cobertura geográfica:</strong> El servicio está disponible actualmente en las principales ciudades de Colombia, con expansión planificada a nivel nacional.</span>
                  </div>
                  <div className="custom-condition-item">
                    <span className="custom-condition-number">C</span>
                    <span className="custom-condition-text"><strong>Capacitación obligatoria:</strong> Todo Transportista debe completar un módulo de inducción antes de recibir su primer envío asignado.</span>
                  </div>
                  <div className="custom-condition-item">
                    <span className="custom-condition-number">D</span>
                    <span className="custom-condition-text"><strong>Auditoría trimestral:</strong> La plataforma se somete a revisiones de calidad cada tres meses, cuyos resultados se ponen a disposición de los usuarios.</span>
                  </div>
                  <div className="custom-condition-item">
                    <span className="custom-condition-number">E</span>
                    <span className="custom-condition-text"><strong>Programa de fidelidad:</strong> Los usuarios con calificaciones consistentemente altas acceden a beneficios y tarifas preferenciales.</span>
                  </div>
                </div>
              </div>

              <div className="acceptance-section">
                <label className="acceptance-checkbox-wrapper">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={accepted}
                    onChange={event => setChecked(event.target.checked)}
                  />
                  <span className="acceptance-checkmark">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                  </span>
                  <span className="acceptance-label">
                    He leído, comprendido y acepto las <strong>Políticas de Calidad</strong> de Entrega-Chain, así como los compromisos de servicio establecidos para todos los roles de usuario (Remitente, Transportista y Receptor).
                  </span>
                </label>

                <div className="acceptance-buttons">
                  <button
                    type="button"
                    className="btn-accept"
                    disabled={!accepted && !checked}
                    onClick={handleAccept}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                    <span>{accepted ? '¡Políticas Aceptadas!' : 'Aceptar Políticas de Calidad'}</span>
                  </button>
                  <button type="button" className="btn-decline" onClick={onClose}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                    <span>No Acepto - Volver</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>,
        portalHost,
      )}
    </>
  );
}
