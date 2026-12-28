export type ChatbotControlHelp = {
  label: string;
  tipo_control: string;
  tipo_dato: string;
  requerido: boolean;
  Utilidad_Dato_Control: string;
  paso?: string;
};

export const CHATBOT_CONTROL_HELP_EVENT = 'chatbot:open-control-help';

type FocusedControl = {
  element: HTMLElement;
  control: ChatbotControlHelp;
};

let focusedControl: FocusedControl | null = null;

export function setFocusedChatbotControl(element: HTMLElement, control: ChatbotControlHelp): void {
  focusedControl = { element, control };
}

export function clearFocusedChatbotControl(element?: HTMLElement): void {
  if (!focusedControl) return;
  if (element && focusedControl.element !== element) return;
  focusedControl = null;
}

export function getFocusedChatbotControl(): ChatbotControlHelp | null {
  if (!focusedControl) return null;
  const active = document.activeElement;
  if (active === focusedControl.element) return focusedControl.control;
  if (active instanceof HTMLElement && active.classList.contains('chatbot-fab')) {
    return focusedControl.control;
  }
  return null;
}

export function openChatbotControlHelp(control: ChatbotControlHelp): void {
  window.dispatchEvent(
    new CustomEvent<ChatbotControlHelp>(CHATBOT_CONTROL_HELP_EVENT, { detail: control }),
  );
}

export function subscribeChatbotControlHelp(
  listener: (control: ChatbotControlHelp) => void,
): () => void {
  const handler = (event: Event) => {
    listener((event as CustomEvent<ChatbotControlHelp>).detail);
  };
  window.addEventListener(CHATBOT_CONTROL_HELP_EVENT, handler);
  return () => window.removeEventListener(CHATBOT_CONTROL_HELP_EVENT, handler);
}
