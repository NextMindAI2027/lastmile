import LegalDocumentModal from './LegalDocumentModal';
import PrivacyDocument from './PrivacyDocument';
import './legal-documents.css';

interface PrivacyProps {
  accepted: boolean;
  onAccepted: () => void;
  onClose: () => void;
}

export default function Privacy({ accepted, onAccepted, onClose }: PrivacyProps) {
  return (
    <LegalDocumentModal title="Política de Privacidad" onClose={onClose}>
      <PrivacyDocument accepted={accepted} onAccepted={onAccepted} onClose={onClose} />
    </LegalDocumentModal>
  );
}
