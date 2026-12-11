import type { IncidentTypeDefinition } from '../models/incident.model';

type Props = {
  definition: IncidentTypeDefinition;
  selected: boolean;
  locked: boolean;
  onToggle: (definition: IncidentTypeDefinition) => void;
};

function TypeIcon({ type }: { type: string }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (type) {
    case 'danos':
      return (
        <svg {...common}>
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      );
    case 'perdida':
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      );
    case 'hurto':
      return (
        <svg {...common}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      );
    case 'manipulacion':
      return (
        <svg {...common}>
          <path d="M20 7h-3a2 2 0 0 1-2-2V2" />
          <path d="M9 18v-7a2 2 0 0 1 2-2h7" />
          <path d="M3 7V2a2 2 0 0 1 2-2h7" />
          <path d="M3 18v-7a2 2 0 0 1 2-2h7" />
        </svg>
      );
    case 'rechazo':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10" />
          <line x1="15" y1="9" x2="9" y2="15" />
          <line x1="9" y1="9" x2="15" y2="15" />
        </svg>
      );
    case 'direccion':
      return (
        <svg {...common}>
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      );
    case 'embalaje':
      return (
        <svg {...common}>
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
        </svg>
      );
    case 'ausencia':
      return (
        <svg {...common}>
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      );
    case 'contacto':
      return (
        <svg {...common}>
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      );
  }
}

export default function IncidentTypeCard({ definition, selected, locked, onToggle }: Props) {
  const handleToggle = () => {
    if (locked) return;
    onToggle(definition);
  };

  return (
    <div
      className={`incident-type-card${selected ? ' selected' : ''}${locked ? ' locked' : ''}`}
      data-type={definition.type}
      data-category={definition.category}
      data-severity={definition.severity}
      role="checkbox"
      aria-checked={selected}
      aria-disabled={locked || undefined}
      tabIndex={locked ? -1 : 0}
      onClick={handleToggle}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleToggle();
        }
      }}
    >
      <div className="incident-type-checkbox">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <div className={`incident-type-icon icon-${definition.severity}`}>
        <TypeIcon type={definition.type} />
      </div>
      <div className="incident-type-info">
        <div className="incident-type-name">{definition.name}</div>
        <div className="incident-type-desc">{definition.description}</div>
      </div>
      <span className={`incident-type-severity severity-${definition.severity}`}>
        {definition.severity === 'critical' ? 'Crítica' : definition.severity === 'high' ? 'Alta' : 'Media'}
      </span>
    </div>
  );
}
