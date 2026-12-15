import { useCallback, useEffect, useMemo, useState } from 'react';
import LegalDocumentModal from './LegalDocumentModal';
import TermsChecksModal from './TermsChecksModal';
import TermsDocument, { TERMS_CHECK_ITEMS } from './TermsDocument';
import './legal-documents.css';

interface TermsProps {
  accepted: boolean;
  onAccepted: () => void;
  onClose: () => void;
  onCancelRegistration: (message: string) => void;
}

const TERMS_REQUIRED_MESSAGE =
  'Es necesario aceptar los terminos y condiciones, para registrarse';
const TERMS_CANCEL_MESSAGE =
  'No es posible registrarse sin aceptar los terminos y condiciones';

const allCheckIds = () => new Set(TERMS_CHECK_ITEMS.map(item => item.id));

export default function Terms({
  accepted,
  onAccepted,
  onClose,
  onCancelRegistration,
}: TermsProps) {
  const [checkedIds, setCheckedIds] = useState<Set<string>>(
    () => new Set(accepted ? allCheckIds() : []),
  );
  const [checksModalOpen, setChecksModalOpen] = useState(false);

  useEffect(() => {
    if (accepted) setCheckedIds(allCheckIds());
  }, [accepted]);

  const missingChecks = useMemo(
    () => TERMS_CHECK_ITEMS.filter(item => !checkedIds.has(item.id)),
    [checkedIds],
  );
  const allChecked = missingChecks.length === 0;

  const toggleCheck = useCallback((id: string) => {
    if (accepted) return;
    setCheckedIds(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [accepted]);

  const handleClose = useCallback(() => {
    if (!allChecked) {
      setChecksModalOpen(true);
      return;
    }
    onClose();
  }, [allChecked, onClose]);

  const handleAcceptAll = useCallback(() => {
    setChecksModalOpen(false);
    onAccepted();
    onClose();
  }, [onAccepted, onClose]);

  const handleCancelRegistration = useCallback(() => {
    setChecksModalOpen(false);
    onCancelRegistration(TERMS_CANCEL_MESSAGE);
  }, [onCancelRegistration]);

  return (
    <>
      <LegalDocumentModal title="Términos y Condiciones" onClose={handleClose}>
        <TermsDocument
          accepted={accepted}
          checkedIds={checkedIds}
          onToggleCheck={toggleCheck}
          onAccepted={onAccepted}
          onClose={handleClose}
        />
      </LegalDocumentModal>
      <TermsChecksModal
        open={checksModalOpen}
        message={TERMS_REQUIRED_MESSAGE}
        checks={TERMS_CHECK_ITEMS}
        selectedIds={checkedIds}
        onToggle={toggleCheck}
        onAccept={handleAcceptAll}
        onCancel={handleCancelRegistration}
        onDismiss={() => setChecksModalOpen(false)}
      />
    </>
  );
}
