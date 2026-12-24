import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getSession } from '../../../services/auth';
import { APP_VERSION } from '../../../utils/version';
import '../guestregistration.css';
import '../guestregistration-host.css';

const DEFAULT_INVITER = 'Alguien que te conoce';

function NextMindLogo({ className = 'nextmind-logo' }: { className?: string }) {
  return (
    <span className={className} role="img" aria-label="NextMind">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 599 152" height="32">
        <g>
          <g style={{ fill: 'currentColor' }}>
            <path d="M96 24.124 57 1.608a12 12 0 0 0-12 0L6 24.124a12.034 12.034 0 0 0-6 10.393V79.55a12.033 12.033 0 0 0 6 10.392l39 22.517a12 12 0 0 0 12 0l39-22.517a12.033 12.033 0 0 0 6-10.392V34.517a12.034 12.034 0 0 0-6-10.393ZM94 79.55a4 4 0 0 1-2 3.464l-39 22.517a4 4 0 0 1-4 0L10 83.014a4 4 0 0 1-2-3.464V34.517a4 4 0 0 1 2-3.464L49 8.536a4 4 0 0 1 4 0l39 22.517a4 4 0 0 1 2 3.464V79.55Z" />
            <text x="22" y="75" fill="currentColor" fontFamily="Arial, sans-serif" fontSize="64" fontWeight="700" letterSpacing="1">AI</text>
          </g>
          <text x="122" y="59" fill="#80d0ff" fontFamily="Arial, sans-serif" fontSize="50" fontWeight="300" letterSpacing="1">NextMind</text>
          <text x="122" y="117" fill="currentColor" fontFamily="Arial, sans-serif" fontSize="62" fontWeight="700" letterSpacing="2" textLength="221" lengthAdjust="spacingAndGlyphs">NM</text>
        </g>
      </svg>
    </span>
  );
}

function BrandMark({ style }: { style?: { width: number; height: number } }) {
  return (
    <span className="logo-mark" style={style}>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
        <g transform="translate(100, 100)">
          <ellipse cx="0" cy="52" rx="18" ry="4" fill="rgba(0,0,0,0.15)" />
          <path d="M 0 -55 C -28 -55 -45 -38 -45 -12 C -45 18 0 55 0 55 C 0 55 45 18 45 -12 C 45 -38 28 -55 0 -55 Z" fill="#0B3D91" />
          <path d="M -18 -40 C -28 -32 -32 -20 -32 -8" stroke="rgba(255,255,255,0.15)" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="0" cy="-10" r="22" fill="#ef4444" />
          <circle cx="-6" cy="-16" r="6" fill="rgba(255,255,255,0.25)" />
          <circle cx="0" cy="-10" r="8" fill="white" />
        </g>
      </svg>
    </span>
  );
}

function BrandName({ footer = false }: { footer?: boolean }) {
  return (
    <span className="logo-text">
      <span className="envio" style={footer ? { color: '#60a5fa' } : undefined}>Envío</span>{' '}
      <span className="facil" style={footer ? { color: '#f87171' } : undefined}>Fácil</span>
    </span>
  );
}

