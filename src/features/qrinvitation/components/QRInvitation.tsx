import { useEffect, useMemo, useRef, useState } from 'react';
import qrcode from '../../../services/qrCode';
import {
  getMyProfile,
  type AuthSession,
  type UserProfile,
} from '../../../services/auth';
import { appParameters } from '../../../app/parameters';

type Props = {
  session: AuthSession;
  onClose: () => void;
};

type QrCode = {
  path: string;
  size: number;
  margin: number;
  modules: boolean[][];
};

function profileLocation(profile: UserProfile | null): string {
  const city = profile?.city?.trim();
  const country = profile?.country?.trim();
  if (city && country) return `${city}, ${country}`;
  return city || country || profile?.address?.trim() || 'No registrada';
}

function buildInvitationUrl(name: string, email: string, phone: string, location: string): string {
  try {
    const url = new URL(appParameters.guestregistration, window.location.origin);
    if (name) url.searchParams.set('invite_name', name);
    url.searchParams.set('invite_email', email);
    if (phone) url.searchParams.set('invite_phone', phone);
    url.searchParams.set('invite_location', location);
    return url.toString();
  } catch {
    return appParameters.guestregistration;
  }
}

function buildQr(payload: string): QrCode {
  const qr = qrcode(0, 'M');
  qr.addData(payload);
  qr.make();

  const margin = 4;
  const count = qr.getModuleCount();
  const modules: boolean[][] = [];
  let path = '';
  for (let row = 0; row < count; row++) {
    const currentRow: boolean[] = [];
    for (let column = 0; column < count; column++) {
      const dark = qr.isDark(row, column);
      currentRow.push(dark);
      if (dark) path += `M${column + margin} ${row + margin}h1v1h-1z`;
    }
    modules.push(currentRow);
  }
  return { path, size: count + margin * 2, margin, modules };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fileName(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `invitacion-envio-facil${slug ? `-${slug}` : ''}.png`;
}

function qrToPngBlob(qr: QrCode): Promise<Blob | null> {
  const scale = Math.max(8, Math.floor(1024 / qr.size));
  const dimension = qr.size * scale;
  const canvas = document.createElement('canvas');
  canvas.width = dimension;
  canvas.height = dimension;
  const context = canvas.getContext('2d');
  if (!context) return Promise.resolve(null);

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, dimension, dimension);
  context.fillStyle = '#0f172a';
  qr.modules.forEach((row, rowIndex) => {
    row.forEach((dark, columnIndex) => {
      if (dark) {
        context.fillRect(
          (columnIndex + qr.margin) * scale,
          (rowIndex + qr.margin) * scale,
          scale,
          scale,
        );
      }
    });
  });

  return new Promise(resolve => {
    canvas.toBlob(blob => resolve(blob), 'image/png');
  });
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Se intenta el método heredado.
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    textarea.remove();
    return copied;
  } catch {
    return false;
  }
}

