import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import './hv.css';

const CORRECT_PASSWORD = '2027@@22031970';
const MAX_ATTEMPTS = 5;
const ERROR_HIDE_MS = 3000;
const INPUT_SHAKE_MS = 400;

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: 'Leonardo Rojas Vasilescu',
  jobTitle: 'Desarrollador FullStack .NET Core',
  email: 'rojasleonardo2015@gmail.com',
  telephone: '+573015035613',
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Medellín',
    addressRegion: 'Antioquia',
    addressCountry: 'CO',
  },
  knowsAbout: ['ASP.NET Core', 'Angular', 'React', 'C#', 'SQL Server', 'Azure DevOps', 'SCRUM', 'DDD'],
  hasCredential: {
    '@type': 'EducationalOccupationalCredential',
    credentialCategory: 'degree',
    name: 'Administración de Sistemas de Información',
    recognizedBy: {
      '@type': 'Organization',
      name: 'Universidad Jorge Tadeo Lozano',
    },
  },
};

const LOCK_ICON_PATH =
  'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM12 17c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1s3.1 1.39 3.1 3.1v2z';

const UNLOCK_BTN_ICON_PATH =
  'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM12 17c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z';

const EYE_PATH =
  'M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z';

const EYE_OFF_PATH =
  'M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z';

const NAV_LINKS = [
  { href: '#perfil', label: 'Perfil' },
  { href: '#experiencia', label: 'Experiencia' },
  { href: '#habilidades', label: 'Habilidades' },
  { href: '#educacion', label: 'Educación' },
  { href: '#datos', label: 'Datos Personales' },
  { href: '#contacto', label: 'Contacto' },
];

const PERSONAL_DATA = [
  { label: 'Documento', value: 'C.C. 79.520.623' },
  { label: 'Nacimiento', value: '22 de marzo de 1970' },
  { label: 'Ubicación', value: 'Medellín, Antioquia' },
  { label: 'Estado Civil', value: 'Soltero (1 hijo)' },
  { label: 'Visa USA', value: 'Vigencia 2023' },
  { label: 'Inglés', value: 'Lectura 80% | Escritura 60% | Conversación 50%' },
];

