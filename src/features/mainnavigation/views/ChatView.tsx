import { useCallback, useEffect, useMemo, useRef, useState, Fragment } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  getSession,
  getShipmentMessages,
  getVisibleShipments,
  markShipmentMessagesRead,
  sendShipmentMessage,
  type ChatMessageDto,
  type VisibleShipment,
} from '../../../services/auth';
import MainNavigationToast, { useToast } from '../components/Toast';
import ChatMessageText from '../../../shared/chat/ChatMessageText';

type ChatRole = 'remitente' | 'transportista' | 'receptor' | 'administrador';
type ChatSender = 'own' | ChatRole | 'system';

type ChatShipment = {
  id: string;
  code: string;
  route: [string, string];
  status: string;
  rawStatus: string;
  category: string;
  senderId: string;
  recipientId: string | null;
  carrierId: string | null;
  receptor: string;
  receptorInitials: string;
  remitente: string;
  remitenteInitials: string;
  transportista: string;
  transportistaInitials: string;
  createdAt: string;
  suggestedDeliveryAt: string | null;
  actualDeliveryAt: string | null;
};

type ChatAttachmentView = {
  name: string;
  type: string;
  size: number;
  previewUrl: string;
};

type ChatMessageView = {
  id: string;
  sender: ChatSender;
  text: string;
  time: string;
  date: string;
  senderName: string;
  authorRole: string;
  attachments: ChatAttachmentView[];
};

type AttachmentMode = 'file' | 'image';

