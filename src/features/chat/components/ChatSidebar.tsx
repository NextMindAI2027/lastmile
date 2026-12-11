import { useMemo } from 'react';
import { CHAT_FILTERS } from '../data/chatDemoData';
import type { ChatDemoConversation, ChatFilterValue } from '../models/chatDemo.model';

type Props = {
  open: boolean;
  conversations: ChatDemoConversation[];
  activeConversationId: number;
  filter: ChatFilterValue;
  search: string;
  onClose: () => void;
  onFilterChange: (filter: ChatFilterValue) => void;
  onSearchChange: (value: string) => void;
  onSelectConversation: (id: number) => void;
};

export default function ChatSidebar({
  open,
  conversations,
  activeConversationId,
  filter,
  search,
  onClose,
  onFilterChange,
  onSearchChange,
  onSelectConversation,
}: Props) {
  const filtered = useMemo(() => {
    const query = search.toLowerCase();
    return conversations.filter(conversation => {
      const matchesFilter = filter === 'all' || conversation.category === filter;
      const matchesSearch =
        query === '' ||
        conversation.title.toLowerCase().includes(query) ||
        conversation.code.toLowerCase().includes(query) ||
        conversation.route.join(' ').toLowerCase().includes(query);
      return matchesFilter && matchesSearch;
    });
  }, [conversations, filter, search]);

  return (
    <aside className={`sidebar${open ? ' open' : ''}`} id="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-brand">
          <div className="sidebar-logo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <div>
            <div className="sidebar-title">Chat de Envíos</div>
            <div className="sidebar-subtitle">Conversaciones por paquete</div>
          </div>
        </div>
        <button className="sidebar-close" id="sidebarClose" type="button" aria-label="Cerrar menú" onClick={onClose}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div className="sidebar-search">
        <div className="search-box">
          <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            className="search-input"
            id="searchInput"
            placeholder="Buscar envío..."
            value={search}
            onChange={event => onSearchChange(event.target.value)}
          />
        </div>
      </div>

      <div className="sidebar-filters">
        {CHAT_FILTERS.map(option => (
          <button
            key={option.value}
            className={`filter-chip${filter === option.value ? ' active' : ''}`}
            data-filter={option.value}
            type="button"
            onClick={() => onFilterChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="conversations-list" id="conversationsList">
        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            <div style={{ fontSize: '2rem', marginBottom: 8, opacity: 0.5 }}>📭</div>
            <p>No hay conversaciones</p>
          </div>
        ) : (
          filtered.map(conversation => (
            <div
              key={conversation.id}
              className={`conversation-item${conversation.id === activeConversationId ? ' active' : ''}`}
              data-id={conversation.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectConversation(conversation.id)}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                onSelectConversation(conversation.id);
              }}
            >
              <div className={`conv-avatar ${conversation.category}`}>
                {conversation.emoji}
                {conversation.unread > 0 && <span className="conv-status-dot" />}
              </div>
              <div className="conv-content">
                <div className="conv-header">
                  <div className="conv-title">
                    <span>{conversation.title}</span>
                  </div>
                  <span className="conv-time">{conversation.lastTime}</span>
                </div>
                <div className="conv-route">
                  <span>{conversation.route[0]}</span>
                  <span className="arrow">→</span>
                  <span>{conversation.route[1]}</span>
                </div>
                <div className="conv-preview">
                  {conversation.lastSender !== 'Tú' && <span className="sender">{conversation.lastSender}:</span>}
                  <span>{conversation.lastMessage}</span>
                  {conversation.unread > 0 && <span className="conv-unread">{conversation.unread}</span>}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
