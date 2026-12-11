import { useEffect, useMemo, useRef, useState } from 'react';
import type { ShellChatShipment } from '../models/mainnavigation.model';

type Props = {
  shipments: ShellChatShipment[];
  unreadByShipment: Record<string, number>;
  selectedId: string | null;
  onSelect: (shipmentId: string) => void;
};

const GROUP_META: Record<string, { emoji: string; label: string; iconClass: string }> = {
  transito: { emoji: '🚚', label: 'En Tránsito', iconClass: 'transito' },
  pendiente: { emoji: '⏳', label: 'Pendientes', iconClass: 'pendiente' },
  puja: { emoji: '💰', label: 'Pujas', iconClass: 'puja' },
  entregado: { emoji: '✅', label: 'Entregados', iconClass: 'entregado' },
  alerta: { emoji: '⚠️', label: 'Alertas', iconClass: 'alerta' },
};

const GROUP_ORDER = ['alerta', 'puja', 'pendiente', 'transito', 'entregado'];

export default function ShellChatSelector({ shipments, unreadByShipment, selectedId, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const wrapperRef = useRef<HTMLDivElement>(null);
  const selected = shipments.find(shipment => shipment.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) return;
    setExpanded(current => {
      if (current.has(selected.category)) return current;
      const next = new Set(current);
      next.add(selected.category);
      return next;
    });
  }, [selected]);

  useEffect(() => {
    if (!open) return;
    const onDocumentClick = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const groups = useMemo(() => {
    const result: Record<string, ShellChatShipment[]> = {};
    for (const shipment of shipments) {
      if (!result[shipment.category]) result[shipment.category] = [];
      result[shipment.category].push(shipment);
    }
    return result;
  }, [shipments]);

  const title = selected
    ? `${selected.code} — ${selected.route[0]} → ${selected.route[1]}`
    : 'Selecciona un envío';
  const subtitle = selected
    ? `${selected.status} • ${selected.receptor}`
    : 'Chats por envío';

  const toggleGroup = (category: string) => {
    setExpanded(current => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  };

  const selectShipment = (shipmentId: string) => {
    onSelect(shipmentId);
    setOpen(false);
    setExpanded(current => {
      const shipment = shipments.find(item => item.id === shipmentId);
      if (!shipment || current.has(shipment.category)) return current;
      const next = new Set(current);
      next.add(shipment.category);
      return next;
    });
  };

  return (
    <>
      <div className={`chat-selector-wrapper${open ? ' open' : ''}`} id="chatSelectorWrapper" ref={wrapperRef}>
        <button
          className={`chat-selector-trigger${open ? ' open' : ''}`}
          id="chatSelectorTrigger"
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={event => {
            event.stopPropagation();
            setOpen(current => !current);
          }}
        >
          <span className="trigger-icon">💬</span>
          <div className="trigger-info">
            <span className="trigger-title" id="chatTriggerTitle">{title}</span>
            <span className="trigger-subtitle" id="chatTriggerSubtitle">{subtitle}</span>
          </div>
          <svg className="trigger-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
        <div className="chat-dropdown-menu" id="chatDropdownMenu" role="listbox">
          <div className="chat-dropdown-header">
            <div className="chat-dropdown-title">💬 Chats por envío</div>
            <div className="chat-dropdown-count">{shipments.length} envíos</div>
          </div>
          {shipments.length === 0 && (
            <div className="chat-dropdown-empty">No tienes envíos relacionados para chatear.</div>
          )}
          {GROUP_ORDER.map(category => {
            const items = groups[category];
            if (!items?.length) return null;
            const meta = GROUP_META[category];
            if (!meta) return null;
            const isExpanded = expanded.has(category);
            return (
              <div className={`chat-status-group${isExpanded ? ' expanded' : ''}`} data-category={category} key={category}>
                <div
                  className="chat-status-header"
                  data-toggle={category}
                  role="button"
                  tabIndex={0}
                  onClick={event => {
                    event.stopPropagation();
                    toggleGroup(category);
                  }}
                  onKeyDown={event => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault();
                    toggleGroup(category);
                  }}
                >
                  <div className={`chat-status-icon ${meta.iconClass}`}>{meta.emoji}</div>
                  <span className="chat-status-label">{meta.label}</span>
                  <span className="chat-status-count">{items.length}</span>
                  <svg className="chat-status-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
                <div className="chat-shipment-list">
                  {items.map(shipment => {
                    const unread = unreadByShipment[shipment.id] ?? 0;
                    const active = shipment.id === selectedId;
                    return (
                      <button
                        key={shipment.id}
                        className={`chat-shipment-item${active ? ' active' : ''}`}
                        data-shipment-id={shipment.id}
                        type="button"
                        onClick={event => {
                          event.stopPropagation();
                          selectShipment(shipment.id);
                        }}
                      >
                        <span className="package-id chat-shipment-code">{shipment.code}</span>
                        <span className="chat-shipment-route">
                          {shipment.route[0]}<span className="arrow">→</span>{shipment.route[1]}
                        </span>
                        <div className="chat-shipment-participants">
                          <div className="mini-avatar remitante" title={shipment.remitente}>{shipment.remitenteInitials}</div>
                          <div className="mini-avatar transportista" title={shipment.transportista}>{shipment.transportistaInitials}</div>
                          <div className="mini-avatar receptor" title={shipment.receptor}>{shipment.receptorInitials}</div>
                        </div>
                        {unread > 0 && <span className="chat-shipment-unread">{unread}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="chat-locked-banner" id="chatLockedBanner">
        <span className="trigger-icon">💬</span>
        <div className="trigger-info">
          <span className="trigger-title" id="chatLockedTitle">{selected ? title : 'Chat del envío'}</span>
          <span className="trigger-subtitle" id="chatLockedSubtitle">Participantes del envío</span>
        </div>
      </div>
    </>
  );
}
