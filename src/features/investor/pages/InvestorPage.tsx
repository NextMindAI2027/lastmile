import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import './investor.css';

const SECTION_IDS = [
  'hero',
  'problem',
  'solution',
  'tech',
  'market',
  'business',
  'strategy',
  'metrics',
  'invest',
] as const;

type SectionId = (typeof SECTION_IDS)[number];

const NAV_ITEMS: Array<{ target: SectionId; label: string }> = [
  { target: 'hero', label: 'Inicio' },
  { target: 'problem', label: 'Problema' },
  { target: 'solution', label: 'Solución' },
  { target: 'tech', label: 'Tecnología' },
  { target: 'market', label: 'Mercado' },
  { target: 'business', label: 'Modelo' },
  { target: 'strategy', label: 'Estrategia' },
  { target: 'metrics', label: 'Métricas' },
  { target: 'invest', label: 'Inversión' },
];

const PROBLEM_STATS = [
  { value: '3%', lines: ['de la facturación anual', 'se pierde por fraude'] },
  { value: '67%', lines: ['de entregas fallidas', 'en zonas urbanas'] },
  { value: '0', lines: ['pruebas inmutables', 'en el sistema actual'] },
  { value: '24h', lines: ['promedio para resolver', 'una disputa'] },
];

const PAIN_POINTS = [
  {
    icon: '🚨',
    title: 'Remitentes',
    text: '"No sé si mi paquete llegó a la persona correcta. El transportador dice que lo entregó pero yo no tengo prueba."',
  },
  {
    icon: '😤',
    title: 'Transportadores',
    text: '"Me acusan de robos o entregas falsas. Mi palabra no vale. No tengo forma de demostrar mi trabajo honesto."',
  },
  {
    icon: '😟',
    title: 'Destinatarios',
    text: '"El repartidor me pide que firme en un papel o que le dicte un código. No me siento seguro con el proceso."',
  },
];

const MARKET_CARDS = [
  {
    className: 'tam',
    label: 'TAM · Total Addressable',
    value: '$300B',
    description: 'Mercado global de logística de última milla (2026)',
  },
  {
    className: 'sam',
    label: 'SAM · Serviceable',
    value: '$45B',
    description: 'Logística blockchain en LATAM + Europa',
  },
  {
    className: 'som',
    label: 'SOM · Obtenible (5 años)',
    value: '$800M',
    description: 'Captura proyectada con expansión regional',
  },
];

const MARKET_STATS = [
  { label: 'Crecimiento anual', value: '15%' },
  { label: 'Adopción WhatsApp', value: '87%' },
  { label: 'Engagement LinkedIn B2B', value: '+14.8%' },
  { label: 'TikTok/Instagram B2C', value: '74%' },
];

const PHASES = [
  {
    title: '🎯 Fase 1 · Atención',
    days: 'Días 1-30',
    objective: 'Generar conciencia sobre el fraude en entregas y posicionar Envío Fácil como la solución.',
    metrics: ['Alcance e impresiones', '+Seguidores', 'Webinar día 15'],
  },
  {
    title: '💡 Fase 2 · Interés',
    days: 'Días 31-60',
    objective: 'Educar sobre QR único y reputación hiperlocal. Capturar leads calificados.',
    metrics: ['CTR al sitio', 'Lista de espera', 'Taller día 45'],
  },
  {
    title: '🔥 Fase 3 · Deseo',
    days: 'Días 61-80',
    objective: 'Prueba social y casos de éxito tempranos. Lanzamiento en mercado local.',
    metrics: ['Conversión leads', 'Tarjetas escaneadas', 'Lanzamiento día 75'],
  },
  {
    title: '🚀 Fase 4 · Acción y Loop',
    days: 'Días 81-90+',
    objective: 'Onboarding masivo y activación del ciclo de retroalimentación con embajadores de zona.',
    metrics: ['Usuarios registrados', 'Embajadores activos', 'Evento día 90'],
  },
];

const PRIMARY_METRICS = [
  { value: '50K', label: 'Envíos procesados' },
  { value: '2.5K', label: 'Transportadores activos' },
  { value: '800', label: 'Comercios suscritos' },
  { value: '99.7%', label: 'Tasa de entrega exitosa' },
];