const initialsOf = (name: string | null | undefined) =>
  (String(name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('') || 'SA').toUpperCase();

const pad = (value: number) => String(value).padStart(2, '0');

function dateLabel(date: Date) {
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return 'Hoy';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Ayer';
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatAttachmentSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function metaForStatus(status: string | null | undefined) {
  const key = String(status || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  const categories: Record<string, string> = {
    EN_PUJA: 'puja',
    EN_TRANSITO: 'transito',
    DEVOLUCION: 'transito',
    DEVOLUCION_EN_TRANSITO: 'transito',
    DEVOLUCION_RECIBIDA: 'entregado',
    ENTREGADO: 'entregado',
    ASIGNADA: 'pendiente',
    ASIGNADA_PREFERENTE: 'pendiente',
    PENDIENTE_RECOGIDA: 'pendiente',
    INCIDENTE: 'alerta',
    NO_ENTREGADO: 'alerta',
    CANCELADA: 'alerta',
  };
  return { category: categories[key] || 'pendiente' };
}

function mapShipment(raw: VisibleShipment): ChatShipment {
  return {
    id: raw.id,
    code: raw.code,
    route: [raw.origin, raw.destination],
    status: String(raw.status || '').replace(/_/g, ' '),
    rawStatus: raw.status,
    category: metaForStatus(raw.status).category,
    senderId: raw.sender_id,
    recipientId: raw.recipient_id,
    carrierId: raw.carrier_id,
    receptor: raw.recipient_name || 'Sin asignar',
    receptorInitials: initialsOf(raw.recipient_name),
    remitente: raw.sender_name || 'Sin asignar',
    remitenteInitials: initialsOf(raw.sender_name),
    transportista: raw.carrier_name || 'Sin asignar',
    transportistaInitials: raw.carrier_name ? initialsOf(raw.carrier_name) : 'SA',
    createdAt: raw.created_at,
    suggestedDeliveryAt: raw.suggested_delivery_at ?? null,
    actualDeliveryAt: raw.actual_delivery_at ?? raw.picked_up_at ?? null,
  };
}

function isRelatedToUser(shipment: ChatShipment, role: string, userId: string) {
  if (role === 'administrador') return true;
  if (!userId) return false;
  if (role === 'remitente') return String(shipment.senderId || '') === userId;
  if (role === 'receptor') return String(shipment.recipientId || '') === userId;
  if (role === 'transportista') return String(shipment.carrierId || '') === userId;
  return false;
}

function defaultParticipant(role: string, shipment: ChatShipment): ChatRole {
  if (role === 'remitente') return 'receptor';
  if (role === 'receptor') return shipment.transportista && shipment.transportista !== 'Sin asignar' ? 'transportista' : 'remitente';
  if (role === 'transportista') return 'remitente';
  return 'receptor';
}

function roleLabel(role: string) {
  if (role === 'transportista') return 'Transportista';
  if (role === 'receptor') return 'Receptor';
  if (role === 'administrador') return 'Administrador';
  return 'Remitente';
}

export default function ChatView() {
  const [searchParams] = useSearchParams();
  const shipmentIdParam = searchParams.get('shipment');
  const locked = searchParams.get('locked') === '1';

  const session = getSession();
  const currentUserId = String(session?.user?.id || '');
  const currentRole = String(session?.user?.role || '').trim().toLowerCase();
  const currentUserFullName = String(session?.user?.name || '').trim();

  const { toast, showToast } = useToast();
  const [shipments, setShipments] = useState<ChatShipment[]>([]);
  const [shipmentsLoaded, setShipmentsLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [participant, setParticipant] = useState<ChatRole>('receptor');
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [attachmentMode, setAttachmentMode] = useState<AttachmentMode | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [attachmentSending, setAttachmentSending] = useState(false);

  const shipmentsRef = useRef<ChatShipment[]>([]);
  const selectedIdRef = useRef<string | null>(null);
  const pendingSelectionRef = useRef<string | null>(shipmentIdParam);
  const appliedParamRef = useRef<string | null>(shipmentIdParam);
  const messageRequestRef = useRef(0);
  const pollBusyRef = useRef(false);
  const previewMapRef = useRef<Map<string, string>>(new Map());
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    shipmentsRef.current = shipments;
  }, [shipments]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const selectedShipment = useMemo(
    () => shipments.find(item => item.id === selectedId) ?? null,
    [shipments, selectedId],
  );

  const loadMessages = useCallback(async (shipmentId: string, silent = false) => {
    const activeSession = getSession();
    if (!activeSession) return;
    const request = ++messageRequestRef.current;
    if (!silent) setLoadingMessages(true);
    try {
      const rows = await getShipmentMessages(activeSession, shipmentId);
      if (request !== messageRequestRef.current) return;
      const shipment = shipmentsRef.current.find(item => item.id === shipmentId) ?? null;
      const mapped = (Array.isArray(rows) ? rows : []).map((dto: ChatMessageDto): ChatMessageView => {
        const created = dto.created_at ? new Date(dto.created_at) : new Date();
        const validDate = Number.isNaN(created.getTime()) ? new Date() : created;
        const role = String(dto.author_role || '').trim().toLowerCase();
        const isOwn = String(dto.author_id) === currentUserId;
        const sender: ChatSender = isOwn
          ? 'own'
          : (['receptor', 'transportista', 'remitente', 'administrador'].includes(role) ? role as ChatRole : 'system');
        return {
          id: dto.id,
          sender,
          text: dto.body || '',
          time: `${pad(validDate.getHours())}:${pad(validDate.getMinutes())}`,
          date: dateLabel(validDate),
          senderName: isOwn ? 'Tú' : (dto.author_name || 'Usuario'),
          authorRole: role,
          attachments: (dto.attachments || []).map(attachment => ({
            name: attachment.name,
            type: attachment.mime_type || '',
            size: Number(attachment.size_bytes) || 0,
            previewUrl: previewMapRef.current.get(`${dto.id}:${attachment.name}`) || '',
          })),
        };
      });
      setMessages(mapped);
      void markShipmentMessagesRead(activeSession, shipmentId).catch(error => {
        console.warn('No fue posible marcar el chat como leído:', error);
      });
    } catch (error) {
      if (!silent) console.warn('No fue posible cargar los mensajes del envío:', error);
    } finally {
      if (request === messageRequestRef.current) setLoadingMessages(false);
    }
  }, [currentRole, currentUserId]);

  const updateShellSelection = useCallback((shipment: ChatShipment) => {
    const title = `${shipment.code} — ${shipment.route[0]} → ${shipment.route[1]}`;
    const triggerTitle = document.getElementById('chatTriggerTitle');
    const triggerSubtitle = document.getElementById('chatTriggerSubtitle');
    const lockedTitle = document.getElementById('chatLockedTitle');
    if (triggerTitle) triggerTitle.textContent = title;
    if (triggerSubtitle) triggerSubtitle.textContent = `${shipment.status} • ${shipment.receptor}`;
    if (lockedTitle) lockedTitle.textContent = title;
  }, []);

  const selectShipment = useCallback((shipmentId: string) => {
    const shipment = shipmentsRef.current.find(item => item.id === shipmentId);
    if (!shipment) return false;
    selectedIdRef.current = shipment.id;
    setSelectedId(shipment.id);
    setParticipant(defaultParticipant(currentRole, shipment));
    setMessages([]);
    updateShellSelection(shipment);
    void loadMessages(shipment.id);
    return true;
  }, [currentRole, loadMessages, updateShellSelection]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const activeSession = getSession();
      if (!activeSession) {
        if (!cancelled) {
          shipmentsRef.current = [];
          setShipments([]);
          setShipmentsLoaded(true);
        }
        return;
      }
      try {
        const rows = await getVisibleShipments(activeSession);
        let mapped = (Array.isArray(rows) ? rows : [])
          .map(mapShipment)
          .filter(item => isRelatedToUser(item, currentRole, currentUserId));
        const pending = pendingSelectionRef.current;
        if (pending && !mapped.some(item => item.id === pending)) {
          try {
            const extraRows = await getVisibleShipments(activeSession, undefined, undefined, undefined, pending, true);
            const extra = (Array.isArray(extraRows) ? extraRows : [])
              .map(mapShipment)
              .filter(item => isRelatedToUser(item, currentRole, currentUserId) && item.id === pending);
            mapped = [...mapped, ...extra];
          } catch (error) {
            console.warn('No fue posible resolver el envío solicitado para el chat:', error);
          }
        }
        if (cancelled) return;
        shipmentsRef.current = mapped;
        setShipments(mapped);
      } catch (error) {
        console.warn('No fue posible cargar los envíos del chat:', error);
        if (!cancelled) {
          shipmentsRef.current = [];
          setShipments([]);
        }
      } finally {
        if (!cancelled) setShipmentsLoaded(true);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [currentRole, currentUserId]);

  useEffect(() => {
    if (!shipmentsLoaded) return;
    const target = pendingSelectionRef.current;
    if (!target) return;
    pendingSelectionRef.current = null;
    if (!selectShipment(target)) {
      showToast('No fue posible abrir el chat del envío seleccionado', 'error');
    }
  }, [shipmentsLoaded, selectShipment, showToast]);

  useEffect(() => {
    const onSelection = (event: Event) => {
      const id = String((event as CustomEvent<{ shipmentId?: string | null }>).detail?.shipmentId || '');
      if (!id) {
        selectedIdRef.current = null;
        setSelectedId(null);
        setMessages([]);
        return;
      }
      if (selectShipment(id)) return;
      pendingSelectionRef.current = id;
      if (shipmentsLoaded) showToast('No fue posible abrir el chat del envío seleccionado', 'error');
    };
    window.addEventListener('main-navigation:chat-selection', onSelection);
    return () => window.removeEventListener('main-navigation:chat-selection', onSelection);
  }, [selectShipment, shipmentsLoaded, showToast]);

  useEffect(() => {
    const context = document.querySelector('.ctx-chat');
    context?.classList.toggle('is-locked', locked);
    return () => { context?.classList.remove('is-locked'); };
  }, [locked]);

  useEffect(() => {
    if (!shipmentIdParam || !shipmentsLoaded) return;
    if (appliedParamRef.current === shipmentIdParam) return;
    appliedParamRef.current = shipmentIdParam;
    if (!selectShipment(shipmentIdParam)) {
      showToast('No fue posible abrir el chat del envío seleccionado', 'error');
    }
  }, [shipmentIdParam, shipmentsLoaded, selectShipment, showToast]);

  useEffect(() => {
    if (!selectedId) return;
    const timer = window.setInterval(() => {
      if (document.hidden || pollBusyRef.current) return;
      const activeId = selectedIdRef.current;
      if (!activeId) return;
      pollBusyRef.current = true;
      void loadMessages(activeId, true).finally(() => { pollBusyRef.current = false; });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [loadMessages, selectedId]);

  useEffect(() => {
    const element = messagesRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages, selectedId]);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !attachmentMode) return;
      setPendingPreviews(previous => {
        previous.forEach(url => {
          if (!url) return;
          URL.revokeObjectURL(url);
          objectUrlsRef.current.delete(url);
        });
        return [];
      });
      setPendingFiles([]);
      setAttachmentError(null);
      setAttachmentMode(null);
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [attachmentMode]);

  useEffect(() => () => {
    objectUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
    previewMapRef.current.clear();
  }, []);

  const revokePendingPreviews = (previews = pendingPreviews) => {
    previews.forEach(url => {
      if (!url) return;
      URL.revokeObjectURL(url);
      objectUrlsRef.current.delete(url);
    });
  };

  const resetAttachmentDialog = (keepPreviews = false) => {
    if (!keepPreviews) revokePendingPreviews();
    setPendingFiles([]);
    setPendingPreviews([]);
    setAttachmentError(null);
    setAttachmentMode(null);
    setAttachmentSending(false);
  };

  const openAttachmentDialog = (mode: AttachmentMode) => {
    if (!selectedIdRef.current) {
      showToast('Selecciona un envío para adjuntar archivos', 'info');
      return;
    }
    revokePendingPreviews();
    setPendingFiles([]);
    setPendingPreviews([]);
    setAttachmentError(null);
    setAttachmentSending(false);
    setAttachmentMode(mode);
  };

  const handleFilesSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
      .filter(file => attachmentMode !== 'image' || file.type.startsWith('image/'));
    revokePendingPreviews(pendingPreviews);
    const previews = files.map(file => {
      if (!file.type.startsWith('image/')) return '';
      const url = URL.createObjectURL(file);
      objectUrlsRef.current.add(url);
      return url;
    });
    setPendingFiles(files);
    setPendingPreviews(previews);
    setAttachmentError(null);
    event.target.value = '';
  };

  const confirmAttachments = async () => {
    const shipmentId = selectedIdRef.current;
    if (!shipmentId || pendingFiles.length === 0) return;
    const activeSession = getSession();
    if (!activeSession) {
      setAttachmentError('No hay una sesión activa.');
      return;
    }
    setAttachmentSending(true);
    setAttachmentError(null);
    const files = pendingFiles.slice();
    const previews = pendingPreviews.slice();
    try {
      const attachments = files.map(file => ({
        name: file.name,
        mime_type: file.type || 'application/octet-stream',
        size_bytes: file.size,
        kind: file.type.startsWith('image/') ? 'image' : 'file',
      }));
      const sent = await sendShipmentMessage(activeSession, shipmentId, '', attachments);
      files.forEach((file, index) => {
        if (previews[index]) previewMapRef.current.set(`${sent.id}:${file.name}`, previews[index]);
      });
      resetAttachmentDialog(true);
      await loadMessages(shipmentId);
    } catch (error) {
      setAttachmentError(error instanceof Error ? error.message : 'No fue posible enviar los adjuntos');
      showToast(`⚠️ ${error instanceof Error ? error.message : 'No fue posible enviar los adjuntos'}`, 'error');
      setAttachmentSending(false);
    }
  };

  const resizeInput = () => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 100)}px`;
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text) return;
    const shipmentId = selectedIdRef.current;
    if (!shipmentId) {
      showToast('⚠️ Selecciona un envío primero', 'info');
      return;
    }
    const activeSession = getSession();
    if (!activeSession) return;
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setSending(true);
    try {
      await sendShipmentMessage(activeSession, shipmentId, text, []);
      await loadMessages(shipmentId, true);
    } catch (error) {
      setInput(previous => previous || text);
      showToast(`⚠️ ${error instanceof Error ? error.message : 'No fue posible enviar el mensaje'}`, 'error');
    } finally {
      setSending(false);
    }
  };

  const peer = useMemo(() => {
    if (!selectedShipment) {
      return { name: 'Chats de Envíos', initials: '💬', role: '', status: 'Selecciona un envío desde el menú superior' };
    }
    if (participant === 'receptor') {
      return { name: selectedShipment.receptor, initials: selectedShipment.receptorInitials, role: 'receptor', status: '' };
    }
    if (participant === 'transportista') {
      return { name: selectedShipment.transportista, initials: selectedShipment.transportistaInitials, role: 'transportista', status: '' };
    }
    return { name: 'Grupo del envío', initials: '👥', role: 'group', status: '' };
  }, [participant, selectedShipment]);

  let lastDate = '';

  return (
    <div className="view active" id="view-chat" data-react-view="true">
      <div className="chat-view">
        <div className="chat-container">
          <div className="chat-header-bar" id="chatHeaderBar">
            <div
              className={`chat-peer-avatar${peer.role ? ` ${peer.role}` : ''}`}
              style={selectedShipment ? undefined : { background: 'linear-gradient(135deg, var(--primary), var(--accent))' }}
            >
              {peer.initials}
            </div>
            <div className="chat-peer-info">
              <div className="chat-peer-name">{peer.name}</div>
              <div className="chat-peer-status">
                {selectedShipment ? (
                  <>
                    <span className="package-id pkg-code">{selectedShipment.code}</span>
                    <span>•</span>
                    <span>{selectedShipment.route[0]} → {selectedShipment.route[1]}</span>
                  </>
                ) : (
                  <span>{peer.status}</span>
                )}
              </div>
            </div>
          </div>

          {selectedShipment && (
            <div className="chat-participants-row" id="chatParticipantsRow">
              <button
                className={`chat-participant-chip remitante${participant === 'remitente' ? ' active' : ''}`}
                type="button"
                title={selectedShipment.remitente}
                onClick={() => setParticipant('remitente')}
              >
                <div className="p-avatar">{selectedShipment.remitenteInitials}</div>
                <span>Remitente</span>
              </button>
              {selectedShipment.transportista && selectedShipment.transportista !== 'Sin asignar' && (
                <button
                  className={`chat-participant-chip transportista${participant === 'transportista' ? ' active' : ''}`}
                  type="button"
                  onClick={() => setParticipant('transportista')}
                >
                  <div className="p-avatar">{selectedShipment.transportistaInitials}</div>
                  <span>{selectedShipment.transportista}</span>
                </button>
              )}
              {selectedShipment.receptor && (
                <button
                  className={`chat-participant-chip receptor${participant === 'receptor' ? ' active' : ''}`}
                  type="button"
                  onClick={() => setParticipant('receptor')}
                >
                  <div className="p-avatar">{selectedShipment.receptorInitials}</div>
                  <span>{selectedShipment.receptor}</span>
                </button>
              )}
            </div>
          )}

          <div className="chat-messages" id="chatMessages" ref={messagesRef}>
            {!selectedShipment ? (
              <div className="chat-empty-state">
                <div className="chat-empty-icon">💬</div>
                <div className="chat-empty-title">Selecciona un envío</div>
                <div className="chat-empty-text">Usa el menú superior para elegir un paquete y comenzar a chatear con los participantes</div>
              </div>
            ) : messages.length === 0 ? (
              <div className="chat-empty-state">
                <div className="chat-empty-icon">💭</div>
                <div className="chat-empty-title">{loadingMessages ? 'Cargando conversación…' : 'Sin mensajes aún'}</div>
                <div className="chat-empty-text">{loadingMessages ? 'Estamos cargando los mensajes de este envío.' : 'Inicia la conversación en el grupo del envío'}</div>
              </div>
            ) : (
              messages.map(message => {
                const showDivider = Boolean(message.date && message.date !== lastDate);
                if (message.date) lastDate = message.date;
                if (message.sender === 'system') {
                  return (
                    <Fragment key={message.id}>
                      {showDivider && <div className="chat-date-divider"><span>{message.date}</span></div>}
                      <div className="chat-msg system"><div className="chat-msg-bubble"><ChatMessageText text={message.text} /></div></div>
                    </Fragment>
                  );
                }
                const isOwn = message.sender === 'own';
                const senderRole = isOwn ? (currentRole || 'remitente') : message.sender;
                const roleClass = senderRole === 'administrador' ? '' : senderRole;
                const avatarInitials = isOwn
                  ? (currentUserFullName ? initialsOf(currentUserFullName) : selectedShipment?.remitenteInitials || 'SA')
                  : initialsOf(message.senderName);
                return (
                  <Fragment key={message.id}>
                    {showDivider && <div className="chat-date-divider"><span>{message.date}</span></div>}
                    <div className={`chat-msg${isOwn ? ' own' : ''}`}>
                      <div className={`chat-msg-avatar ${senderRole}`}>{avatarInitials}</div>
                      <div className="chat-msg-body">
                        <div className="chat-msg-sender">
                          {message.senderName} <span className={`role-tag ${roleClass}`}>{roleLabel(senderRole)}</span>
                        </div>
                        <div className="chat-msg-bubble">
                          {message.text && <ChatMessageText text={message.text} />}
                          {message.attachments.length > 0 && (
                            <div className="chat-attachments">
                              {message.attachments.map(attachment => (
                                <div className="chat-attachment-item" key={`${message.id}-${attachment.name}`}>
                                  {attachment.type.startsWith('image/') && attachment.previewUrl ? (
                                    <img src={attachment.previewUrl} alt={attachment.name} />
                                  ) : (
                                    <span className="chat-attachment-file-icon">📎</span>
                                  )}
                                  <span className="chat-attachment-name">{attachment.name}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="chat-msg-time">{message.time}</div>
                      </div>
                    </div>
                  </Fragment>
                );
              })
            )}
          </div>

          <div className="chat-input-area">
            <button className="chat-tool-btn" id="attachFileBtn" type="button" title="Adjuntar archivo" aria-label="Adjuntar archivo" onClick={() => openAttachmentDialog('file')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
            </button>
            <button className="chat-tool-btn" id="attachImageBtn" type="button" title="Adjuntar imágenes" aria-label="Adjuntar imágenes" onClick={() => openAttachmentDialog('image')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
            </button>
            <div className="chat-input-wrapper">
              <textarea
                className="chat-input"
                id="chatInput"
                placeholder="Escribe un mensaje..."
                rows={1}
                ref={textareaRef}
                value={input}
                onChange={event => setInput(event.target.value)}
                onInput={resizeInput}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    void sendMessage();
                  }
                }}
              />
            </div>
            <button className="chat-send-btn" id="chatSendBtn" type="button" disabled={sending} onClick={() => { void sendMessage(); }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
            </button>
          </div>
        </div>
      </div>

      {attachmentMode && createPortal(
        <div
          className="attachment-popup"
          onClick={event => {
            if (event.target === event.currentTarget) resetAttachmentDialog();
          }}
        >
          <div className="attachment-dialog" role="dialog" aria-modal="true" aria-labelledby="attachmentPopupTitle">
            <div className="attachment-dialog-header">
              <h3 className="attachment-dialog-title" id="attachmentPopupTitle">
                {attachmentMode === 'image' ? 'Adjuntar imágenes' : 'Adjuntar archivos'}
              </h3>
              <button className="attachment-dialog-close" type="button" aria-label="Cerrar" onClick={() => resetAttachmentDialog()}>×</button>
            </div>
            <div className="attachment-dialog-body">
              <p className="attachment-hint" id="attachmentPopupHint">
                {attachmentMode === 'image'
                  ? 'Selecciona una o varias imágenes para compartir en este chat.'
                  : 'Selecciona uno o varios archivos para compartir en este chat.'}
              </p>
              <input
                ref={fileInputRef}
                id="chatAttachmentInput"
                type="file"
                multiple
                hidden
                accept={attachmentMode === 'image' ? 'image/*' : undefined}
                onChange={handleFilesSelected}
              />
              <button className="attachment-pick-btn" type="button" onClick={() => fileInputRef.current?.click()}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
                <span>{attachmentMode === 'image' ? 'Elegir imágenes' : 'Elegir archivos'}</span>
              </button>
              <div className="attachment-selection" id="attachmentSelection">
                {pendingFiles.map((file, index) => (
                  <div className="attachment-selection-item" key={`${file.name}-${file.size}-${index}`}>
                    {pendingPreviews[index] ? (
                      <img src={pendingPreviews[index]} alt="" />
                    ) : (
                      <span className="chat-attachment-file-icon">📎</span>
                    )}
                    <span className="attachment-selection-name">{file.name}</span>
                    <span className="attachment-selection-size">{formatAttachmentSize(file.size)}</span>
                  </div>
                ))}
              </div>
              {attachmentError && <p className="attachment-hint" role="alert" style={{ color: '#f87171', marginTop: 12 }}>{attachmentError}</p>}
            </div>
            <div className="attachment-dialog-footer">
              <button className="attachment-dialog-action" type="button" onClick={() => resetAttachmentDialog()}>Cancelar</button>
              <button
                className="attachment-dialog-action primary"
                type="button"
                disabled={pendingFiles.length === 0 || attachmentSending}
                onClick={() => { void confirmAttachments(); }}
              >
                {attachmentSending ? 'Adjuntando…' : 'Adjuntar'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      <MainNavigationToast toast={toast} id="chatViewToast" />
    </div>
  );
}
