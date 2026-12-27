import type { ChatbotContext } from './context';

type Listener = () => void;

let registeredContext: ChatbotContext | null = null;
const listeners = new Set<Listener>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function getRegisteredChatbotContext(): ChatbotContext | null {
  return registeredContext;
}

export function setRegisteredChatbotContext(context: ChatbotContext | null): void {
  registeredContext = context;
  notify();
}

export function clearRegisteredChatbotContext(expectedKey?: string): void {
  if (expectedKey && registeredContext?.key !== expectedKey) return;
  if (registeredContext === null) return;
  registeredContext = null;
  notify();
}

export function subscribeChatbotContext(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
