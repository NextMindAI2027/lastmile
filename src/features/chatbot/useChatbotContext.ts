import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getSession } from '../../services/auth';
import {
  resolveRouteChatbotContext,
  type ChatbotContext,
} from './context';
import {
  clearRegisteredChatbotContext,
  getRegisteredChatbotContext,
  setRegisteredChatbotContext,
  subscribeChatbotContext,
} from './contextStore';

export function useActiveChatbotContext(): ChatbotContext | null {
  const { pathname } = useLocation();
  const [registered, setRegistered] = useState<ChatbotContext | null>(() =>
    getRegisteredChatbotContext(),
  );

  useEffect(() => {
    setRegistered(getRegisteredChatbotContext());
    return subscribeChatbotContext(() => setRegistered(getRegisteredChatbotContext()));
  }, [pathname]);

  const session = getSession();
  return registered ?? resolveRouteChatbotContext(pathname, session?.user?.role);
}

export function useRegisterChatbotContext(context: ChatbotContext | null): void {
  const contextKey = context?.key ?? null;
  const contextLabel = context?.label ?? null;
  const fallbackSignature = context?.fallbackKeys?.join('|') ?? '';

  useEffect(() => {
    if (!context || !contextKey) {
      clearRegisteredChatbotContext();
      return undefined;
    }
    setRegisteredChatbotContext(context);
    return () => clearRegisteredChatbotContext(contextKey);
  }, [contextKey, contextLabel, fallbackSignature]);
}