const SECONDARY_METRICS = [
  { value: '$1.2M', label: 'ARR proyectado' },
  { value: '68%', label: 'Margen bruto' },
  { value: '4.2x', label: 'LTV / CAC ratio' },
];

const FUND_USES = [
  { label: 'Uso de fondos', value: '40% Tecnología' },
  { label: 'Uso de fondos', value: '35% Marketing' },
  { label: 'Uso de fondos', value: '25% Operaciones' },
];

type IconProps = { className?: string };

function SvgIcon({ className = '', children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      className={className || undefined}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function MoneyIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </SvgIcon>
  );
}

function PlayCircleIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="10" />
      <polygon points="10 8 16 12 10 16 10 8" />
    </SvgIcon>
  );
}

function ChevronDownIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <polyline points="6 9 12 15 18 9" />
    </SvgIcon>
  );
}

function GridIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" />
    </SvgIcon>
  );
}

function ShieldIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </SvgIcon>
  );
}

function StarIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </SvgIcon>
  );
}

function WindowIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="9" y1="21" x2="9" y2="9" />
    </SvgIcon>
  );
}

function ImageIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </SvgIcon>
  );
}

function PinIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </SvgIcon>
  );
}

function MonitorIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
      <line x1="8" y1="21" x2="16" y2="21" />
      <line x1="12" y1="17" x2="12" y2="21" />
    </SvgIcon>
  );
}

function StoreIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
      <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
    </SvgIcon>
  );
}

function UsersIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </SvgIcon>
  );
}

function BoxIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
    </SvgIcon>
  );
}

function MailIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </SvgIcon>
  );
}

function NextMindLogo({ className }: { className: string }) {
  return (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 343 131" role="img" aria-label="NextMindAI">
      <g>
        <g style={{ fill: 'currentColor' }}>
          <path d="M96 24.124 57 1.608a12 12 0 0 0-12 0L6 24.124a12.034 12.034 0 0 0-6 10.393V79.55a12.033 12.033 0 0 0 6 10.392l39 22.517a12 12 0 0 0 12 0l39-22.517a12.033 12.033 0 0 0 6-10.392V34.517a12.034 12.034 0 0 0-6-10.393ZM94 79.55a4 4 0 0 1-2 3.464l-39 22.517a4 4 0 0 1-4 0L10 83.014a4 4 0 0 1-2-3.464V34.517a4 4 0 0 1 2-3.464L49 8.536a4 4 0 0 1 4 0l39 22.517a4 4 0 0 1 2 3.464V79.55Z" />
          <text x="22" y="75" fill="currentColor" fontFamily="Arial, sans-serif" fontSize="64" fontWeight="700" letterSpacing="1">AI</text>
        </g>
        <text x="122" y="59" fill="#80d0ff" fontFamily="Arial, sans-serif" fontSize="50" fontWeight="300" letterSpacing="1">NextMind</text>
        <text x="122" y="117" fill="currentColor" fontFamily="Arial, sans-serif" fontSize="62" fontWeight="700" letterSpacing="2" textLength="221" lengthAdjust="spacingAndGlyphs">NM</text>
      </g>
    </svg>
  );
}

function BrandName({ className = '' }: { className?: string }) {
  return (
    <span className={`investor-brand-name${className ? ` ${className}` : ''}`}>
      <span className="investor-brand-envio">Envío</span>{' '}
      <span className="investor-brand-facil">Fácil</span>
    </span>
  );
}

function renderBrandText(text: string): ReactNode {
  const parts = text.split('Envío Fácil');
  if (parts.length === 1) return text;
  return parts.map((part, index) => (
    <Fragment key={index}>
      {part}
      {index < parts.length - 1 && <BrandName />}
    </Fragment>
  ));
}

