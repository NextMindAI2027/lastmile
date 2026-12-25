type Props = {
  open: boolean;
  title: string;
  subtitle: string;
  singleDescription: string;
  multipleDescription: string;
  showSingle: boolean;
  showMultiple: boolean;
  showCargo: boolean;
  showMultipleCargo: boolean;
  showPackagePickup: boolean;
  onClose: () => void;
  onSingle: () => void;
  onMultiple: () => void;
  onCargo: () => void;
  onMultipleCargo: () => void;
  onPackagePickup: () => void;
};

function CargoIcon({ multiple = false }: { multiple?: boolean }) {
  const truck = (key: string) => (
    <svg key={key} viewBox="0 0 32 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="4" width="15" height="8" rx="1" />
      <path d="M17 6h5l5 4v2H17z" />
      <circle cx="7" cy="13" r="1.9" />
      <circle cx="23.5" cy="13" r="1.9" />
    </svg>
  );
  return (
    <div className={`sheet-option-icon cargo${multiple ? ' cargo-multiple' : ''}`} aria-hidden="true">
      {multiple ? [truck('a'), truck('b')] : truck('only')}
    </div>
  );
}

export default function ShellCreationSheet({
  open,
  title,
  subtitle,
  singleDescription,
  multipleDescription,
  showSingle,
  showMultiple,
  showCargo,
  showMultipleCargo,
  showPackagePickup,
  onClose,
  onSingle,
  onMultiple,
  onCargo,
  onMultipleCargo,
  onPackagePickup,
}: Props) {
  const visibleOptions = Number(showSingle) + Number(showMultiple) + Number(showCargo) + Number(showMultipleCargo) + Number(showPackagePickup);

  return (
    <>
      <div className={`bottom-sheet-overlay${open ? ' active' : ''}`} id="sheetOverlay" onClick={onClose} />
      <div className={`bottom-sheet${open ? ' active' : ''}`} id="bottomSheet" aria-hidden={!open}>
        <button className="sheet-close" id="sheetClose" type="button" onClick={onClose} aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <div className="bottom-sheet-handle" />
        <div className="bottom-sheet-title" id="bottomSheetTitle">{title}</div>
        <div className="bottom-sheet-subtitle" id="bottomSheetSubtitle">{subtitle}</div>
        {visibleOptions === 0 ? (
          <p className="sheet-empty" role="status">
            No hay opciones disponibles para tu perfil.
          </p>
        ) : (
          <div className={`sheet-options${visibleOptions === 1 ? ' sheet-options--single' : ''}`}>
            {showPackagePickup && (
              <button className="sheet-option" id="optPackagePickup" type="button" onClick={onPackagePickup}>
                <div className="sheet-option-icon single">📥</div>
                <div className="sheet-option-title">Recogida de paquete</div>
                <div className="sheet-option-desc">Solicita recoger un paquete en un lugar específico y entregarlo.</div>
              </button>
            )}
            {showSingle && (
              <button className="sheet-option" id="optSingle" type="button" onClick={onSingle}>
                <div className="sheet-option-icon single">📦</div>
                <div className="sheet-option-title" id="onePackage">Un solo destinatario</div>
                <div className="sheet-option-desc" id="onePackageDescription">{singleDescription}</div>
              </button>
            )}
            {showMultiple && (
              <button className="sheet-option" id="optMultiple" type="button" onClick={onMultiple}>
                <div className="sheet-option-icon multiple">📦📦</div>
                <div className="sheet-option-title">Varios destinatarios</div>
                <div className="sheet-option-desc" id="multiplePackageDescription">{multipleDescription}</div>
              </button>
            )}
            {showCargo && (
              <button className="sheet-option" id="oneGargo" type="button" onClick={onCargo}>
                <CargoIcon />
                <div className="sheet-option-title">Carga para un viaje</div>
                <div className="sheet-option-desc" id="oneGargoDescription">Envia carga para un solo viaje.</div>
              </button>
            )}
            {showMultipleCargo && (
              <button className="sheet-option" id="multipleCargo" type="button" onClick={onMultipleCargo}>
                <CargoIcon multiple />
                <div className="sheet-option-title">Carga para varios viajes</div>
                <div className="sheet-option-desc" id="multipleCargoDescription">Envia varios viajes de carga</div>
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