function ArrowRightIcon({ size = 18, strokeWidth = 2.5 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function CheckIcon({ size = 16, strokeWidth = 3 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

type IntroStage = 'name' | 'video' | 'page';

function normalizeGuestName(value: string | null): string {
  return (value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleUpperCase('es-CO');
}

export default function GuestRegistrationPage() {
  const navigate = useNavigate();
  const { search } = useLocation();
  const pageRef = useRef<HTMLDivElement>(null);
  const introVideoRef = useRef<HTMLVideoElement>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  );
  const [showBackToTop, setShowBackToTop] = useState(() => window.scrollY > 320);
  const guestName = useMemo(
    () => normalizeGuestName(new URLSearchParams(search).get('guest_name')),
    [search],
  );
  const [stage, setStage] = useState<IntroStage>(() => (guestName ? 'name' : 'video'));
  const [introMuted, setIntroMuted] = useState(false);
  const [introProgress, setIntroProgress] = useState(0);

  const inviterName = useMemo(() => {
    const invitedBy = new URLSearchParams(search).get('invite_name')?.trim();
    return invitedBy || getSession()?.user?.name?.trim() || DEFAULT_INVITER;
  }, [search]);

  useEffect(() => {
    document.body.classList.add('guest-registration-page-body');
    document.documentElement.classList.add('guest-registration-html');
    return () => {
      document.body.classList.remove('guest-registration-page-body');
      document.documentElement.classList.remove('guest-registration-html');
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.body.classList.toggle('guest-intro-active', stage !== 'page');
    return () => document.body.classList.remove('guest-intro-active');
  }, [stage]);

  useEffect(() => {
    if (stage !== 'name') return undefined;
    const timer = window.setTimeout(() => setStage('video'), 3000);
    return () => window.clearTimeout(timer);
  }, [stage]);

  useEffect(() => {
    if (stage !== 'video') return undefined;
    const video = introVideoRef.current;
    if (!video) return undefined;
    let cancelled = false;
    video.muted = introMuted;
    void video.play().catch(error => {
      if (cancelled || introMuted) return;
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        video.muted = true;
        setIntroMuted(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [stage, introMuted]);

  useEffect(() => {
    const updateBackToTop = () => setShowBackToTop(window.scrollY > 320);
    updateBackToTop();
    window.addEventListener('scroll', updateBackToTop, { passive: true });
    return () => window.removeEventListener('scroll', updateBackToTop);
  }, []);

  useEffect(() => {
    if (stage !== 'page') return;
    const root = pageRef.current;
    if (!root) return;
    const revealElements = Array.from(root.querySelectorAll<HTMLElement>('.reveal'));

    if (typeof IntersectionObserver === 'undefined') {
      revealElements.forEach(element => element.classList.add('visible'));
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -50px 0px' },
    );

    revealElements.forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [stage]);

  const toggleTheme = () => {
    setTheme(current => {
      const next = current === 'dark' ? 'light' : 'dark';
      window.localStorage.setItem('app-theme', next);
      return next;
    });
  };

  const handleRegister = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    navigate(`/registro${search}`);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const finishIntro = () => {
    const video = introVideoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    setStage('page');
    setShowBackToTop(false);
    window.scrollTo({ top: 0 });
  };

  if (stage === 'name') {
    return (
      <div className="guest-registration-host guest-intro-host">
        <div
          className="guest-name-intro"
          role="dialog"
          aria-modal="true"
          aria-label={`Una invitación de: ${guestName}`}
        >
          <div className="guest-name-intro-glow" aria-hidden="true" />
          <div className="guest-name-intro-content">
            <p className="guest-name-intro-kicker">Una invitación de:</p>
            <h1 className="guest-name-intro-name">{guestName}</h1>
            <span className="guest-name-intro-line" aria-hidden="true" />
            <p className="guest-name-intro-sub">Bienvenido a tu Círculo de Confianza</p>
          </div>
          <div className="guest-intro-controls">
            <span className="guest-name-intro-brand">Envío Fácil</span>
            <button
              type="button"
              className="guest-intro-control guest-name-intro-continue"
              onClick={() => setStage('video')}
            >
              Continuar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'video') {
    return (
      <div className="guest-registration-host guest-intro-host">
        <div className="guest-intro" role="dialog" aria-modal="true" aria-label="Video de bienvenida">
          <video
            ref={introVideoRef}
            className="guest-intro-video"
            src="/introEnvioFacil.mp4"
            autoPlay
            muted={introMuted}
            playsInline
            preload="auto"
            disablePictureInPicture
            onTimeUpdate={event => {
              const video = event.currentTarget;
              if (video.duration > 0) {
                setIntroProgress(Math.min(100, (video.currentTime / video.duration) * 100));
              }
            }}
            onEnded={finishIntro}
            onError={finishIntro}
          />
          <div className="guest-intro-progress" aria-hidden="true">
            <span style={{ width: `${introProgress}%` }} />
          </div>
          <div className="guest-intro-controls">
            <button
              type="button"
              className="guest-intro-control"
              aria-pressed={!introMuted}
              aria-label={introMuted ? 'Activar sonido' : 'Silenciar'}
              onClick={() => setIntroMuted(current => !current)}
            >
              {introMuted ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              )}
              <span>{introMuted ? 'Activar sonido' : 'Silenciar'}</span>
            </button>
            <button type="button" className="guest-intro-control guest-intro-skip" onClick={finishIntro}>
              Saltar intro
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="guest-registration-host">
      <div className="guest-registration-page" data-theme={theme} ref={pageRef}>
        <header className="header">
          <div className="header-inner">
            <a href="#" className="logo">
              <NextMindLogo />
              <span className="logo-divider" aria-hidden="true" />
              <BrandMark />
              <BrandName />
            </a>
            <div className="header-actions">
              <button type="button" className="theme-toggle" id="themeToggle" aria-label="Cambiar tema" onClick={toggleTheme}>
                <svg className="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
                <svg className="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                </svg>
              </button>
              <a href="#registro" className="header-cta">Registrarme →</a>
            </div>
          </div>
        </header>

        <section className="hero">
          <div className="container">
            <div className="hero-grid">
              <div className="hero-text reveal">
                <span className="hero-badge">
                  <span className="dot" /> <span data-inviter-name>{inviterName}</span> te ha referido, para nuestro círculo de confianza
                </span>
                <h1>Conecta con tu comunidad para <span className="accent">enviar, transportar y recibir</span> con total confianza</h1>
                <p className="hero-sub">Trazabilidad, entrega oportuna y actores conocidos en tu red local. Tu paquete no necesita pasar por centros de distribución para llegar cerca.</p>
                <div className="hero-ctas">
                  <a href="#registro" className="btn btn-primary" data-guest-register onClick={handleRegister}>
                    ¡Regístrate y haz parte del Círculo de Confianza!
                    <ArrowRightIcon />
                  </a>
                  <a href="#como" className="btn btn-ghost">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <polygon points="10 8 16 12 10 16 10 8" fill="currentColor" />
                    </svg>
                    Cómo funciona
                  </a>
                </div>
                <div className="hero-stats">
                  <div>
                    <div className="stat-num">100%</div>
                    <div className="stat-label">Entregas validadas con QR</div>
                  </div>
                  <div>
                    <div className="stat-num">3</div>
                    <div className="stat-label">Actores en la red local</div>
                  </div>
                  <div>
                    <div className="stat-num">24/7</div>
                    <div className="stat-label">Trazabilidad activa</div>
                  </div>
                </div>
              </div>

              <div className="hero-visual reveal">
                <svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
                  <defs>
                    <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#0B3D91" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                    <linearGradient id="g2" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#f97316" />
                      <stop offset="100%" stopColor="#ea580c" />
                    </linearGradient>
                    <radialGradient id="bg" cx="50%" cy="50%">
                      <stop offset="0%" stopColor="#eff6ff" />
                      <stop offset="100%" stopColor="#f8fafc" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <circle cx="200" cy="200" r="180" fill="url(#bg)" />
                  <circle cx="200" cy="200" r="130" fill="none" stroke="url(#g1)" strokeWidth="2" strokeDasharray="4 6" opacity=".5" />
                  <circle cx="200" cy="200" r="90" fill="none" stroke="url(#g1)" strokeWidth="1.5" strokeDasharray="2 4" opacity=".4" />
                  <line x1="200" y1="70" x2="310" y2="260" stroke="url(#g1)" strokeWidth="2" opacity=".3" />
                  <line x1="310" y1="260" x2="90" y2="260" stroke="url(#g1)" strokeWidth="2" opacity=".3" />
                  <line x1="90" y1="260" x2="200" y2="70" stroke="url(#g1)" strokeWidth="2" opacity=".3" />
                  <g transform="translate(200,70)">
                    <circle r="38" fill="white" stroke="#0B3D91" strokeWidth="3" />
                    <circle r="12" fill="#0B3D91" />
                    <path d="M -16 20 Q 0 8 16 20" stroke="#0B3D91" strokeWidth="3" fill="none" strokeLinecap="round" />
                    <rect x="-10" y="-4" width="20" height="14" rx="2" fill="#0B3D91" />
                  </g>
                  <g transform="translate(310,260)">
                    <circle r="42" fill="white" stroke="#10b981" strokeWidth="3" />
                    <rect x="-18" y="-12" width="36" height="24" rx="3" fill="#10b981" />
                    <circle cx="-10" cy="14" r="4" fill="#0f172a" />
                    <circle cx="10" cy="14" r="4" fill="#0f172a" />
                    <rect x="-14" y="-8" width="12" height="8" rx="1" fill="white" opacity=".8" />
                  </g>
                  <g transform="translate(90,260)">
                    <circle r="38" fill="white" stroke="#f97316" strokeWidth="3" />
                    <circle r="10" fill="#f97316" cy="-4" />
                    <path d="M -14 16 Q 0 4 14 16" stroke="#f97316" strokeWidth="3" fill="none" strokeLinecap="round" />
                    <rect x="-8" y="-8" width="16" height="12" rx="1" fill="#f97316" opacity=".3" />
                  </g>
                  <g transform="translate(200,200)">
                    <circle r="34" fill="url(#g2)" />
                    <rect x="-14" y="-12" width="28" height="24" rx="2" fill="white" />
                    <line x1="-14" y1="-4" x2="14" y2="-4" stroke="#f97316" strokeWidth="2" />
                    <line x1="0" y1="-12" x2="0" y2="12" stroke="#f97316" strokeWidth="2" />
                  </g>
                  <circle cx="140" cy="140" r="4" fill="#0B3D91" opacity=".4" />
                  <circle cx="260" cy="140" r="4" fill="#10b981" opacity=".4" />
                  <circle cx="200" cy="330" r="4" fill="#f97316" opacity=".4" />
                </svg>
                <div className="float-card top">
                  <div className="icon">
                    <CheckIcon size={18} strokeWidth={2.5} />
                  </div>
                  <div>
                    <div style={{ fontSize: '.78rem', color: 'var(--text-light)' }}>Entrega</div>
                    <div>Validada ✓</div>
                  </div>
                </div>
                <div className="float-card mid">
                  <div className="icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="7" height="7" />
                      <rect x="14" y="3" width="7" height="7" />
                      <rect x="3" y="14" width="7" height="7" />
                      <rect x="14" y="14" width="7" height="7" />
                    </svg>
                  </div>
                  <div>
                    <div style={{ fontSize: '.78rem', color: 'var(--text-light)' }}>QR único</div>
                    <div>Verificado</div>
                  </div>
                </div>
                <div className="float-card bot">
                  <div className="icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  </div>
                  <div>
                    <div style={{ fontSize: '.78rem', color: 'var(--text-light)' }}>Reputación</div>
                    <div>4.9 ★</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="problem">
          <div className="container">
            <div className="reveal">
              <span className="section-tag">El problema</span>
              <h2 className="section-title">¿Le confiarías tu paquete a un desconocido?</h2>
              <p className="section-sub">Enviar un paquete localmente suele implicar desconfianza, falta de visibilidad, demoras y riesgo de extravío. Sabemos lo que se siente.</p>
            </div>
            <div className="problem-grid">
              <div className="problem-card reveal">
                <div className="problem-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 9v4" />
                    <path d="M12 17h.01" />
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  </svg>
                </div>
                <div>
                  <h4>Desconfianza</h4>
                  <p>No sabes a quién entregarle algo importante.</p>
                </div>
              </div>
              <div className="problem-card reveal">
                <div className="problem-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
                <div>
                  <h4>Demoras</h4>
                  <p>Los tiempos de entrega son inciertos y poco claros.</p>
                </div>
              </div>
              <div className="problem-card reveal">
                <div className="problem-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                </div>
                <div>
                  <h4>Sin visibilidad</h4>
                  <p>No sabes en qué punto del camino está tu paquete.</p>
                </div>
              </div>
              <div className="problem-card reveal">
                <div className="problem-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                  </svg>
                </div>
                <div>
                  <h4>Riesgo de extravío</h4>
                  <p>Un paquete perdido puede significar mucho más que un objeto.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="solution">
          <div className="container">
            <div className="reveal">
              <span className="section-tag">La solución</span>
              <h2 className="section-title">Envío Fácil resuelve tus dudas</h2>
              <p className="section-sub">Actores conocidos, reputación verificable y validación mediante códigos QR de un solo uso.</p>
            </div>
            <div className="qa-list">
              <div className="qa-item reveal">
                <div className="qa-q"><span className="num">1</span>¿A quién le confío este paquete?</div>
                <p className="qa-a">Red local de remitentes, transportadores y destinatarios. Envía con personas de confianza.</p>
                <span className="qa-highlight">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  Comunidad verificada
                </span>
              </div>
              <div className="qa-item reveal">
                <div className="qa-q"><span className="num">2</span>¿Cómo sé que llegará bien y a tiempo?</div>
                <p className="qa-a">Reputación de transportadores, remitentes y destinatarios. Cumplimiento y validación de cada transacción.</p>
                <span className="qa-highlight">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                  </svg>
                  Cada entrega deja evidencia
                </span>
              </div>
              <div className="qa-item reveal">
                <div className="qa-q"><span className="num">3</span>¿Cómo empiezo?</div>
                <p className="qa-a">Regístrate con un QR de invitación. Crea tu primer envío verificado, ten el paquete listo, toma una fotografía y entrégalo al transportador.</p>
                <span className="qa-highlight">
                  <CheckIcon strokeWidth={2.5} />
                  Recogida y entrega confirmadas
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="circle-section">
          <div className="container">
            <div className="reveal" style={{ textAlign: 'center', marginBottom: 40 }}>
              <span className="section-tag">Nuestro ecosistema</span>
              <h2 className="section-title">El Círculo de Confianza</h2>
              <p className="section-sub" style={{ marginLeft: 'auto', marginRight: 'auto' }}>Tres pilares que hacen posible una red de envíos local, segura y transparente.</p>
            </div>
            <div className="pillars">
              <div className="pillar reveal">
                <div className="pillar-icon">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="2" y1="12" x2="22" y2="12" />
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                  </svg>
                </div>
                <h3>Conocimiento del ecosistema</h3>
                <p>Remitentes, transportadores y destinatarios forman parte de una red local identificable.</p>
              </div>
              <div className="pillar reveal">
                <div className="pillar-icon">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                  </svg>
                </div>
                <h3>Reputación acumulada</h3>
                <p>El cumplimiento regular y las entregas oportunas construyen una historia verificable de cada actor.</p>
              </div>
              <div className="pillar reveal">
                <div className="pillar-icon">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 12l2 2 4-4" />
                    <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
                    <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
                    <path d="M3 5c0 1.66 4 3 9 3s9-1.34 9-3c0-1.66-4-3-9-3s-9 1.34-9 3z" />
                  </svg>
                </div>
                <h3>Validación de transacciones</h3>
                <p>Cada paso relevante queda registrado, reduciendo disputas y malentendidos.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="how" id="como">
          <div className="container">
            <div className="reveal">
              <span className="section-tag">Paso a paso</span>
              <h2 className="section-title">¿Cómo funciona?</h2>
              <p className="section-sub">En 4 pasos simples envías tu paquete con total tranquilidad.</p>
            </div>
            <div className="steps">
              <div className="step reveal">
                <div className="step-num">1</div>
                <div className="step-content">
                  <h4>Regístrate</h4>
                  <p>Entra al Círculo de Confianza con un QR de invitación.</p>
                </div>
              </div>
              <div className="step reveal">
                <div className="step-num">2</div>
                <div className="step-content">
                  <h4>Crea tu envío</h4>
                  <p>Genera tu primer envío verificado en la plataforma.</p>
                </div>
              </div>
              <div className="step reveal">
                <div className="step-num">3</div>
                <div className="step-content">
                  <h4>Prepara el paquete</h4>
                  <p>Ten el paquete listo y toma una fotografía de evidencia.</p>
                </div>
              </div>
              <div className="step reveal">
                <div className="step-num">4</div>
                <div className="step-content">
                  <h4>Entrega al transportador</h4>
                  <p>Valida con un QR único la recogida y la entrega final.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="benefits">
          <div className="container">
            <div className="reveal">
              <span className="section-tag">Beneficios</span>
              <h2 className="section-title">Envía sin preocuparte</h2>
              <p className="section-sub">Trazabilidad y tranquilidad para ti y el destinatario.</p>
            </div>
            <div className="benefits-grid">
              <div className="benefit reveal">
                <div className="benefit-check"><CheckIcon /></div>
                <div>
                  <h4>Envíos locales</h4>
                  <p>Transportadores de tu misma comunidad.</p>
                </div>
              </div>
              <div className="benefit reveal">
                <div className="benefit-check"><CheckIcon /></div>
                <div>
                  <h4>Validación QR</h4>
                  <p>Cada recogida y entrega queda validada con un código QR.</p>
                </div>
              </div>
              <div className="benefit reveal">
                <div className="benefit-check"><CheckIcon /></div>
                <div>
                  <h4>Sin centros de distribución</h4>
                  <p>Tu paquete llega cerca sin pasar por grandes hubs.</p>
                </div>
              </div>
              <div className="benefit reveal">
                <div className="benefit-check"><CheckIcon /></div>
                <div>
                  <h4>Trazabilidad completa</h4>
                  <p>Sigue tu paquete en cada etapa del camino.</p>
                </div>
              </div>
              <div className="benefit reveal">
                <div className="benefit-check"><CheckIcon /></div>
                <div>
                  <h4>Reputación visible</h4>
                  <p>Conoce la historia de quienes mueven tu paquete.</p>
                </div>
              </div>
              <div className="benefit reveal">
                <div className="benefit-check"><CheckIcon /></div>
                <div>
                  <h4>Menos disputas</h4>
                  <p>Todo queda registrado para evitar malentendidos.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="cta-final" id="registro">
          <div className="container cta-final-inner">
            <div className="reveal">
              <h2>¿Necesitas enviar algo pronto?</h2>
              <p>Envío Fácil lo entiende y te brinda una plataforma para crear tu propio Círculo de Confianza. Únete hoy y empieza a enviar con tranquilidad.</p>
              <a href="#" className="btn btn-primary" data-guest-register onClick={handleRegister}>
                ¡Regístrate y haz parte del Círculo de Confianza!
                <ArrowRightIcon />
              </a>
            </div>
          </div>
        </section>

        <footer>
          <div className="container">
            <div className="footer-grid">
              <div className="footer-col">
                <div className="footer-logo">
                  <NextMindLogo className="nextmind-logo nextmind-logo--footer" />
                  <span className="logo-divider" aria-hidden="true" />
                  <BrandMark style={{ width: 34, height: 34 }} />
                  <BrandName footer />
                </div>
                <p>Conecta a tu comunidad para enviar, transportar y recibir paquetes con confianza, trazabilidad y entrega oportuna.</p>
              </div>
              <div className="footer-col">
                <h5>Plataforma</h5>
                <a href="#como">Cómo funciona</a>
                <a href="#">Círculo de Confianza</a>
                <a href="#">Reputación</a>
              </div>
              <div className="footer-col">
                <h5>Soporte</h5>
                <a href="#">Centro de ayuda</a>
                <a href="#">Contacto</a>
                <a href="#">Términos</a>
              </div>
              <div className="footer-col">
                <h5>Síguenos</h5>
                <a href="#">Instagram</a>
                <a href="#">Facebook</a>
                <a href="#">WhatsApp</a>
              </div>
            </div>
            <div className="footer-bottom">
              © 2026 <NextMindLogo className="nextmind-logo nextmind-logo--copyright" /> Envío Fácil. Todos los derechos reservados. Hecho con confianza para tu comunidad.
            </div>
            <div className="guest-version" id="guestVersion">Versión {APP_VERSION}</div>
          </div>
        </footer>

        <div className="sticky-cta">
          <a href="#registro" className="btn" data-guest-register onClick={handleRegister}>
            ¡Regístrate al Círculo de Confianza!
            <span className="arrow">
              <ArrowRightIcon />
            </span>
          </a>
        </div>

        <button
          type="button"
          className={`back-to-top${showBackToTop ? ' is-visible' : ''}`}
          id="backToTop"
          aria-label="Volver al inicio"
          title="Volver al inicio"
          onClick={scrollToTop}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="12" y1="19" x2="12" y2="5" />
            <polyline points="5 12 12 5 19 12" />
          </svg>
        </button>
      </div>
    </div>
  );
}
