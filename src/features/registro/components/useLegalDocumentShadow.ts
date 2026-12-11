import { useEffect, useRef } from 'react';
import { parseLegalDocumentSource } from './legal-document-source';

const EXTRA_CSS = `
  .bg-blob { display: none !important; }
  .legal-doc {
    background:
      radial-gradient(circle at 10% 6%, rgba(99, 102, 241, 0.2), transparent 34%),
      radial-gradient(circle at 92% 88%, rgba(6, 182, 212, 0.12), transparent 36%),
      #0a0e27;
  }
`;

export function useLegalDocumentShadow(raw: string) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    const { css, markup } = parseLegalDocumentSource(raw);
    shadow.innerHTML = `<style>${css}\n${EXTRA_CSS}</style><div class="legal-doc">${markup}</div>`;

    return () => {
      if (host.shadowRoot === shadow) shadow.innerHTML = '';
    };
  }, [raw]);

  return hostRef;
}
