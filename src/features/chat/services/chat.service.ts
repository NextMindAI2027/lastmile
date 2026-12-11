import type { ChatViewModel } from "../models/chat.model";
export const chatService = { getPage(): Pick<ChatViewModel, "page"> { return { page: "chat" }; } };