export default function QRInvitation({ session, onClose }: Props) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;
    getMyProfile(session)
      .then(result => {
        if (cancelled) return;
        setProfile(result);
        setLoadError(null);
      })
      .catch(cause => {
        if (cancelled) return;
        setLoadError(cause instanceof Error ? cause.message : 'No fue posible cargar el perfil.');
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const invitation = useMemo(() => {
    const name = session.user.name.trim();
    const email = session.user.email;
    const phone = profile?.phone?.trim() || '';
    const location = profileLocation(profile);
    return {
      name,
      email,
      phone,
      location,
      url: buildInvitationUrl(name, email, phone, location),
    };
  }, [session, profile]);

  const qr = useMemo(() => (profile ? buildQr(invitation.url) : null), [invitation.url, profile]);

  const handleDownload = async () => {
    if (!qr) return;
    setActionMessage(null);
    const blob = await qrToPngBlob(qr);
    if (!blob) {
      setActionMessage('No fue posible generar la imagen del QR.');
      return;
    }
    downloadBlob(blob, fileName(invitation.name));
    setActionMessage('QR descargado en formato PNG.');
  };

  const handlePrint = () => {
    if (!qr) return;
    setActionMessage(null);
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const frameWindow = iframe.contentWindow;
    const frameDocument = frameWindow?.document;
    if (!frameWindow || !frameDocument) {
      iframe.remove();
      setActionMessage('No fue posible preparar la impresión del QR.');
      return;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${qr.size} ${qr.size}" width="320" height="320" shape-rendering="crispEdges"><rect width="${qr.size}" height="${qr.size}" fill="#ffffff"></rect><path d="${qr.path}" fill="#0f172a"></path></svg>`;
    frameDocument.open();
    frameDocument.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Invitación a Envío Fácil</title>
  <style>
    @page { margin: 16mm; }
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #0f172a; text-align: center; margin: 0; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .hint { color: #475569; font-size: 12px; margin: 0 0 16px; }
    .qr { margin: 0 auto 18px; }
    .qr svg { width: 320px; height: 320px; }
    dl { display: inline-block; text-align: left; margin: 0; font-size: 12px; line-height: 1.5; }
    dt { color: #64748b; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; }
    dd { margin: 0 0 6px; word-break: break-all; }
  </style>
</head>
<body>
  <h1>Código de invitación</h1>
  <p class="hint">${escapeHtml(invitation.name)} te invita a Envío Fácil</p>
  <div class="qr">${svg}</div>
  <dl>
    <dt>Email</dt><dd>${escapeHtml(invitation.email)}</dd>
    <dt>Celular</dt><dd>${escapeHtml(invitation.phone || 'No registrado')}</dd>
    <dt>Ubicación</dt><dd>${escapeHtml(invitation.location)}</dd>
    <dt>Registro de invitados</dt><dd>${escapeHtml(invitation.url)}</dd>
  </dl>
</body>
</html>`);
    frameDocument.close();

    let printed = false;
    const print = () => {
      if (printed) return;
      printed = true;
      try {
        frameWindow.focus();
        frameWindow.print();
      } catch {
        setActionMessage('No fue posible abrir el diálogo de impresión.');
      } finally {
        window.setTimeout(() => iframe.remove(), 1500);
      }
    };
    iframe.onload = print;
    window.setTimeout(print, 500);
  };

  const handleShare = async () => {
    if (!qr || sharing) return;
    setActionMessage(null);
    setSharing(true);
    const title = 'Invitación a Envío Fácil';
    const text = `${invitation.name} te invita al Círculo de Confianza de Envío Fácil.`;
    try {
      const blob = await qrToPngBlob(qr);
      const file = blob
        ? new File([blob], fileName(invitation.name), { type: 'image/png' })
        : null;
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title, text, url: invitation.url, files: [file] });
        setActionMessage('QR compartido.');
        return;
      }
      if (navigator.share) {
        await navigator.share({ title, text, url: invitation.url });
        setActionMessage('Invitación compartida.');
        return;
      }
      const copied = await copyToClipboard(invitation.url);
      setActionMessage(copied ? 'Enlace de invitación copiado.' : 'No fue posible compartir el QR.');
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      const copied = await copyToClipboard(invitation.url);
      setActionMessage(copied ? 'Enlace de invitación copiado.' : 'No fue posible compartir el QR.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="qr-invitation-overlay"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="qr-invitation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qrInvitationTitle"
      >
        <header className="qr-invitation-header">
          <h2 className="qr-invitation-title" id="qrInvitationTitle">Código de invitación</h2>
          <button
            ref={closeButton}
            type="button"
            className="qr-invitation-close"
            aria-label="Cerrar código de invitación"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="qr-invitation-body">
          <p className="qr-invitation-hint">
            Comparte este código para invitar a un nuevo usuario a Envío fácil.
          </p>

          {loadError && <p className="qr-invitation-error" role="alert">{loadError}</p>}

          {qr ? (
            <div className="qr-invitation-code">
              <svg
                viewBox={`0 0 ${qr.size} ${qr.size}`}
                role="img"
                aria-label="Código QR de invitación"
                shapeRendering="crispEdges"
              >
                <rect width={qr.size} height={qr.size} fill="#ffffff" />
                <path d={qr.path} fill="#0f172a" />
              </svg>
            </div>
          ) : (
            !loadError && <p className="qr-invitation-hint">Generando código…</p>
          )}

          <dl className="qr-invitation-data">
            <div>
              <dt>Email</dt>
              <dd>{invitation.email}</dd>
            </div>
            <div>
              <dt>Celular</dt>
              <dd>{invitation.phone || 'No registrado'}</dd>
            </div>
            <div>
              <dt>Ubicación</dt>
              <dd>{invitation.location}</dd>
            </div>
            <div>
              <dt>Registro de invitados</dt>
              <dd>{invitation.url}</dd>
            </div>
          </dl>

          <div className="qr-invitation-actions">
            <button
              type="button"
              className="qr-invitation-action"
              onClick={() => void handleDownload()}
              disabled={!qr}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Descargar
            </button>
            <button
              type="button"
              className="qr-invitation-action"
              onClick={handlePrint}
              disabled={!qr}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="6 9 6 2 18 2 18 9" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="8" />
              </svg>
              Imprimir
            </button>
            <button
              type="button"
              className="qr-invitation-action primary"
              onClick={() => void handleShare()}
              disabled={!qr || sharing}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
              {sharing ? 'Compartiendo…' : 'Compartir'}
            </button>
          </div>

          {actionMessage && (
            <p className="qr-invitation-feedback" role="status" aria-live="polite">
              {actionMessage}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
