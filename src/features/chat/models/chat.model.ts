import type { ChatConversation, EntityId } from '../../../models/domain.model';

export interface ChatViewModel {
  readonly page: 'chat';
  conversations: ChatConversation[];
  activeConversationId?: EntityId;
  searchQuery: string;
}
