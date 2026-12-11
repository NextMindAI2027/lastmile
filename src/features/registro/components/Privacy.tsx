import { useEffect, useRef } from 'react';
import privacySource from '../../../../politicaCalidad.html?raw';
import LegalDocumentModal from './LegalDocumentModal';
import { useLegalDocumentShadow } from './useLegalDocumentShadow';
import './legal-documents.css';

interface PrivacyProps {
  accepted: boolean;
  onAccepted: () => void;
  onClose: () => void;
}

const ACCEPTED_ICON = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px;">
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>
`;

export default function Privacy({ accepted, onAccepted, onClose }: PrivacyProps) {
  const hostRef = useLegalDocumentShadow(privacySource);
  const acceptedRef = useRef(accepted);
  const onAcceptedRef = useRef(onAccepted);
  const onCloseRef = useRef(onClose);
  acceptedRef.current = accepted;
  onAcceptedRef.current = onAccepted;
  onCloseRef.current = onClose;

  useEffect(() => {
    const shadow = hostRef.current?.shadowRoot;
    if (!shadow) return;

    const checkbox = shadow.querySelector<HTMLInputElement>('#acceptQuality');
    const acceptButton = shadow.querySelector<HTMLButtonElement>('#acceptBtn');
    const declineButton = shadow.querySelector<HTMLButtonElement>('#declineBtn');
    const backButton = shadow.querySelector<HTMLButtonElement>('#backBtn');
    const toast = shadow.querySelector<HTMLElement>('#toast');
    const toastMessage = shadow.querySelector<HTMLElement>('#toastMessage');
    const readingProgress = shadow.querySelector<HTMLElement>('#readingProgress');
    const scrollTopButton = shadow.querySelector<HTMLButtonElement>('#scrollTopBtn');
    const scrollContainer = hostRef.current?.closest('.legal-modal') as HTMLElement | null;
    let toastTimer = 0;
    let isAccepted = acceptedRef.current;

    const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      if (!toast || !toastMessage) return;
      toastMessage.textContent = message;
      toast.className = `toast ${type} show`;
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3500);
    };

    const syncButton = () => {
      if (!acceptButton || isAccepted) return;
      acceptButton.disabled = !checkbox?.checked;
    };

    const markAccepted = () => {
      isAccepted = true;
      if (checkbox) {
        checkbox.checked = true;
        checkbox.disabled = true;
      }
      if (acceptButton) {
        acceptButton.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
        acceptButton.innerHTML = `${ACCEPTED_ICON}<span>Políticas Aceptadas</span>`;
      }
    };

    const handleAccept = () => {
      if (isAccepted) {
        showToast('Ya has aceptado las Políticas de Calidad.', 'info');
        return;
      }
      if (!checkbox?.checked) {
        showToast('Debes aceptar las políticas para continuar.', 'error');
        return;
      }
      markAccepted();
      showToast('Políticas de Calidad aceptadas correctamente.', 'success');
      onAcceptedRef.current();
    };

    const handleDecline = () => onCloseRef.current();
    const handleScroll = () => {
      if (!scrollContainer) return;
      const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
      const percent = maxScroll > 0 ? (scrollContainer.scrollTop / maxScroll) * 100 : 0;
      if (readingProgress) readingProgress.style.width = `${percent}%`;
      scrollTopButton?.classList.toggle('visible', scrollContainer.scrollTop > 400);
    };
    const handleScrollTop = () => scrollContainer?.scrollTo({ top: 0, behavior: 'smooth' });

    checkbox?.addEventListener('change', syncButton);
    acceptButton?.addEventListener('click', handleAccept);
    declineButton?.addEventListener('click', handleDecline);
    backButton?.addEventListener('click', handleDecline);
    scrollContainer?.addEventListener('scroll', handleScroll, { passive: true });
    scrollTopButton?.addEventListener('click', handleScrollTop);

    if (isAccepted) {
      markAccepted();
    } else {
      syncButton();
    }
    handleScroll();

    return () => {
      window.clearTimeout(toastTimer);
      checkbox?.removeEventListener('change', syncButton);
      acceptButton?.removeEventListener('click', handleAccept);
      declineButton?.removeEventListener('click', handleDecline);
      backButton?.removeEventListener('click', handleDecline);
      scrollContainer?.removeEventListener('scroll', handleScroll);
      scrollTopButton?.removeEventListener('click', handleScrollTop);
    };
  }, [hostRef]);

  return (
    <LegalDocumentModal title="Política de Privacidad" onClose={onClose}>
      <div ref={hostRef} className="legal-document-host" />
    </LegalDocumentModal>
  );
}
