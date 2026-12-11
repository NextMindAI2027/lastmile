import { useEffect, useRef, useState } from 'react';
import { CHAT_STATUS_OPTIONS } from '../data/chatDemoData';
import type { ChatDemoConversation, ChatStatusValue } from '../models/chatDemo.model';

type Props = {
  conversation: ChatDemoConversation;
  onChangeStatus: (status: ChatStatusValue) => void;
  onOpenSidebar: () => void;
  onShowInfo: () => void;
};

export default function ChatHeader({ conversation, onChangeStatus, onOpenSidebar, onShowInfo }: Props) {
  const [statusOpen, setStatusOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const currentStatus = CHAT_STATUS_OPTIONS.find(option => option.value === conversation.category) ?? CHAT_STATUS_OPTIONS[0];

  useEffect(() => {
    setStatusOpen(false);
  }, [conversation.id]);

  useEffect(() => {
    if (!statusOpen) return undefined;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setStatusOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStatusOpen(false);
    };
    document.addEventListener('click', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('click', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [statusOpen]);

  return (
    <div className="chat-header">
      <button className="chat-menu-btn" id="chatMenuBtn" type="button" aria-label="Abrir menú" onClick={onOpenSidebar}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      <div className="chat-header-info" id="chatHeaderInfo">
        <div className={`chat-header-avatar ${conversation.category}`}>{conversation.emoji}</div>
        <div className="chat-header-text">
          <div className="chat-header-title">
            <span>{conversation.title}</span>
            <span className="package-id pkg-code">{conversation.code}</span>
          </div>
          <div className="chat-header-meta">
            <span>{conversation.route[0]}</span>
            <span className="separator">→</span>
            <span>{conversation.route[1]}</span>
            <span className="separator">•</span>
            <div className={`status-dropdown-wrapper${statusOpen ? ' open' : ''}`} id="statusDropdown" ref={dropdownRef}>
              <button
                className={`status-dropdown-btn ${currentStatus.color}`}
                id="statusDropdownBtn"
                type="button"
                aria-haspopup="listbox"
                aria-expanded={statusOpen}
                onClick={event => {
                  event.stopPropagation();
                  setStatusOpen(previous => !previous);
                }}
              >
                <span className="status-dot" />
                <span className="status-label">{currentStatus.emoji} {currentStatus.label}</span>
                <svg className="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              <div className="status-dropdown-menu" id="statusDropdownMenu" role="listbox">
                <div className="status-dropdown-title">Cambiar estado</div>
                {CHAT_STATUS_OPTIONS.map(option => (
                  <button
                    key={option.value}
                    className={`status-option${option.value === conversation.category ? ' active' : ''}`}
                    data-status={option.value}
                    type="button"
                    role="option"
                    aria-selected={option.value === conversation.category}
                    onClick={event => {
                      event.stopPropagation();
                      onChangeStatus(option.value);
                      setStatusOpen(false);
                    }}
                  >
                    <span className="opt-emoji">{option.emoji}</span>
                    <span className={`opt-dot ${option.color}`} />
                    <span className="opt-label">{option.label}</span>
                    <svg className="opt-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="chat-header-actions">
        <button className="chat-action-btn" id="infoBtn" type="button" aria-label="Información" onClick={onShowInfo}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        </button>
      </div>
    </div>
  );
}
