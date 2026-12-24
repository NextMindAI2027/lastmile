import { useCallback, useEffect, useRef, useState } from 'react';
import { PRESENTATION_SECTIONS } from '../components/PresentationSections';
import BrandLogoWithVersion from '../../../shared/brand/BrandLogoWithVersion';
import BrandNameWithTooltip from '../../../shared/brand/BrandNameWithTooltip';
import './presentacion.css';

const TOTAL_SECTIONS = PRESENTATION_SECTIONS.length;
const SECTION_TRANSITION_MS = 900;

function sectionState(index: number, current: number): string {
  if (index === current) return 'active';
  if (index < current) return index === current - 1 ? 'above' : 'far-above';
  return index === current + 1 ? 'below' : 'far-below';
}

function sectionNumber(value: number): string {
  return String(value + 1).padStart(2, '0');
}

export default function PresentacionPage() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const currentIndexRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const touchStartYRef = useRef(0);
  const wheelTimerRef = useRef<number | undefined>(undefined);
  const animationTimerRef = useRef<number | undefined>(undefined);

  const goTo = useCallback((nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= TOTAL_SECTIONS) return;
    if (nextIndex === currentIndexRef.current || isAnimatingRef.current) return;

    isAnimatingRef.current = true;
    currentIndexRef.current = nextIndex;
    setCurrentIndex(nextIndex);

    if (animationTimerRef.current !== undefined) window.clearTimeout(animationTimerRef.current);
    animationTimerRef.current = window.setTimeout(() => {
      isAnimatingRef.current = false;
    }, SECTION_TRANSITION_MS);
  }, []);

  useEffect(() => {
    document.documentElement.classList.add('presentacion-page');
    document.body.classList.add('presentacion-page');

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (isAnimatingRef.current) return;

      if (wheelTimerRef.current !== undefined) window.clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = window.setTimeout(() => {
        if (event.deltaY > 30) {
          goTo(currentIndexRef.current + 1);
        } else if (event.deltaY < -30) {
          goTo(currentIndexRef.current - 1);
        }
      }, 50);
    };

    const handleTouchStart = (event: TouchEvent) => {
      touchStartYRef.current = event.touches[0]?.clientY ?? 0;
    };

    const handleTouchEnd = (event: TouchEvent) => {
      const touchEndY = event.changedTouches[0]?.clientY ?? 0;
      const diff = touchStartYRef.current - touchEndY;
      if (Math.abs(diff) > 50) {
        goTo(currentIndexRef.current + (diff > 0 ? 1 : -1));
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('button, a, input, textarea, select')) return;
      if (isAnimatingRef.current) return;

      if (event.key === 'ArrowDown' || event.key === 'PageDown' || event.key === ' ') {
        event.preventDefault();
        goTo(currentIndexRef.current + 1);
      } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault();
        goTo(currentIndexRef.current - 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        goTo(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        goTo(TOTAL_SECTIONS - 1);
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('keydown', handleKeyDown);
      if (wheelTimerRef.current !== undefined) window.clearTimeout(wheelTimerRef.current);
      if (animationTimerRef.current !== undefined) window.clearTimeout(animationTimerRef.current);
      document.documentElement.classList.remove('presentacion-page');
      document.body.classList.remove('presentacion-page');
    };
  }, [goTo]);

  return (
    <div className="presentacion-screen">
      <div className="bg-fixed" aria-hidden="true">
        <div className="bg-blob blob-1" />
        <div className="bg-blob blob-2" />
        <div className="bg-blob blob-3" />
        <div className="bg-grid" />
      </div>

      <div className="progress-line" style={{ width: `${((currentIndex + 1) / TOTAL_SECTIONS) * 100}%` }} />

      <header className="top-bar">
        <div className="top-brand">
          <BrandLogoWithVersion wrapperClassName="top-brand-logo corporate-brand" width={32} height={32} />
          <BrandNameWithTooltip className="top-brand-name">
            <span className="brand-word-envio">Envío</span> <span className="brand-word-facil">Fácil</span>
          </BrandNameWithTooltip>
        </div>
        <nav className="top-nav" aria-label="Secciones de la presentación">
          {PRESENTATION_SECTIONS.map((section, index) => (
            <button
              key={section.id}
              type="button"
              className={`top-nav-btn${index === currentIndex ? ' active' : ''}`}
              aria-current={index === currentIndex ? 'true' : undefined}
              onClick={() => goTo(index)}
            >
              {section.navLabel}
            </button>
          ))}
        </nav>
      </header>

      <nav className="side-nav" aria-label="Navegación lateral de la presentación">
        {PRESENTATION_SECTIONS.map((section, index) => (
          <button
            key={section.id}
            type="button"
            className={`side-nav-dot${index === currentIndex ? ' active' : ''}`}
            aria-label={`Ir a ${section.navLabel}`}
            aria-current={index === currentIndex ? 'true' : undefined}
            onClick={() => goTo(index)}
          >
            <span className="tooltip">{section.tooltip}</span>
          </button>
        ))}
      </nav>

      <div className="section-counter" aria-live="polite">
        <span className="current">{sectionNumber(currentIndex)}</span>
        <span className="divider" />
        <span>{String(TOTAL_SECTIONS).padStart(2, '0')}</span>
      </div>

      <div className="curtain-wrapper">
        {PRESENTATION_SECTIONS.map((section, index) => {
          const SectionContent = section.Content;
          return (
            <section
              key={section.id}
              className={`curtain-section ${sectionState(index, currentIndex)}`}
              data-index={index}
              aria-hidden={index !== currentIndex}
            >
              <SectionContent />
            </section>
          );
        })}
      </div>
    </div>
  );
}
