import type { KeyboardEvent } from 'react';

type Props = {
  shipmentId: string;
  code: string;
  className?: string;
  onOpen: (shipmentId: string) => void;
};

export default function TimelineId({ shipmentId, code, className, onOpen }: Props) {
  const activate = () => onOpen(shipmentId);
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    activate();
  };

  return (
    <span
      className={['package-id', className].filter(Boolean).join(' ')}
      data-timeline-id={shipmentId}
      role="button"
      tabIndex={0}
      title="Abrir timeline del envío"
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();
        activate();
      }}
      onKeyDown={onKeyDown}
    >
      {code}
    </span>
  );
}
