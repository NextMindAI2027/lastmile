export type IconName =
  | 'user'
  | 'server'
  | 'qr'
  | 'chain'
  | 'database'
  | 'node'
  | 'contract';

type Props = {
  name: IconName;
  color: string;
  x: number;
  y: number;
};

export default function DesignArchIcon({ name, color, x, y }: Props) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      {name === 'user' && (
        <>
          <circle cx="8" cy="6" r="4" fill={color} opacity="0.8" />
          <path d="M 2 18 Q 2 12 8 12 Q 14 12 14 18" fill={color} opacity="0.8" />
        </>
      )}
      {name === 'server' && (
        <>
          <rect x="0" y="0" width="16" height="6" rx="1" fill={color} opacity="0.8" />
          <rect x="0" y="8" width="16" height="6" rx="1" fill={color} opacity="0.8" />
          <rect x="0" y="16" width="16" height="6" rx="1" fill={color} opacity="0.8" />
        </>
      )}
      {name === 'qr' && (
        <>
          <rect x="0" y="0" width="16" height="16" fill="none" stroke={color} strokeWidth="1.5" />
          <rect x="3" y="3" width="4" height="4" fill={color} />
          <rect x="9" y="3" width="4" height="4" fill={color} />
          <rect x="3" y="9" width="4" height="4" fill={color} />
        </>
      )}
      {name === 'chain' && (
        <>
          <circle cx="5" cy="10" r="4" fill="none" stroke={color} strokeWidth="1.5" />
          <circle cx="13" cy="10" r="4" fill="none" stroke={color} strokeWidth="1.5" />
        </>
      )}
      {name === 'database' && (
        <>
          <ellipse cx="8" cy="4" rx="8" ry="3" fill={color} opacity="0.8" />
          <rect x="0" y="4" width="16" height="12" fill={color} opacity="0.6" />
          <ellipse cx="8" cy="16" rx="8" ry="3" fill={color} opacity="0.8" />
        </>
      )}
      {name === 'node' && (
        <>
          <circle cx="10" cy="10" r="6" fill="none" stroke={color} strokeWidth="1.5" />
          <circle cx="10" cy="10" r="2" fill={color} />
        </>
      )}
      {name === 'contract' && (
        <>
          <rect x="2" y="0" width="14" height="18" rx="2" fill="none" stroke={color} strokeWidth="1.5" />
          <line x1="5" y1="5" x2="13" y2="5" stroke={color} strokeWidth="1" />
          <line x1="5" y1="9" x2="13" y2="9" stroke={color} strokeWidth="1" />
          <line x1="5" y1="13" x2="10" y2="13" stroke={color} strokeWidth="1" />
        </>
      )}
    </g>
  );
}
