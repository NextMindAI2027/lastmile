import { useEffect, useState } from 'react';
import './registro-theme-toggle.css';

type Theme = 'dark' | 'light';

type RegistroThemeToggleProps = {
  onExit?: () => void;
};

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export default function RegistroThemeToggle({ onExit }: RegistroThemeToggleProps) {
  const [theme, setTheme] = useState<Theme>(currentTheme);

  useEffect(() => {
    setTheme(currentTheme());
  }, []);

  const toggle = () => {
    const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem('app-theme', next);
    setTheme(next);
  };

  const goingTo: Theme = theme === 'dark' ? 'light' : 'dark';
  const label = `Cambiar a modo ${goingTo === 'light' ? 'claro' : 'oscuro'}`;

  return (
    <div className="registro-top-actions">
      <button
        type="button"
        className="registro-theme-toggle"
        onClick={toggle}
        aria-label={label}
        title={label}
      >
        {theme === 'dark' ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        )}
      </button>
      {onExit && (
        <button
          type="button"
          className="registro-exit-button"
          onClick={onExit}
          aria-label="Salir al inicio de sesión"
          title="Salir"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
      )}
    </div>
  );
}