function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.1 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`fade-in${visible ? ' visible' : ''}${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  );
}

const PILLARS: Array<{ number: string; icon: ReactNode; title: string; text: string }> = [
  {
    number: 'Pilar 01',
    icon: <GridIcon />,
    title: 'QR de un solo uso',
    text: 'Cada código se autodestruye tras el escaneo. Imposible de clonar, fotocopiar o reutilizar. Cero fraude garantizado.',
  },
  {
    number: 'Pilar 02',
    icon: <ShieldIcon />,
    title: 'Blockchain Hyperledger',
    text: 'Cada actor es un nodo validador. El registro es inmutable, transparente y genera no-repudio legal entre las partes.',
  },
  {
    number: 'Pilar 03',
    icon: <StarIcon />,
    title: 'Reputación Hiperlocal',
    text: 'La confianza es de barrio. El historial de entregas exitosas por zona geográfica se convierte en un activo reputacional tangible.',
  },
];

const TECH_CARDS: Array<{ icon: ReactNode; title: string; text: string }> = [
  {
    icon: <WindowIcon className="card-svg" />,
    title: 'Hyperledger Fabric',
    text: 'Red blockchain permissionada. Cada participante (remitente, transportador, destinatario) opera como nodo validador. Transacciones privadas, rápidas y sin consumo energético de PoW.',
  },
  {
    icon: <ImageIcon className="card-svg" />,
    title: 'QR Dinámico Criptográfico',
    text: 'Códigos generados con firma digital, vinculados al destinatario y con TTL de un solo uso. Imposibles de clonar o reutilizar. Validación en tiempo real contra la red blockchain.',
  },
  {
    icon: <PinIcon className="card-svg" />,
    title: 'Geolocalización Hiperlocal',
    text: 'Zonas demarcadas por código postal y polígonos geográficos. Algoritmo de reputación que pondera entregas exitosas por área, creando círculos de confianza verificables.',
  },
  {
    icon: <MonitorIcon className="card-svg" />,
    title: 'App Multiplataforma',
    text: 'PWA progresiva con cámara nativa para escaneo QR, firma digital biométrica, captura de evidencia fotográfica con GPS y timestamp inmutable.',
  },
];

const REVENUE_STREAMS: Array<{ icon: ReactNode; title: string; text: string; percent: string }> = [
  {
    icon: <MoneyIcon />,
    title: 'Comisión por transacción',
    text: 'Fee del 2-5% sobre cada envío completado exitosamente en la plataforma',
    percent: '40%',
  },
  {
    icon: <StoreIcon />,
    title: 'Suscripción comercios (SaaS)',
    text: 'Planes mensuales para comercios con volumen alto de envíos ($49-$299/mes)',
    percent: '30%',
  },
  {
    icon: <UsersIcon />,
    title: 'Reputación Premium',
    text: 'Transportadores pagan por destacar su perfil y acceder a más envíos en su zona',
    percent: '15%',
  },
  {
    icon: <BoxIcon />,
    title: 'Data & Analytics B2B',
    text: 'Reportes de eficiencia logística, mapas de calor y benchmarking para grandes retailers',
    percent: '15%',
  },
];

export default function InvestorPage() {
  const [activeSection, setActiveSection] = useState<SectionId>('hero');

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Envío Fácil · NextMindAI — Brochure para Inversionistas';
    document.documentElement.classList.add('investor-page-html');
    document.body.classList.add('investor-page-body');
    return () => {
      document.title = previousTitle;
      document.documentElement.classList.remove('investor-page-html');
      document.body.classList.remove('investor-page-body');
    };
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          setActiveSection(entry.target.id as SectionId);
        }
      });
    }, { threshold: 0.3 });

    SECTION_IDS.forEach(id => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, []);

  const scrollToSection = (id: SectionId) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="investor-page">
      <div className="bg-blob blob-1" aria-hidden="true" />
      <div className="bg-blob blob-2" aria-hidden="true" />
      <div className="bg-blob blob-3" aria-hidden="true" />

      <nav className="nav-sidebar" aria-label="Secciones del brochure">
        {NAV_ITEMS.map(item => (
          <button
            key={item.target}
            type="button"
            className={`nav-dot${activeSection === item.target ? ' active' : ''}`}
            data-label={item.label}
            data-target={item.target}
            aria-label={item.label}
            aria-current={activeSection === item.target ? 'true' : undefined}
            onClick={() => scrollToSection(item.target)}
          />
        ))}
      </nav>

      <section className="hero section" id="hero">
        <div className="section-content">
          <NextMindLogo className="hero-logo" />

          <div className="hero-badge">
            <span className="dot" />
            <span>Oportunidad de Inversión · Capital Semilla</span>
          </div>

          <h1>
            <BrandName className="hero-brand-name" /><br />
            El futuro de la última milla
          </h1>

          <p className="hero-subtitle">
            Plataforma blockchain que elimina el fraude en entregas mediante QR de un solo uso,
            trazabilidad inmutable con Hyperledger Fabric y reputación hiperlocal.
          </p>

          <div className="hero-cta">
            <a href="#invest" className="btn btn-primary">
              <MoneyIcon />
              Ver Oportunidad
            </a>
            <a href="#solution" className="btn btn-secondary">
              <PlayCircleIcon />
              Conocer el Producto
            </a>
          </div>

          <div className="scroll-indicator">
            <ChevronDownIcon />
            <span>Desliza para explorar</span>
          </div>
        </div>
      </section>

      <section className="section" id="problem">
        <div className="section-content">
          <Reveal>
            <div className="section-label"><span className="num">01</span> El Problema</div>
            <h2 className="section-title">
              El fraude en la <span className="highlight">última milla</span> cuesta miles de millones
            </h2>
            <p className="section-subtitle">
              Cada día, millones de paquetes se pierden, se entregan a la persona equivocada
              o son víctimas de firmas falsas.
            </p>
          </Reveal>

          {/* Indicadores de "01 El Problema" comentados temporalmente.
          <Reveal className="card-grid cols-4 problem-grid">
            {PROBLEM_STATS.map(stat => (
              <div className="problem-stat" key={stat.value}>
                <div className="number">{stat.value}</div>
                <div className="label">
                  {stat.lines[0]}<br />{stat.lines[1]}
                </div>
              </div>
            ))}
          </Reveal>
          */}

          <Reveal className="card-grid cols-3">
            {PAIN_POINTS.map(point => (
              <div className="card" key={point.title}>
                <div className="card-icon orange">{point.icon}</div>
                <h3>{point.title}</h3>
                <p>{point.text}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section" id="solution">
        <div className="section-content">
          <Reveal>
            <div className="section-label"><span className="num">02</span> La Solución</div>
            <h2 className="section-title">
              <BrandName />: Confianza verificada en cada entrega
            </h2>
            <p className="section-subtitle">
              Una plataforma que conecta remitentes, transportadores y destinatarios en un{' '}
              <strong>Círculo de Confianza</strong> hiperlocal, donde cada transacción se sella
              con un QR irrepetible y un registro inmutable en blockchain.
            </p>
          </Reveal>

          <Reveal className="card-grid cols-3">
            {PILLARS.map(pillar => (
              <div className="card pillar-card" key={pillar.number}>
                <div className="pillar-number">{pillar.number}</div>
                <div className="pillar-icon">{pillar.icon}</div>
                <h3>{pillar.title}</h3>
                <p>{pillar.text}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section" id="tech">
        <div className="section-content">
          <Reveal>
            <div className="section-label"><span className="num">03</span> Tecnología</div>
            <h2 className="section-title">
              Stack tecnológico de <span className="highlight">clase mundial</span>
            </h2>
            <p className="section-subtitle">
              Combinamos las tecnologías más robustas del mercado para ofrecer una solución
              escalable, segura y auditables.
            </p>
          </Reveal>

          <Reveal className="card-grid cols-2">
            {TECH_CARDS.map(card => (
              <div className="card" key={card.title}>
                <div className="card-icon blue">{card.icon}</div>
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section" id="market">
        <div className="section-content">
          <Reveal>
            <div className="section-label"><span className="num">04</span> Mercado</div>
            <h2 className="section-title">
              Una oportunidad de <span className="highlight">$300B+</span> en logística de última milla
            </h2>
            <p className="section-subtitle">
              El mercado de última milla crece al 15% anual. Las soluciones blockchain aplicadas
              a logística representan el segmento de mayor crecimiento tecnológico.
            </p>
          </Reveal>

          <Reveal className="card-grid cols-3">
            {MARKET_CARDS.map(card => (
              <div className={`card market-card ${card.className}`} key={card.className}>
                <div className="market-label">{card.label}</div>
                <div className="market-value">{card.value}</div>
                <div className="market-desc">{card.description}</div>
              </div>
            ))}
          </Reveal>

          <Reveal className="card-grid cols-4 market-extra">
            {MARKET_STATS.map(stat => (
              <div className="card market-stat-card" key={stat.label}>
                <div className="market-stat-label">{stat.label}</div>
                <div className="market-stat-value">{stat.value}</div>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section" id="business">
        <div className="section-content">
          <Reveal>
            <div className="section-label"><span className="num">05</span> Modelo de Negocio</div>
            <h2 className="section-title">
              Múltiples fuentes de <span className="highlight">ingreso recurrente</span>
            </h2>
            <p className="section-subtitle">
              Modelo SaaS + transaccional con márgenes altos y escalabilidad comprobada
              en el sector logístico.
            </p>
          </Reveal>

          <Reveal>
            {REVENUE_STREAMS.map(stream => (
              <div className="revenue-stream" key={stream.title}>
                <div className="revenue-icon">{stream.icon}</div>
                <div className="revenue-info">
                  <h4>{stream.title}</h4>
                  <p>{stream.text}</p>
                </div>
                <div className="revenue-percent">{stream.percent}</div>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section" id="strategy">
        <div className="section-content">
          <Reveal>
            <div className="section-label"><span className="num">06</span> Estrategia de Go-to-Market</div>
            <h2 className="section-title">
              Plan de 90 días: <span className="highlight">AIDA + Marketing Loop</span>
            </h2>
            <p className="section-subtitle">
              Estrategia de crecimiento basada en el embudo AIDA, retroalimentada con prueba social
              real de los primeros usuarios.
            </p>
          </Reveal>

          <Reveal className="phase-timeline">
            {PHASES.map(phase => (
              <div className="phase-item" key={phase.title}>
                <div className="phase-header">
                  <div className="phase-title">{phase.title}</div>
                  <div className="phase-days">{phase.days}</div>
                </div>
                <div className="phase-objective">{renderBrandText(phase.objective)}</div>
                <div className="phase-metrics">
                  {phase.metrics.map(metric => (
                    <span className="phase-metric" key={metric}>{metric}</span>
                  ))}
                </div>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section" id="metrics">
        <div className="section-content">
          <Reveal>
            <div className="section-label"><span className="num">07</span> Proyecciones</div>
            <h2 className="section-title">
              Métricas clave a <span className="highlight">12 meses</span>
            </h2>
            <p className="section-subtitle">
              Proyecciones conservadoras basadas en benchmarks del sector y validación
              con pilotos en 3 ciudades.
            </p>
          </Reveal>

          <Reveal className="card-grid cols-4">
            {PRIMARY_METRICS.map(metric => (
              <div className="card metric-card" key={metric.label}>
                <div className="metric-value">{metric.value}</div>
                <div className="metric-label">{metric.label}</div>
              </div>
            ))}
          </Reveal>

          <Reveal className="card-grid cols-3 metrics-secondary">
            {SECONDARY_METRICS.map(metric => (
              <div className="card metric-card" key={metric.label}>
                <div className="metric-value">{metric.value}</div>
                <div className="metric-label">{metric.label}</div>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="section" id="invest">
        <div className="section-content">
          <Reveal>
            <div className="cta-section">
              <div className="section-label cta-label"><span className="num">08</span> La Oportunidad</div>
              <h2>
                Únete a la revolución de la<br />
                <span className="cta-highlight">última milla segura</span>
              </h2>
              <p>
                Buscamos inversionistas estratégicos que compartan nuestra visión de transformar
                la logística mediante blockchain y confianza hiperlocal.
              </p>

              <div className="cta-amount">
                <span className="label">Capital Semilla</span>
                <span className="value">$2.5M COP</span>
              </div>

              <div className="cta-uses">
                {FUND_USES.map(item => (
                  <div className="cta-use" key={item.value}>
                    <div className="cta-use-label">{item.label}</div>
                    <div className="cta-use-value">{item.value}</div>
                  </div>
                ))}
              </div>

              <div className="hero-cta">
                <a href="mailto:rojasleonardo2015@gmail.com" className="btn btn-primary">
                  <MailIcon />
                  Agendar reunión
                </a>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <footer className="footer">
        <NextMindLogo className="footer-logo" />
        <p><strong className="footer-strong"><BrandName /></strong> · by NextMindAI</p>
        <p className="footer-small">Confianza hiperlocal. Validada en blockchain.</p>
        <div className="contact">
          <a href="mailto:rojasleonardo2015@gmail.com">rojasleonardo2015@gmail.com</a>
          <a href="https://enviofacil.tech">enviofacil.tech</a>
          <a href="tel:+573015035613">+57 301 503 56 13</a>
        </div>
        <p className="footer-legal">
          © 2026 NextMindAI S.A.S. · Documento confidencial para inversionistas · v1.0
        </p>
      </footer>
    </div>
  );
}
