export function ModalBrandLogo({ className = 'rm-modal-logo' }: { className?: string }) {
  return (
    <img
      src="/logo-logistica-pin-rojo.svg"
      alt="Logística Última Milla"
      className={className}
    />
  );
}

export function ModalBrandFooter({ className = '' }: { className?: string } = {}) {
  const year = new Date().getFullYear();
  return (
    <footer className={`rm-brand-footer${className ? ` ${className}` : ''}`}>
      <div className="rm-brand-footer-copy">
        <span className="rm-brand-company">© {year} NextMindAI S.A.S.</span>
        <img
          src="/NextMindLogo_SVG.svg"
          alt="NextMindAI S.A.S."
          className="rm-nextmind-logo"
        />
      </div>
      <span className="rm-brand-rights">Todos los derechos reservados</span>
    </footer>
  );
}
