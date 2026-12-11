export const SESSION_KEY = 'entrega-chain.session';

export function clearStoredSession(): void {
  sessionStorage.removeItem(SESSION_KEY);
}