export default function HvPage() {
  const [navOpen, setNavOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [attemptsExhausted, setAttemptsExhausted] = useState(false);
  const [isLocked, setIsLocked] = useState(true);
  const [inputError, setInputError] = useState(false);
  const [errorVisible, setErrorVisible] = useState(false);
  const [errorText, setErrorText] = useState('Contraseña incorrecta');

  const rootRef = useRef<HTMLDivElement>(null);
  const datosRef = useRef<HTMLElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const errorTimerRef = useRef<number | undefined>(undefined);
  const shakeTimerRef = useRef<number | undefined>(undefined);
  const focusTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Leonardo Rojas Vasilescu | Desarrollador FullStack .NET';
    document.documentElement.classList.add('hv-page-html');
    document.body.classList.add('hv-page-body');
    window.scrollTo({ top: 0 });

    const structured = document.createElement('script');
    structured.type = 'application/ld+json';
    structured.dataset.hvStructured = 'true';
    structured.textContent = JSON.stringify(STRUCTURED_DATA);
    document.head.appendChild(structured);

    return () => {
      document.title = previousTitle;
      document.documentElement.classList.remove('hv-page-html');
      document.body.classList.remove('hv-page-body');
      structured.remove();
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const items = Array.from(root.querySelectorAll<HTMLElement>('.timeline-item'));
    if (typeof IntersectionObserver === 'undefined') {
      items.forEach(item => item.classList.add('hv-in-view'));
      return undefined;
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('hv-in-view');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
    items.forEach(item => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const section = datosRef.current;
    if (!section || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting || !isLocked || attemptsExhausted) return;
        if (focusTimerRef.current !== undefined) window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = window.setTimeout(() => {
          if (passwordInputRef.current && !passwordInputRef.current.disabled) {
            passwordInputRef.current.focus();
          }
        }, 500);
      });
    }, { threshold: 0.5 });
    observer.observe(section);
    return () => observer.disconnect();
  }, [isLocked, attemptsExhausted]);

  useEffect(() => () => {
    if (errorTimerRef.current !== undefined) window.clearTimeout(errorTimerRef.current);
    if (shakeTimerRef.current !== undefined) window.clearTimeout(shakeTimerRef.current);
    if (focusTimerRef.current !== undefined) window.clearTimeout(focusTimerRef.current);
  }, []);

  const showError = (message: string) => {
    setErrorText(message);
    setErrorVisible(true);
    if (errorTimerRef.current !== undefined) window.clearTimeout(errorTimerRef.current);
    errorTimerRef.current = window.setTimeout(() => setErrorVisible(false), ERROR_HIDE_MS);
  };

  const unlockData = () => {
    setIsLocked(false);
    setPassword('');
    setAttempts(0);
    setAttemptsExhausted(false);
    setErrorVisible(false);
    setInputError(false);
  };

  const lockData = () => {
    setIsLocked(true);
    setPassword('');
    setShowPassword(false);
    setAttempts(0);
    setAttemptsExhausted(false);
    setErrorVisible(false);
    setInputError(false);
    if (focusTimerRef.current !== undefined) window.clearTimeout(focusTimerRef.current);
    focusTimerRef.current = window.setTimeout(() => passwordInputRef.current?.focus(), 300);
  };

  const handlePasswordSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (attemptsExhausted) return;
    if (attempts >= MAX_ATTEMPTS) {
      showError('Has agotado los intentos. Recarga la página.');
      setAttemptsExhausted(true);
      return;
    }

    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    if (password === CORRECT_PASSWORD) {
      unlockData();
      return;
    }

    showError('Contraseña incorrecta. Intenta de nuevo.');
    setInputError(true);
    if (shakeTimerRef.current !== undefined) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => setInputError(false), INPUT_SHAKE_MS);
    setPassword('');
    passwordInputRef.current?.focus();
  };

  const remainingAttempts = MAX_ATTEMPTS - attempts;
  let attemptsText = '';
  let attemptsColor: string | undefined;
  if (attempts > 0) {
    if (remainingAttempts > 0 && remainingAttempts <= 3) {
      attemptsText = `Intentos restantes: ${remainingAttempts}`;
      attemptsColor = remainingAttempts === 1 ? 'var(--danger)' : 'var(--warning)';
    } else if (remainingAttempts <= 0) {
      attemptsText = 'Sin intentos restantes';
      attemptsColor = 'var(--danger)';
    }
  }

  const handleRootClick = (event: MouseEvent<HTMLDivElement>) => {
    const anchor = (event.target as Element).closest('a');
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href || !href.startsWith('#')) return;
    setNavOpen(false);
    if (href === '#') return;
    event.preventDefault();
    const target = document.querySelector<HTMLElement>(href);
    if (!target) return;
    const top = target.getBoundingClientRect().top + window.scrollY - 80;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <div ref={rootRef} className="hv-page hv-reveal-ready" onClick={handleRootClick}>
      <nav className={`nav${scrolled ? ' scrolled' : ''}`} role="navigation" aria-label="Navegación principal">
        <div className="nav-container">
          <a href="#" className="nav-logo">LRV</a>
          <button
            type="button"
            className={`nav-toggle${navOpen ? ' active' : ''}`}
            aria-label="Menú"
            aria-expanded={navOpen}
            onClick={() => setNavOpen(open => !open)}
          >
            <span /><span /><span />
          </button>
          <div className={`nav-links${navOpen ? ' active' : ''}`} role="menubar">
            {NAV_LINKS.map(link => (
              <a key={link.href} href={link.href} role="menuitem">{link.label}</a>
            ))}
          </div>
        </div>
      </nav>

            <header className="hero" id="inicio">
        <div className="hero-content">
          <div className="hero-avatar" aria-hidden="true">LR</div>
          <h1>Leonardo Rojas Vasilescu</h1>
          <p className="subtitle">AI Engineering | Opencode | Claude | Codex | Python AI | FastAPI | DJANGO | Docker | Desarrollador FullStack .NET Core | Angular | React | React Native </p>
          <div className="hero-contact"><a href="mailto:rojasleonardo2015@gmail.com" aria-label="Enviar email"><span className="icon">✉</span> rojasleonardo2015@gmail.com </a><a href="tel:+573015035613" aria-label="Llamar por teléfono"><span className="icon">📱</span> 301 503 56 13 </a><span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', opacity: '0.9' }}><span className="icon">📍</span> Medellín, Antioquia - Colombia </span>
          </div>
        </div>
      </header>

      <main className="main">
  <section id="perfil" aria-labelledby="perfil-title">
    <h2 className="section-title" id="perfil-title"><span className="icon">👤</span> Perfil Profesional </h2>
    <div className="profile-text">
      <p>Desarrollador con visión global en arquitectura de soluciones y una fuerte auto-formación, con más de <strong>30 años de experiencia</strong> en la construcción e implementación de soluciones de software en sectores como el bancario (Banco de Bogotá), comunicaciones (Newnet S.A.), mercadeo relacional (Evolución), ventas, distribución (Insucomputo S.A.) y manufactura (Laboratorios Laproff S.A.).</p>
      <p>Experiencia de <strong>7 años como Jefe de Sistemas</strong> administrando el recurso informático, diseñando e implementando estrategias en tecnología y liderando grupos de desarrollo de software como Arquitecto de Soluciones.</p>
      <p>Experiencia de <strong>12 años en Marketing Digital</strong>, brindando soluciones tecnológicas para Innovación, Mercadeo Relacional, Gestión de Datos, Servicio al Cliente, Mercadeo Interno, Inteligencia de Datos (Valoración de clientes, Minería de Datos, Segmentación RFM, LifeTime Value).</p>
    </div>
  </section>
  <section id="experiencia" aria-labelledby="experiencia-title">
    <h2 className="section-title" id="experiencia-title"><span className="icon">💼</span> Experiencia Laboral </h2>
    <div className="timeline">
      <article className="timeline-item">
        <div className="timeline-header">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 599 152" className="sidebar-brand-full" height="32" role="img" aria-hidden="true">
            <g>
              <g style={{ fill: 'currentColor' }}><path d="M96 24.124 57 1.608a12 12 0 0 0-12 0L6 24.124a12.034 12.034 0 0 0-6 10.393V79.55a12.033 12.033 0 0 0 6 10.392l39 22.517a12 12 0 0 0 12 0l39-22.517a12.033 12.033 0 0 0 6-10.392V34.517a12.034 12.034 0 0 0-6-10.393ZM94 79.55a4 4 0 0 1-2 3.464l-39 22.517a4 4 0 0 1-4 0L10 83.014a4 4 0 0 1-2-3.464V34.517a4 4 0 0 1 2-3.464L49 8.536a4 4 0 0 1 4 0l39 22.517a4 4 0 0 1 2 3.464V79.55Z"></path>
                <text x="22" y="75" fill="currentColor" fontFamily="Arial, sans-serif" fontSize="64" fontWeight="700" letterSpacing="1">AI</text>
              </g>
              <text x="122" y="59" fill="#80d0ff" fontFamily="Arial, sans-serif" fontSize="50" fontWeight="300" letterSpacing="1">NextMind</text>
              <text x="122" y="117" fill="currentColor" fontFamily="Arial, sans-serif" fontSize="62" fontWeight="700" letterSpacing="2" textLength="221" lengthAdjust="spacingAndGlyphs">NM</text>
            </g>
          </svg>
          <h3 className="timeline-company">Next Mind AI S.A.S. Iniciativa Propia</h3>
          <p className="timeline-role">Founder and CEO </p>
          <p className="timeline-period"><time dateTime="2026-03">Mar 2026</time> – <time dateTime="2026-12">Dic 2026</time><span className="badge">Actual Iniciativa Propia</span></p>
        </div>
        <ul className="timeline-achievements">
          <li>Envío Fácil - Logística de última milla.</li>
          <li>AI Engineering</li>
          <li>LMM Fundaciones</li>
          <li>Diseño Programación Agentica</li>
          <li>Automatización Con o sin AI</li>
          <li>RAG, MCP</li>
          <li>PostGreSQL - Redis</li>
          <li>Uso IA: Claude, Opencode, Codex, ChatGPT Plus, DeepSeek, N8N (Nodos IA), Oxidian</li>
        </ul>
        <div className="timeline-tools"><span className="tool-tag">Python - FastAPI - Django</span><span className="tool-tag">ASP.NET Core</span><span className="tool-tag">EF Core</span><span className="tool-tag">React</span><span className="tool-tag">Angular</span><span className="tool-tag">Azure DevOps</span><span className="tool-tag">SCRUM</span><span className="tool-tag">DDD</span><span className="tool-tag">REST API</span><span className="tool-tag">MSSQL Server</span><span className="tool-tag">MySQL</span><span className="tool-tag">PostgreSQL</span>
        </div>
      </article>
      <article className="timeline-item">
        <div className="timeline-header">
          <h3 className="timeline-company">Softgic S.A.S. — Cliente: MANE</h3>
          <p className="timeline-role">Desarrollador FullStack .NET Core, Angular, React</p>
          <p className="timeline-period"><time dateTime="2021-02">Feb 2021</time> – <time dateTime="2026-03">Mar 2026</time></p>
        </div>
        <ul className="timeline-achievements">
          <li>Desarrollo, evolución y mantenimiento de aplicaciones de Facturación Electrónica (Administración y envío facturas Operador Tecnológico)</li>
          <li>Presupuesto Ventas</li>
          <li>Administración Recurso Humano</li>
          <li>Etiquetado Producción (Generación etiquetas producto terminado, planta sabores y fragancias)</li>
          <li>Uso IA: Codex, ChatGPT Plus, DeepSeek, N8N (Nodos IA)</li>
        </ul>
        <div className="timeline-tools"><span className="tool-tag">ASP.NET Core</span><span className="tool-tag">EF Core</span><span className="tool-tag">React</span><span className="tool-tag">Angular</span><span className="tool-tag">Azure DevOps</span><span className="tool-tag">SCRUM</span><span className="tool-tag">DDD</span><span className="tool-tag">REST API</span><span className="tool-tag">MSSQL Server</span><span className="tool-tag">MySQL</span><span className="tool-tag">PostgreSQL</span>
        </div>
      </article>
      <article className="timeline-item">
        <div className="timeline-header">
          <h3 className="timeline-company">IG Services S.A.S. — Intergrupo</h3>
          <p className="timeline-role">Ingeniero Desarrollador Intermedio</p>
          <p className="timeline-period"><time dateTime="2020-06">Jun 2020</time> – <time dateTime="2020-10">Oct 2020</time></p>
        </div>
        <ul className="timeline-achievements">
          <li>Desarrollo, evolución y mantenimiento aplicaciones Cliente EPM (OCG-Compras)</li>
        </ul>
        <div className="timeline-tools"><span className="tool-tag">ASP.NET MVC</span><span className="tool-tag">C#</span><span className="tool-tag">Angular 10</span><span className="tool-tag">MSSQL Server 2016</span><span className="tool-tag">Azure DevOps</span><span className="tool-tag">Bootstrap</span><span className="tool-tag">jQuery</span>
        </div>
      </article>
      <article className="timeline-item">
        <div className="timeline-header">
          <h3 className="timeline-company">Multienlace S.A.S.</h3>
          <p className="timeline-role">Desarrollador de Software</p>
          <p className="timeline-period"><time dateTime="2017-05">May 2017</time> – <time dateTime="2018-03">Mar 2018</time></p>
        </div>
        <ul className="timeline-achievements">
          <li>Desarrollo y mantenimiento de aplicaciones bancarias (Banco Santander España) en tecnología .NET n-capas</li>
        </ul>
        <div className="timeline-tools"><span className="tool-tag">ASP.NET MVC</span><span className="tool-tag">C#</span><span className="tool-tag">MSSQL Server</span><span className="tool-tag">AngularJS</span><span className="tool-tag">Ext.NET</span><span className="tool-tag">Bootstrap</span><span className="tool-tag">SOA</span>
        </div>
      </article>
      <article className="timeline-item">
        <div className="timeline-header">
          <h3 className="timeline-company">Laboratorios Laproff S.A.</h3>
          <p className="timeline-role">Desarrollador de Software</p>
          <p className="timeline-period"><time dateTime="2011-05">May 2011</time> – <time dateTime="2015-02">Feb 2015</time></p>
        </div>
        <ul className="timeline-achievements">
          <li>Control de Tiempos – Planta Producción (Aplicación Web)</li>
          <li>Captura datos procesos – Planta Producción (Aplicación Web)</li>
          <li>Administración Turnos – Planta Producción (Aplicación Windows)</li>
          <li>Reportes Web Fuerza de Ventas (Aplicación Web)</li>
          <li>Intranet para Reportes Gerenciales (Aplicación Web)</li>
          <li>Portal Clientes (Aplicación Web)</li>
          <li>Intranet Módulo de Compras (Aplicación Web)</li>
          <li>Módulo Administración de la Estructura Organizacional (Híbrido Web-Windows)</li>
        </ul>
        <div className="timeline-tools"><span className="tool-tag">ASP.NET MVC</span><span className="tool-tag">C#</span><span className="tool-tag">MSSQL Server</span><span className="tool-tag">AngularJS</span><span className="tool-tag">jQuery</span><span className="tool-tag">Bootstrap</span><span className="tool-tag">XP</span>
        </div>
      </article>
      <article className="timeline-item">
        <div className="timeline-header">
          <h3 className="timeline-company">Evolución — Agencia Mercadeo Relacional</h3>
          <p className="timeline-role">Jefe de Sistemas</p>
          <p className="timeline-period"><time dateTime="2008-10">Oct 2008</time> – <time dateTime="2011-05">May 2011</time></p>
        </div>
        <ul className="timeline-achievements">
          <li>Desarrollo aplicación de CRM – Fidelización (Maestros Argos)</li>
          <li>Aplicación registro de facturas y sorteos electrónicos (Premium Plaza)</li>
          <li>Aplicación administración de contactos y redención de incentivos (Electróferia)</li>
          <li>Diseño e implementación boletín electrónico, campañas emailing, telemercadeo, encuestas de satisfacción</li>
          <li>Diseño, desarrollo e implementación del Sitio Web Corporativo Evolución</li>
          <li>Depuración Bases de Datos (C.C. Monterrey)</li>
        </ul>
        <div className="timeline-tools"><span className="tool-tag">C#</span><span className="tool-tag">ASP.NET MVC</span><span className="tool-tag">Windows Forms</span><span className="tool-tag">MSSQL Server 2008</span><span className="tool-tag">AJAX</span><span className="tool-tag">SOA</span>
        </div>
      </article>
      <article className="timeline-item">
        <div className="timeline-header">
          <h3 className="timeline-company">Insucomputo S.A.</h3>
          <p className="timeline-role">Jefe de Sistemas</p>
          <p className="timeline-period"><time dateTime="2005-05">May 2005</time> – <time dateTime="2008-10">Oct 2008</time></p>
        </div>
        <ul className="timeline-achievements">
          <li>Renovación infraestructura tecnológica (80%) Hardware-Software</li>
          <li>Desarrollo ERP (Inventarios, Ventas, POS, Pedidos, Facturación, Cartera)</li>
          <li>Desarrollo sitio Web Corporativo y Extranet (CRM Clientes)</li>
          <li>Desarrollo SIP (Sistema Integral de Pedidos) para licitaciones públicas</li>
        </ul>
        <div className="timeline-tools"><span className="tool-tag">ASP.NET</span><span className="tool-tag">C#</span><span className="tool-tag">Web Services</span><span className="tool-tag">AJAX</span><span className="tool-tag">SQL Server 2000</span><span className="tool-tag">Patrones de Diseño</span><span className="tool-tag">ISO</span>
        </div>
      </article>
      <article className="timeline-item">
        <div className="timeline-header">
          <h3 className="timeline-company">Banco de Bogotá</h3>
          <p className="timeline-role">Coordinador de Comunicaciones / Analista Programador / Soporte Técnico</p>
          <p className="timeline-period"><time dateTime="1991-01">Ene 1991</time> – <time dateTime="2000-05">May 2000</time></p>
        </div>
        <ul className="timeline-achievements">
          <li>Coordinador de Comunicaciones (3 años): Unificación plan de direccionamiento IP, integración sistemas de comunicación de entidades fusionadas</li>
          <li>Analista Programador (5 años): Proyectos CDATS, Ahorro, Caja, Visado, Crédito, Cartera</li>
          <li>Aplicación Windows para monitoreo de enlaces de comunicación TCP/IP</li>
          <li>Soporte Técnico (3 años): Administración RED Novell sistema en línea</li>
        </ul>
        <div className="timeline-tools"><span className="tool-tag">FoxPro</span><span className="tool-tag">Delphi</span><span className="tool-tag">Visual FoxPro</span><span className="tool-tag">Oracle 8i</span><span className="tool-tag">Novell</span><span className="tool-tag">TCP/IP</span>
        </div>
      </article>
    </div>
  </section>
  <section id="habilidades" aria-labelledby="habilidades-title">
    <h2 className="section-title" id="habilidades-title"><span className="icon">⚡</span> Conocimientos Técnicos </h2>
    <div className="skills-grid">
      <div className="skill-category">
        <h3 className="skill-category-title">Backend</h3>
        <div className="skill-tags"><span className="skill-tag">ASP.NET Core 3.1</span><span className="skill-tag">ASP.NET MVC</span><span className="skill-tag">C# Avanzado</span><span className="skill-tag">RESTful APIs</span><span className="skill-tag">EF Core</span><span className="skill-tag">Node.js</span><span className="skill-tag">.NET Framework</span>
        </div>
      </div>
      <div className="skill-category">
        <h3 className="skill-category-title">Frontend</h3>
        <div className="skill-tags"><span className="skill-tag">Angular 10+</span><span className="skill-tag">React</span><span className="skill-tag">TypeScript ES6</span><span className="skill-tag">JavaScript</span><span className="skill-tag">HTML5</span><span className="skill-tag">CSS3</span><span className="skill-tag">Bootstrap</span><span className="skill-tag">jQuery</span>
        </div>
      </div>
      <div className="skill-category">
        <h3 className="skill-category-title">Bases de Datos</h3>
        <div className="skill-tags"><span className="skill-tag">SQL Server</span><span className="skill-tag">T-SQL</span><span className="skill-tag">MySQL</span><span className="skill-tag">PostgreSQL</span><span className="skill-tag">Oracle 8i</span>
        </div>
      </div>
      <div className="skill-category">
        <h3 className="skill-category-title">Metodologías y Arquitectura</h3>
        <div className="skill-tags"><span className="skill-tag">SCRUM</span><span className="skill-tag">Azure DevOps</span><span className="skill-tag">DDD</span><span className="skill-tag">POO</span><span className="skill-tag">UML</span><span className="skill-tag">Patrones de Diseño</span><span className="skill-tag">N-Capas</span><span className="skill-tag">SOA</span><span className="skill-tag">XP</span>
        </div>
      </div>
      <div className="skill-category">
        <h3 className="skill-category-title">Herramientas e IA</h3>
        <div className="skill-tags"><span className="skill-tag">Visual Studio</span><span className="skill-tag">VS Code</span><span className="skill-tag">Git</span><span className="skill-tag">ChatGPT</span><span className="skill-tag">DeepSeek</span><span className="skill-tag">N8N</span><span className="skill-tag">Codex</span>
        </div>
      </div>
      <div className="skill-category">
        <h3 className="skill-category-title">Otros</h3>
        <div className="skill-tags"><span className="skill-tag">PHP/Laravel</span><span className="skill-tag">XAMPP</span><span className="skill-tag">SOAP</span><span className="skill-tag">Web Services</span><span className="skill-tag">AJAX</span><span className="skill-tag">Material Design</span>
        </div>
      </div>
    </div>
  </section>
  <section id="educacion" aria-labelledby="educacion-title">
    <h2 className="section-title" id="educacion-title"><span className="icon">🎓</span> Formación Profesional </h2>
    <div className="education-card">
      <h3>Administración de Sistemas de Información</h3>
      <p>Universidad Jorge Tadeo Lozano — Bogotá D.C.</p>
    </div>
    <h3 style={{ marginTop: '2rem', marginBottom: '1rem', fontSize: '1.1rem', color: 'var(--primary)' }}>Formación Continua</h3>
    <div className="cert-list">
      <div className="cert-item">
        <div className="cert-icon">📜</div>
        <div className="cert-info">
          <h4>Developing XML Web Services Using Microsoft ASP.NET (24h)</h4>
          <p>Intelligent Training — Curso Oficial Microsoft 2524 — 2004</p>
        </div>
      </div>
      <div className="cert-item">
        <div className="cert-icon">📜</div>
        <div className="cert-info">
          <h4>COM+ APP.NET Enterprise Services (40h)</h4>
          <p>Intelligent Training — Curso Oficial Microsoft 2557 — 2004</p>
        </div>
      </div>
      <div className="cert-item">
        <div className="cert-icon">📜</div>
        <div className="cert-info">
          <h4>Developing MS ASP.NET Visual Studio (40h)</h4>
          <p>Intelligent Training — Curso Oficial Microsoft 2310 — 2004</p>
        </div>
      </div>
      <div className="cert-item">
        <div className="cert-icon">🌐</div>
        <div className="cert-info">
          <h4>Programa "Spot Light" — 12 Niveles Idioma Inglés</h4>
          <p>Colombo Americano — Bogotá D.C. — 2002</p>
        </div>
      </div>
    </div>
  </section>
        <section id="datos" ref={datosRef} aria-labelledby="datos-title">
          <h2 className="section-title" id="datos-title">
            <span className="icon">🔒</span> Datos Personales
            <span id="unlockStatus" className={`unlock-success${!isLocked ? ' visible' : ''}`} style={{ marginLeft: 'auto' }}>
              ✓ Desbloqueado
              <button
                type="button"
                className="relock-btn"
                id="relockBtn"
                aria-label="Volver a bloquear"
                onClick={event => {
                  event.stopPropagation();
                  lockData();
                }}
              >
                🔒 Bloquear
              </button>
            </span>
          </h2>
          <div className={`personal-data-wrapper${!isLocked ? ' unlocked' : ''}`} id="personalDataWrapper">
            <div
              className={`lock-overlay${!isLocked ? ' unlocked' : ''}`}
              id="lockOverlay"
              role="dialog"
              aria-labelledby="lockTitle"
              aria-modal="true"
            >
              <div className="lock-icon-container" aria-hidden="true">
                <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path d={LOCK_ICON_PATH} />
                </svg>
              </div>
              <h3 id="lockTitle">Sección Protegida</h3>
              <p>Los datos personales están protegidos. Ingresa la contraseña para desbloquear esta sección.</p>
              <form className="password-form" id="passwordForm" autoComplete="off" onSubmit={handlePasswordSubmit}>
                <div className="password-input-wrapper">
                  <input
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    id="passwordInput"
                    className={`password-input${inputError ? ' error' : ''}`}
                    placeholder="Ingresa la contraseña"
                    aria-label="Contraseña"
                    autoComplete="off"
                    required
                    value={password}
                    disabled={attemptsExhausted}
                    onChange={event => setPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    className="toggle-password"
                    id="togglePassword"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setShowPassword(visible => !visible)}
                  >
                    <svg id="eyeIcon" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                      <path d={showPassword ? EYE_OFF_PATH : EYE_PATH} />
                    </svg>
                  </button>
                </div>
                <button type="submit" className="unlock-btn" disabled={attemptsExhausted}>
                  <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path d={UNLOCK_BTN_ICON_PATH} />
                  </svg>
                  Desbloquear
                </button>
                <div className={`error-message${errorVisible ? ' visible' : ''}`} id="errorMessage" role="alert">
                  <span>⚠</span> <span id="errorText">{errorText}</span>
                </div>
                <div
                  className="attempts-counter"
                  id="attemptsCounter"
                  style={attemptsText ? { color: attemptsColor } : undefined}
                >
                  {attemptsText}
                </div>
              </form>
            </div>

            <div className="personal-grid" id="personalDataContent" aria-hidden={isLocked}>
              {PERSONAL_DATA.map(item => (
                <div className="personal-item" key={item.label}>
                  <span className="label">{item.label}</span>
                  <span className="value">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

            <footer className="footer" id="contacto">
        <p>¿Interesado en mi perfil? ¡Hablemos!</p><a href="mailto:rojasleonardo2015@gmail.com" className="cta">Contactar por Email</a>
        <p style={{ marginTop: '1.5rem', fontSize: '0.75rem', opacity: '0.6' }}>© 2026 Leonardo Rojas Vasilescu. Todos los derechos reservados.</p>
      </footer>
    </div>
  );
}
