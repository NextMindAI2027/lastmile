import { apiFetch } from '../http';
import { API_BASE_URL, getErrorMessage } from './shared';
import type { AuthSession } from './index';

export interface ChatbotQaEntry {
  id: string;
  context_key: string;
  context_label: string;
  question: string;
  answer: string;
  created_at: string;
  updated_at: string;
}

export interface ChatbotQaCreateInput {
  context_key: string;
  context_label?: string;
  question: string;
  answer: string;
}

export interface ChatbotQaUpdateInput {
  context_label?: string;
  question?: string;
  answer?: string;
}

export interface ChatbotRelatedQuestion {
  id: string;
  question: string;
}

export interface ChatbotAskInput {
  context_key: string;
  prompt: string;
  fallback_context_keys?: string[];
}

export interface ChatbotAskResult {
  source: 'qa' | 'none';
  context_key: string;
  answer: string | null;
  matched_question: string | null;
  matched_context_key: string | null;
  confidence: number | null;
  related_questions: ChatbotRelatedQuestion[];
}

function authHeaders(session: AuthSession): Record<string, string> {
  return { Authorization: `Bearer ${session.access_token}` };
}

export async function listChatbotQa(
  session: AuthSession,
  contextKey?: string,
): Promise<ChatbotQaEntry[]> {
  const query = contextKey ? `?context_key=${encodeURIComponent(contextKey)}` : '';
  const response = await apiFetch(`${API_BASE_URL}/admin/chatbot/qa${query}`, {
    headers: authHeaders(session),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ChatbotQaEntry[];
}

export async function createChatbotQa(
  session: AuthSession,
  input: ChatbotQaCreateInput,
): Promise<ChatbotQaEntry> {
  const response = await apiFetch(`${API_BASE_URL}/admin/chatbot/qa`, {
    method: 'POST',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ChatbotQaEntry;
}

export async function updateChatbotQa(
  session: AuthSession,
  qaId: string,
  input: ChatbotQaUpdateInput,
): Promise<ChatbotQaEntry> {
  const response = await apiFetch(`${API_BASE_URL}/admin/chatbot/qa/${encodeURIComponent(qaId)}`, {
    method: 'PUT',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ChatbotQaEntry;
}

export async function deleteChatbotQa(session: AuthSession, qaId: string): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/admin/chatbot/qa/${encodeURIComponent(qaId)}`, {
    method: 'DELETE',
    headers: authHeaders(session),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
}

export async function askChatbot(
  session: AuthSession,
  input: ChatbotAskInput,
): Promise<ChatbotAskResult> {
  const response = await apiFetch(`${API_BASE_URL}/chatbot/ask`, {
    method: 'POST',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ChatbotAskResult;
}
