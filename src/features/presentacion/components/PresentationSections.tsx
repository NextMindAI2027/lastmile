import type { ComponentType } from 'react';

type PresentationStep = {
  number: number;
  title: string;
  description: string;
};

type PresentationFeature = {
  icon: string;
  tone: 'purple' | 'cyan' | 'pink' | 'green' | 'gold' | 'blue';
  title: string;
  description: string;
};

type ChainBlock = {
  icon: string;
  title: string;
  hash: string;
  status: string;
};

const STEPS: PresentationStep[] = [
  {
    number: 1,
    title: '📦 Crea tu solicitud',
    description: 'El remitente registra los datos del paquete y genera un código QR único.',
  },
  {
    number: 2,
    title: '💰 Transportistas pujan',
    description: 'Los transportistas ofrecen su mejor precio. Tú eliges la mejor opción.',
  },
  {
    number: 3,
    title: '🚚 Recogida con QR',
    description: 'El transportista escanea el QR para confirmar la recogida del paquete.',
  },
  {
    number: 4,
    title: '✅ Entrega confirmada',
    description: 'El receptor firma digitalmente la recepción. Transacción cerrada en blockchain.',
  },
];

const FEATURES: PresentationFeature[] = [
  {
    icon: '🔐',
    tone: 'purple',
    title: 'Seguridad Blockchain',
    description: 'Cada transacción queda registrada de forma inmutable y verificable en la red distribuida.',
  },
  {
    icon: '📱',
    tone: 'cyan',
    title: 'Códigos QR dinámicos',
    description: 'Sistema de validación mediante QR con tokens temporales y firma digital integrada.',
  },
  {
    icon: '💰',
    tone: 'pink',
    title: 'Sistema de pujas',
    description: 'Los transportistas compiten ofreciendo el mejor precio. Tú decides la mejor opción.',
  },
  {
    icon: '📍',
    tone: 'green',
    title: 'Seguimiento en vivo',
    description: 'Monitorea tu paquete en tiempo real con actualizaciones de ubicación y estado.',
  },
  {
    icon: '⭐',
    tone: 'gold',
    title: 'Reputación verificada',
    description: 'Sistema de calificaciones y reseñas para transportistas verificados en blockchain.',
  },
  {
    icon: '🔑',
    tone: 'blue',
    title: 'Wallet integrada',
    description: 'Firma transacciones con MetaMask, WalletConnect o Coinbase de forma segura.',
  },
];

const CHAIN_BLOCKS: ChainBlock[] = [
  {
    icon: '📝',
    title: 'Bloque #14587 — Solicitud creada',
    hash: 'Hash: 0x1a2b3c...4d5e6f',
    status: '✓ 24/24',
  },
  {
    icon: '💰',
    title: 'Bloque #14588 — Puja registrada',
    hash: 'Hash: 0x7g8h9i...0j1k2l',
    status: '✓ 24/24',
  },
  {
    icon: '🚚',
    title: 'Bloque #14589 — Entrega en tránsito',
    hash: 'Hash: 0x3m4n5o...6p7q8r',
    status: '✓ 12/24',
  },
];

function HeroSlide() {
  return (
    <>
      <div className="section-content">
        <div className="hero-badge">
          <span className="dot" />
          <span>Sistema de entrega descentralizado</span>
        </div>
        <h1 className="hero-title">
          Entregas seguras
          <br />
          con Blockchain
        </h1>
        <p className="hero-subtitle">
          Plataforma revolucionaria que conecta remitentes, transportistas y receptores mediante tecnología
          blockchain, códigos QR y contratos inteligentes.
        </p>
        <div className="hero-cta-group">
          <a href="#" className="btn btn-primary">
            <span>Comenzar ahora</span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </a>
          <a href="#" className="btn btn-ghost">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <polygon points="10 8 16 12 10 16 10 8" />
            </svg>
            <span>Ver demo</span>
          </a>
        </div>
      </div>
      <div className="scroll-hint" aria-hidden="true">
        <div className="mouse" />
        <span>Desliza</span>
      </div>
    </>
  );
}

