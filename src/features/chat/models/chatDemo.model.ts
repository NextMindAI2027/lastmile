export type ChatStatusValue = 'transito' | 'pendiente' | 'entregado' | 'puja' | 'alerta';
export type ChatFilterValue = 'all' | ChatStatusValue;
export type ChatParticipantRole = 'remitente' | 'transportista' | 'receptor';
export type ChatFileCategory = 'image' | 'pdf' | 'doc' | 'zip' | 'other';

export interface ChatStatusOption {
  value: ChatStatusValue;
  label: string;
  emoji: string;
  color: ChatStatusValue;
}

export interface ChatParticipant {
  id: string;
  name: string;
  role: ChatParticipantRole;
  initials: string;
}

export interface ChatMessageAttachment {
  name: string;
  size: string;
  type: ChatFileCategory;
  preview?: string | null;
}

export interface ChatDemoMessage {
  id: number;
  /** 'sistema' para eventos automáticos; en otro caso, el id del participante. */
  sender: string;
  text: string;
  time: string;
  date: string;
  attachment?: ChatMessageAttachment;
}

export interface ChatDemoConversation {
  id: number;
  code: string;
  title: string;
  route: [string, string];
  emoji: string;
  category: ChatStatusValue;
  status: string;
  participants: ChatParticipant[];
  unread: number;
  lastTime: string;
  lastMessage: string;
  lastSender: string;
  messages: ChatDemoMessage[];
}

export interface PendingChatAttachment {
  id: number;
  file: File;
  name: string;
  size: number;
  type: ChatFileCategory;
  preview: string | null;
}
