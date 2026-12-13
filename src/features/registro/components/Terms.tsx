import LegalDocumentModal from './LegalDocumentModal';
import TermsDocument from './TermsDocument';
import './legal-documents.css';

interface TermsProps {
  accepted: boolean;
  onAccepted: () => void;
  onClose: () => void;
}

export default function Terms({ accepted, onAccepted, onClose }: TermsProps) {
  return (
    <LegalDocumentModal title="Términos y Condiciones" onClose={onClose}>
      <TermsDocument accepted={accepted} onAccepted={onAccepted} onClose={onClose} />
    </LegalDocumentModal>
  );
}
