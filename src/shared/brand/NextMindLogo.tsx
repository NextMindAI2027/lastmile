type Props = {
  className?: string;
};

export default function NextMindLogo({ className = 'nextmind-logo' }: Props) {
  return (
    <span className={className} role="img" aria-label="NextMind">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 599 152" height="32">
        <g>
          <g style={{ fill: 'currentColor' }}>
            <path d="M96 24.124 57 1.608a12 12 0 0 0-12 0L6 24.124a12.034 12.034 0 0 0-6 10.393V79.55a12.033 12.033 0 0 0 6 10.392l39 22.517a12 12 0 0 0 12 0l39-22.517a12.033 12.033 0 0 0 6-10.392V34.517a12.034 12.034 0 0 0-6-10.393ZM94 79.55a4 4 0 0 1-2 3.464l-39 22.517a4 4 0 0 1-4 0L10 83.014a4 4 0 0 1-2-3.464V34.517a4 4 0 0 1 2-3.464L49 8.536a4 4 0 0 1 4 0l39 22.517a4 4 0 0 1 2 3.464V79.55Z" />
            <text x="22" y="75" fill="currentColor" fontFamily="Arial, sans-serif" fontSize="64" fontWeight="700" letterSpacing="1">AI</text>
          </g>
          <text x="122" y="59" fill="#80d0ff" fontFamily="Arial, sans-serif" fontSize="50" fontWeight="300" letterSpacing="1">NextMind</text>
          <text x="122" y="117" fill="currentColor" fontFamily="Arial, sans-serif" fontSize="62" fontWeight="700" letterSpacing="2" textLength="221" lengthAdjust="spacingAndGlyphs">NM</text>
        </g>
      </svg>
    </span>
  );
}