function ProcessSlide() {
  return (
    <div className="section-content">
      <div className="section-tag">
        <span>⚡</span>
        <span>Cómo funciona</span>
      </div>
      <h2 className="section-heading">Proceso simple en 4 pasos</h2>
      <p className="section-desc">
        Desde la creación de la solicitud hasta la entrega final, cada paso queda registrado de forma inmutable en
        blockchain.
      </p>
      <div className="steps-grid">
        {STEPS.map(step => (
          <div className="step-card" key={step.number}>
            <div className="step-number">{step.number}</div>
            <div className="step-text">
              <h4>{step.title}</h4>
              <p>{step.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FeaturesSlide() {
  return (
    <div className="section-content">
      <div className="section-tag">
        <span>✨</span>
        <span>Características</span>
      </div>
      <h2 className="section-heading">Todo lo que necesitas</h2>
      <p className="section-desc">
        Herramientas avanzadas diseñadas para garantizar seguridad, transparencia y eficiencia en cada entrega.
      </p>
      <div className="features-grid">
        {FEATURES.map(feature => (
          <div className="feature-card" key={feature.title}>
            <div className={`feature-icon ${feature.tone}`}>{feature.icon}</div>
            <h4>{feature.title}</h4>
            <p>{feature.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function BlockchainSlide() {
  return (
    <div className="section-content">
      <div className="section-tag">
        <span>⛓️</span>
        <span>Tecnología</span>
      </div>
      <h2 className="section-heading">Powered by Blockchain</h2>
      <p className="section-desc">
        Cada paso del proceso queda registrado en bloques inmutables, garantizando transparencia total.
      </p>
      <div className="blockchain-visual">
        {CHAIN_BLOCKS.map(block => (
          <div className="chain-block" key={block.title}>
            <div className="chain-icon">{block.icon}</div>
            <div className="chain-info">
              <h5>{block.title}</h5>
              <p>{block.hash}</p>
            </div>
            <span className="chain-status">{block.status}</span>
          </div>
        ))}
      </div>
      <div className="security-stats">
        <div className="security-stat">
          <div className="security-stat-value">256</div>
          <div className="security-stat-label">Bits de encriptación</div>
        </div>
        <div className="security-stat">
          <div className="security-stat-value">3/3</div>
          <div className="security-stat-label">Nodos activos</div>
        </div>
        <div className="security-stat">
          <div className="security-stat-value">100%</div>
          <div className="security-stat-label">Inmutable</div>
        </div>
      </div>
    </div>
  );
}

function CtaSlide() {
  return (
    <div className="section-content">
      <div className="cta-card">
        <div className="cta-icon">🚀</div>
        <h2 className="cta-title">¿Listo para revolucionar tus entregas?</h2>
        <p className="cta-desc">
          Únete a la plataforma de entregas más segura y transparente del mercado. Regístrate gratis y comienza a
          enviar hoy mismo.
        </p>
        <div className="cta-buttons">
          <a href="#" className="btn btn-primary">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="8.5" cy="7" r="4" />
              <line x1="20" y1="8" x2="20" y2="14" />
              <line x1="23" y1="11" x2="17" y2="11" />
            </svg>
            <span>Crear cuenta gratis</span>
          </a>
          <a href="#" className="btn btn-ghost">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>Contactar ventas</span>
          </a>
        </div>
      </div>
    </div>
  );
}

export type PresentationSectionDefinition = {
  id: string;
  navLabel: string;
  tooltip: string;
  Content: ComponentType;
};

export const PRESENTATION_SECTIONS: PresentationSectionDefinition[] = [
  { id: 'inicio', navLabel: 'Inicio', tooltip: 'Inicio', Content: HeroSlide },
  { id: 'proceso', navLabel: 'Proceso', tooltip: 'Cómo funciona', Content: ProcessSlide },
  { id: 'caracteristicas', navLabel: 'Características', tooltip: 'Características', Content: FeaturesSlide },
  { id: 'blockchain', navLabel: 'Blockchain', tooltip: 'Blockchain', Content: BlockchainSlide },
  { id: 'comenzar', navLabel: 'Comenzar', tooltip: 'Comenzar', Content: CtaSlide },
];
