import { useCallback, useEffect, useState } from 'react';
import LegalDocumentModal from './LegalDocumentModal';
import TermsDocument, { TERMS_CHECK_ITEMS } from './TermsDocument';
import './legal-documents.css';

interface TermsProps {
  accepted: boolean;
  onAccepted: () => void;
  onClose: () => void;
}

const allCheckIds = () => new Set(TERMS_CHECK_ITEMS.map(item => item.id));

export default function Terms({ accepted, onAccepted, onClose }: TermsProps) {
  const [checkedIds, setCheckedIds] = useState<Set<string>>(
    () => new Set(accepted ? allCheckIds() : []),
  );

  useEffect(() => {
    if (accepted) setCheckedIds(allCheckIds());
  }, [accepted]);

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
    onClose();
  }, [onClose]);

  return (
    <LegalDocumentModal title="Términos y Condiciones" onClose={handleClose}>
      <TermsDocument
        accepted={accepted}
        checkedIds={checkedIds}
        onToggleCheck={toggleCheck}
        onAccepted={onAccepted}
        onClose={handleClose}
      />
    </LegalDocumentModal>
  );
}
