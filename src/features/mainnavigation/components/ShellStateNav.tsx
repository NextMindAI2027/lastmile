import { useEffect, useRef, useState } from 'react';
import type { ShellNavMode, ShellNavPill } from '../models/mainnavigation.model';

type Props = {
  visible: boolean;
  mode: ShellNavMode;
  pills: ShellNavPill[];
  counts: Record<string, number>;
  activeFilter: string;
  onFilter: (filter: string) => void;
  onInvite: () => void;
  onDropdownOpen?: () => void;
};

function InviteIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="item-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function ShellStateNav({
  visible,
  mode,
  pills,
  counts,
  activeFilter,
  onFilter,
  onInvite,
  onDropdownOpen,
}: Props) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onDocumentClick = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [dropdownOpen]);

  const activePill = pills.find(pill => pill.key === activeFilter) ?? pills[0];

  const selectFilter = (filter: string) => {
    onFilter(filter);
    setDropdownOpen(false);
  };

  const toggleDropdown = () => {
    const next = !dropdownOpen;
    setDropdownOpen(next);
    if (next) onDropdownOpen?.();
  };

  return (
    <>
      <nav id="stateFilterDesktop" className={`nav-bar${visible ? '' : ' hidden'}`}>
        <div className="nav-bar-row">
          <button
            type="button"
            className="invite-qr-button"
            data-invite-qr
            aria-label="Generar código de invitación"
            title="Compartir invitación"
            onClick={onInvite}
          >
            <InviteIcon />
          </button>
          <span className="invite-qr-divider" aria-hidden="true" />
          <div className="nav-bar-inner" data-mode={mode === 'generic' ? undefined : mode}>
            {pills.map(pill => (
              <button
                key={pill.key}
                className={`nav-pill${pill.key === activeFilter ? ' active' : ''}`}
                data-filter={pill.key}
                type="button"
                onClick={() => selectFilter(pill.key)}
              >
                <span className="nav-emoji">{pill.emoji}</span>
                <span>{pill.label}</span>
                <span className="nav-count" data-count={pill.key}>{counts[pill.key] ?? 0}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>

      <div id="stateFilterMobile" className={`nav-dropdown${visible ? '' : ' hidden'}`}>
        <button
          type="button"
          className="invite-qr-button invite-qr-button--mobile"
          data-invite-qr
          aria-label="Generar código de invitación"
          title="Compartir invitación"
          onClick={onInvite}
        >
          <InviteIcon />
        </button>
        <div className={`nav-dropdown-wrapper${dropdownOpen ? ' open' : ''}`} id="navDropdownWrapper" ref={wrapperRef}>
          <button
            className={`nav-dropdown-trigger${dropdownOpen ? ' open' : ''}`}
            id="navDropdownTrigger"
            type="button"
            aria-expanded={dropdownOpen}
            onClick={event => {
              event.stopPropagation();
              toggleDropdown();
            }}
          >
            <span className="trigger-emoji" id="triggerEmoji">{activePill?.emoji ?? '🌐'}</span>
            <span className="trigger-label" id="triggerLabel">{activePill?.label ?? 'Todos'}</span>
            <span className="trigger-count" id="triggerCount">{counts[activePill?.key ?? 'all'] ?? 0}</span>
            <svg className="trigger-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
          <div className="nav-dropdown-menu">
            {pills.map(pill => {
              const active = pill.key === activeFilter;
              return (
                <button
                  key={pill.key}
                  className={`nav-dropdown-item${active ? ' active' : ''}`}
                  data-filter={pill.key}
                  type="button"
                  aria-selected={active}
                  onClick={() => selectFilter(pill.key)}
                >
                  <span className="item-emoji">{pill.emoji}</span>
                  <span className="item-label">{pill.label}</span>
                  <span className="item-count" data-count={pill.key}>{counts[pill.key] ?? 0}</span>
                  <CheckIcon />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
