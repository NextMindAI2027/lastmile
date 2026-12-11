export type SequenceParticipantRole =
  | 'remitente'
  | 'sistema'
  | 'blockchain'
  | 'transportista'
  | 'receptor';

export interface SequenceParticipant {
  role: SequenceParticipantRole;
  icon: string;
  name: string;
  detail: string;
}

export interface SequenceMessage {
  id: string;
  number: number;
  label: string;
  description: string;
  top: number;
  left: string;
  width: string;
  reverse?: boolean;
}

export interface SequenceDiagramStep {
  id: string;
  actor: string;
  action: string;
  target?: string;
  occurredAt?: string;
}

export interface DiagramasecuenciaViewModel {
  readonly page: 'diagramasecuencia';
  title: string;
  steps: SequenceDiagramStep[];
}
