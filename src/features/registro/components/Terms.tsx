import { useEffect, useRef } from 'react';
import termsSource from '../../../../Terminos_Con_Checks.html?raw';
import LegalDocumentModal from './LegalDocumentModal';
import { useLegalDocumentShadow } from './useLegalDocumentShadow';
import './legal-documents.css';

const TERMS_CHECKS = ['privacy-1', 'privacy-2', 'privacy-3', 'sla-1', 'sla-2', 'sla-3'];

interface TermsProps {
  accepted: boolean;
  onAccepted: () => void;
  onClose: () => void;
}

export default function Terms({ accepted, onAccepted, onClose }: TermsProps) {
  const hostRef = useLegalDocumentShadow(termsSource);
  const acceptedRef = useRef(accepted);
  const onAcceptedRef = useRef(onAccepted);
  const onCloseRef = useRef(onClose);
  acceptedRef.current = accepted;
  onAcceptedRef.current = onAccepted;
  onCloseRef.current = onClose;

  useEffect(() => {
    const shadow = hostRef.current?.shadowRoot;
    if (!shadow) return;

    const checkedItems = new Set<string>();
    const acceptButton = shadow.querySelector<HTMLButtonElement>('#acceptBtn');
    const acceptButtonText = shadow.querySelector<HTMLElement>('#acceptBtnText');
    const backButton = shadow.querySelector<HTMLButtonElement>('#backBtn');
    const toast = shadow.querySelector<HTMLElement>('#toast');
    const toastMessage = shadow.querySelector<HTMLElement>('#toastMessage');
    const privacyProgressText = shadow.querySelector<HTMLElement>('#privacyProgressText');
    const privacyProgressFill = shadow.querySelector<HTMLElement>('#privacyProgressFill');
    const privacyStatus = shadow.querySelector<HTMLElement>('#privacyStatus');
    const slaProgressText = shadow.querySelector<HTMLElement>('#slaProgressText');
    const slaProgressFill = shadow.querySelector<HTMLElement>('#slaProgressFill');
    const slaStatus = shadow.querySelector<HTMLElement>('#slaStatus');
    let toastTimer = 0;
    let isAccepted = acceptedRef.current;

    const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      if (!toast || !toastMessage) return;
      toastMessage.textContent = message;
      toast.className = `toast ${type} show`;
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3500);
    };

    const updateProgress = () => {
      const privacyChecked = TERMS_CHECKS.slice(0, 3).filter(id => checkedItems.has(id)).length;
      const slaChecked = TERMS_CHECKS.slice(3).filter(id => checkedItems.has(id)).length;

      if (privacyProgressText) privacyProgressText.textContent = `${privacyChecked} de 3 puntos revisados`;
      if (privacyProgressFill) privacyProgressFill.style.width = `${(privacyChecked / 3) * 100}%`;
      if (privacyStatus) privacyStatus.textContent = `${privacyChecked}/3`;
      if (slaProgressText) slaProgressText.textContent = `${slaChecked} de 3 puntos revisados`;
      if (slaProgressFill) slaProgressFill.style.width = `${(slaChecked / 3) * 100}%`;
      if (slaStatus) slaStatus.textContent = `${slaChecked}/3`;

      const complete = privacyChecked === 3 && slaChecked === 3;
      if (acceptButton) acceptButton.disabled = !complete && !isAccepted;
      if (acceptButtonText) {
        acceptButtonText.textContent = complete
          ? 'Acepto los Términos y Condiciones'
          : `Faltan ${6 - privacyChecked - slaChecked} puntos por revisar`;
      }
    };

    const markAccepted = () => {
      isAccepted = true;
      acceptButton?.classList.add('accepted');
      if (acceptButton) acceptButton.disabled = false;
      if (acceptButtonText) acceptButtonText.textContent = 'Términos Aceptados';
    };

    const items = Array.from(shadow.querySelectorAll<HTMLElement>('.info-item[data-check]'));
    const handleItemClick = (event: Event) => {
      event.preventDefault();
      if (isAccepted) return;
      const item = event.currentTarget as HTMLElement;
      const checkId = item.dataset.check;
      if (!checkId) return;

      if (checkedItems.has(checkId)) {
        checkedItems.delete(checkId);
        item.classList.remove('checked');
        item.setAttribute('aria-checked', 'false');
      } else {
        checkedItems.add(checkId);
        item.classList.add('checked');
        item.setAttribute('aria-checked', 'true');
      }
      updateProgress();
    };
    const handleItemKeyDown = (event: Event) => {
      const keyEvent = event as KeyboardEvent;
      if (keyEvent.key !== 'Enter' && keyEvent.key !== ' ') return;
      keyEvent.preventDefault();
      (keyEvent.currentTarget as HTMLElement).click();
    };

    items.forEach(item => {
      item.setAttribute('role', 'checkbox');
      item.setAttribute('aria-checked', 'false');
      item.tabIndex = 0;
      item.addEventListener('click', handleItemClick);
      item.addEventListener('keydown', handleItemKeyDown);
    });

    const handleAccept = () => {
      if (isAccepted) {
        showToast('Ya has aceptado los Términos y Condiciones.', 'info');
        return;
      }
      if (!acceptButton || acceptButton.disabled) {
        showToast('Debes revisar todos los puntos de privacidad y SLA.', 'error');
        return;
      }
      markAccepted();
      showToast('Términos y Condiciones aceptados correctamente.', 'success');
      onAcceptedRef.current();
    };

    const navLinks = Array.from(shadow.querySelectorAll<HTMLAnchorElement>('.nav-tab'));
    const handleNavClick = (event: Event) => {
      event.preventDefault();
      const link = event.currentTarget as HTMLAnchorElement;
      const targetId = link.getAttribute('href');
      if (!targetId || targetId === '#') return;
      shadow.querySelector<HTMLElement>(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const footerLinks = Array.from(shadow.querySelectorAll<HTMLAnchorElement>('.footer-note a'));
    const handleFooterClick = (event: Event) => event.preventDefault();
    const handleBack = () => onCloseRef.current();

    acceptButton?.addEventListener('click', handleAccept);
    backButton?.addEventListener('click', handleBack);
    navLinks.forEach(link => link.addEventListener('click', handleNavClick));
    footerLinks.forEach(link => link.addEventListener('click', handleFooterClick));

    if (isAccepted) {
      items.forEach(item => {
        const checkId = item.dataset.check;
        if (!checkId) return;
        checkedItems.add(checkId);
        item.classList.add('checked');
        item.setAttribute('aria-checked', 'true');
      });
    }
    updateProgress();
    if (isAccepted) markAccepted();

    return () => {
      window.clearTimeout(toastTimer);
      items.forEach(item => {
        item.removeEventListener('click', handleItemClick);
        item.removeEventListener('keydown', handleItemKeyDown);
      });
      acceptButton?.removeEventListener('click', handleAccept);
      backButton?.removeEventListener('click', handleBack);
      navLinks.forEach(link => link.removeEventListener('click', handleNavClick));
      footerLinks.forEach(link => link.removeEventListener('click', handleFooterClick));
    };
  }, [hostRef]);

  return (
    <LegalDocumentModal title="Términos y Condiciones" onClose={onClose}>
      <div ref={hostRef} className="legal-document-host" />
    </LegalDocumentModal>
  );
}
