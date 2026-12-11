import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import MainNavigationToast, { useToast } from '../../mainnavigation/components/Toast';
import ChatComposer from '../components/ChatComposer';
import ChatHeader from '../components/ChatHeader';
import ChatMessages from '../components/ChatMessages';
import ChatSidebar from '../components/ChatSidebar';
import {
  CHAT_SIMULATED_RESPONSES,
  CHAT_STATUS_OPTIONS,
  CURRENT_USER,
  createDemoConversations,
} from '../data/chatDemoData';
import {
  CHAT_MAX_FILE_SIZE,
  chatClock,
  formatChatSize,
  getChatFileCategory,
} from '../lib/chatFormat';
import type {
  ChatDemoConversation,
  ChatDemoMessage,
  ChatFilterValue,
  ChatStatusValue,
  PendingChatAttachment,
} from '../models/chatDemo.model';

type Props = { embedded?: boolean };

const EMOJIS = ['👍', '👌', '✅', '📦', '🚚', '🎉', '💯', '🙏'];

function nextMessageId(messages: ChatDemoMessage[]): number {
  return messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0) + 1;
}

export default function ChatPage({ embedded = false }: Props) {
  const [conversations, setConversations] = useState<ChatDemoConversation[]>(() =>
    createDemoConversations().map(conversation =>
      conversation.id === 1 ? { ...conversation, unread: 0 } : conversation,
    ),
  );
  const [activeConversationId, setActiveConversationId] = useState(1);
  const [currentFilter, setCurrentFilter] = useState<ChatFilterValue>('all');
  const [currentSearch, setCurrentSearch] = useState('');
  const [messageInput, setMessageInput] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<PendingChatAttachment[]>([]);
  const [typingConversationId, setTypingConversationId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const { toast, showToast } = useToast(3000);
  const dragCounterRef = useRef(0);
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const simulationTimersRef = useRef<number[]>([]);

  const activeConversation = useMemo(
    () => conversations.find(conversation => conversation.id === activeConversationId) ?? conversations[0]!,
    [conversations, activeConversationId],
  );

  const sendDisabled = messageInput.trim().length === 0 && pendingAttachments.length === 0;
  const typingVisible = typingConversationId === activeConversationId;
  const typingParticipant = activeConversation.participants.find(participant => participant.id !== CURRENT_USER.id);

  const closeSidebar = useCallback(() => {
    setSidebarOpen(false);
    if (!embedded) document.body.style.overflow = '';
  }, [embedded]);

  const openSidebar = useCallback(() => {
    setSidebarOpen(true);
    if (!embedded) document.body.style.overflow = 'hidden';
  }, [embedded]);

  const selectConversation = useCallback((id: number) => {
    setActiveConversationId(id);
    setConversations(previous => previous.map(conversation =>
      conversation.id === id ? { ...conversation, unread: 0 } : conversation,
    ));
    if (window.innerWidth <= 900) closeSidebar();
  }, [closeSidebar]);

  const appendSimulatedResponse = useCallback((conversationId: number) => {
    setConversations(previous => previous.map(conversation => {
      if (conversation.id !== conversationId) return conversation;
      const otherParticipants = conversation.participants.filter(participant => participant.id !== CURRENT_USER.id);
      if (otherParticipants.length === 0) return conversation;
      const responder = otherParticipants[Math.floor(Math.random() * otherParticipants.length)];
      const response = CHAT_SIMULATED_RESPONSES[Math.floor(Math.random() * CHAT_SIMULATED_RESPONSES.length)];
      const time = chatClock();
      return {
        ...conversation,
        messages: [
          ...conversation.messages,
          {
            id: nextMessageId(conversation.messages),
            sender: responder.id,
            text: response,
            time,
            date: 'Hoy',
          },
        ],
        lastMessage: response,
        lastSender: responder.name.split(' ')[0],
        lastTime: time,
      };
    }));
  }, []);

  const changeConversationStatus = (newStatus: ChatStatusValue) => {
    const statusInfo = CHAT_STATUS_OPTIONS.find(option => option.value === newStatus);
    if (!statusInfo) return;

    setConversations(previous => previous.map(conversation => {
      if (conversation.id !== activeConversationId) return conversation;
      const oldStatusInfo = CHAT_STATUS_OPTIONS.find(option => option.value === conversation.category);
      const time = chatClock();
      return {
        ...conversation,
        category: newStatus,
        status: statusInfo.label.toUpperCase(),
        messages: [
          ...conversation.messages,
          {
            id: nextMessageId(conversation.messages),
            sender: 'sistema',
            text: `${statusInfo.emoji} Estado cambiado: ${oldStatusInfo?.label ?? conversation.status} → ${statusInfo.label}`,
            time,
            date: 'Hoy',
          },
        ],
        lastMessage: `Estado: ${statusInfo.label}`,
        lastSender: 'Sistema',
        lastTime: time,
      };
    }));

    showToast(`${statusInfo.emoji} Estado actualizado: ${statusInfo.label}`, 'success');
  };

  const sendMessage = () => {
    const text = messageInput.trim();
    if (!text && pendingAttachments.length === 0) return;

    const conversationId = activeConversationId;
    const attachments = pendingAttachments;
    const firstAttachment = attachments[0] ?? null;
    const time = chatClock();
    const messageText = text || `📎 ${attachments.length} archivo(s) adjuntado(s)`;

    setConversations(previous => previous.map(conversation => {
      if (conversation.id !== conversationId) return conversation;
      return {
        ...conversation,
        messages: [
          ...conversation.messages,
          {
            id: nextMessageId(conversation.messages),
            sender: CURRENT_USER.id,
            text: messageText,
            time,
            date: 'Hoy',
            attachment: firstAttachment ? {
              name: firstAttachment.name,
              size: formatChatSize(firstAttachment.size),
              type: firstAttachment.type,
              preview: firstAttachment.preview,
            } : undefined,
          },
        ],
        lastMessage: text || `📎 ${attachments.length} archivo(s)`,
        lastSender: 'Tú',
        lastTime: time,
      };
    }));

    setMessageInput('');
    setPendingAttachments([]);
    requestAnimationFrame(() => {
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    });

    const typingTimer = window.setTimeout(() => {
      setTypingConversationId(conversationId);
      const responseTimer = window.setTimeout(() => {
        setTypingConversationId(current => current === conversationId ? null : current);
        appendSimulatedResponse(conversationId);
      }, 2000);
      simulationTimersRef.current.push(responseTimer);
    }, 800);
    simulationTimersRef.current.push(typingTimer);
  };

  const handleFiles = (files: File[]) => {
    if (files.length === 0) return;
    const accepted: PendingChatAttachment[] = [];

    files.forEach(file => {
      if (file.size > CHAT_MAX_FILE_SIZE) {
        showToast(`"${file.name}" supera los 25 MB`, 'warning');
        return;
      }

      const attachment: PendingChatAttachment = {
        id: Date.now() + Math.random(),
        file,
        name: file.name,
        size: file.size,
        type: getChatFileCategory(file),
        preview: null,
      };

      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => {
          const preview = typeof reader.result === 'string' ? reader.result : null;
          setPendingAttachments(previous => previous.map(item =>
            item.id === attachment.id ? { ...item, preview } : item,
          ));
        };
        reader.readAsDataURL(file);
      }

      accepted.push(attachment);
    });

    if (accepted.length === 0) return;
    setPendingAttachments(previous => [...previous, ...accepted]);
    showToast(`📎 ${accepted.length} archivo(s) adjuntado(s)`, 'success');
  };

  const removeAttachment = (id: number) => {
    setPendingAttachments(previous => previous.filter(attachment => attachment.id !== id));
  };

  const addRandomEmoji = () => {
    const emoji = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
    setMessageInput(previous => `${previous}${emoji}`);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragCounterRef.current += 1;
    setDragActive(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setDragActive(false);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragCounterRef.current = 0;
    setDragActive(false);
    if (event.dataTransfer.files.length > 0) handleFiles(Array.from(event.dataTransfer.files));
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      showToast(`💬 ${conversations.length} conversaciones cargadas`, 'success');
    }, 500);
    return () => window.clearTimeout(timer);
  }, [conversations.length, showToast]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const element = messagesRef.current;
      if (element) element.scrollTop = element.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [activeConversationId, activeConversation.messages.length, typingVisible]);

  useEffect(() => () => {
    simulationTimersRef.current.forEach(timer => window.clearTimeout(timer));
    simulationTimersRef.current = [];
    if (!embedded) document.body.style.overflow = '';
  }, [embedded]);

  return (
    <div
      className={`legacy-page chat-page${embedded ? ' embedded' : ''}`}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <MainNavigationToast toast={toast} id="toast" />

      <div className="app">
        <div
          className={`sidebar-overlay${sidebarOpen ? ' active' : ''}`}
          id="sidebarOverlay"
          onClick={closeSidebar}
        />

        <ChatSidebar
          open={sidebarOpen}
          conversations={conversations}
          activeConversationId={activeConversationId}
          filter={currentFilter}
          search={currentSearch}
          onClose={closeSidebar}
          onFilterChange={setCurrentFilter}
          onSearchChange={setCurrentSearch}
          onSelectConversation={selectConversation}
        />

        <main className="chat-main" id="chatMain">
          <ChatHeader
            conversation={activeConversation}
            onChangeStatus={changeConversationStatus}
            onOpenSidebar={openSidebar}
            onShowInfo={() => showToast('ℹ️ Información del envío', 'info')}
          />

          <div className="participants-bar" id="participantsBar">
            <span className="participants-label">Participantes:</span>
            {activeConversation.participants.map(participant => (
              <div className={`participant-chip ${participant.role}`} key={participant.id}>
                <span className="p-avatar">{participant.initials}</span>
                <span>{participant.name}</span>
                <span className="p-role">• {participant.role.charAt(0).toUpperCase() + participant.role.slice(1)}</span>
              </div>
            ))}
          </div>

          <ChatMessages conversation={activeConversation} containerRef={messagesRef} />

          <div className={`typing-indicator${typingVisible ? ' visible' : ''}`} id="typingIndicator">
            <div className="typing-dots">
              <span /><span /><span />
            </div>
            <span id="typingText">{typingParticipant?.name ?? 'Usuario'} está escribiendo...</span>
          </div>

          <ChatComposer
            input={messageInput}
            pendingAttachments={pendingAttachments}
            dragActive={dragActive}
            sendDisabled={sendDisabled}
            textareaRef={textareaRef}
            onInputChange={setMessageInput}
            onSend={sendMessage}
            onFilesSelected={handleFiles}
            onRemoveAttachment={removeAttachment}
            onEmoji={addRandomEmoji}
          />
        </main>
      </div>
    </div>
  );
}
