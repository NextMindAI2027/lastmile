import { useMemo, useState } from 'react';
import { getSession } from '../../services/auth';
import type { ChatbotContext } from './context';
import ChatbotAiButton from './ChatbotAiButton';
import ChatbotQaModal from './ChatbotQaModal';

type Props = {
  context: ChatbotContext;
};

export default function DashboardChatbotTools({ context }: Props) {
  const session = useMemo(() => getSession(), []);
  const [open, setOpen] = useState(false);
  const isAdmin = Boolean(
    session && (session.user.is_admin || session.user.role === 'administrador'),
  );
  if (!session || !isAdmin) return null;

  return (
    <>
      <ChatbotAiButton
        onClick={() => setOpen(true)}
        ariaLabel={`Configurar preguntas de ayuda de ${context.label}`}
        title={`Configurar preguntas de ayuda · ${context.label}`}
      />
      {open && (
        <ChatbotQaModal
          session={session}
          context={context}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
