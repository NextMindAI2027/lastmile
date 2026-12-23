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
  invitedName?: string | null;
  onClose: () => void;
};

const NEXTMIND_LOGO_SRC = '/NextMindLogo_SVG.svg';
const ENVIO_FACIL_LOGO_SRC = '/logo-envio-facil-email.png';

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

function buildInvitationUrl(
  name: string,
  email: string,
  phone: string,
  location: string,
  guestName?: string,
): string {
  try {
    const url = new URL(appParameters.guestregistration, window.location.origin);
    if (guestName) url.searchParams.set('guest_name', guestName);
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

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function drawImageContained(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  centerX: number,
  top: number,
  maxWidth: number,
  maxHeight: number,
): void {
  const ratio = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
  const width = image.naturalWidth * ratio;
  const height = image.naturalHeight * ratio;
  context.drawImage(image, centerX - width / 2, top, width, height);
}

function drawCenteredWrappedText(
  context: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
): number {
  let size = 44;
  const words = text.split(/\s+/).filter(Boolean);
  while (size > 24) {
    context.font = `800 ${size}px Arial, Helvetica, sans-serif`;
    if (words.every(word => context.measureText(word).width <= maxWidth)) break;
    size -= 2;
  }
  context.font = `800 ${size}px Arial, Helvetica, sans-serif`;
  const lines: string[] = [];
  let currentLine = '';
  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (!currentLine || context.measureText(candidate).width <= maxWidth) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine) lines.push(currentLine);
  let y = startY;
  for (const line of lines) {
    context.fillText(line, centerX, y);
    y += lineHeight;
  }
  return y;
}

async function qrToInvitationBlob(qr: QrCode, invitedName: string): Promise<Blob | null> {
  const width = 1080;
  const hasGuest = Boolean(invitedName);
  const height = hasGuest ? 1400 : 1300;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.resolve(null);

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);

  const [nextMindLogo, envioFacilLogo] = await Promise.all([
    loadCanvasImage(NEXTMIND_LOGO_SRC),
    loadCanvasImage(ENVIO_FACIL_LOGO_SRC),
  ]);
  if (nextMindLogo) {
    drawImageContained(context, nextMindLogo, width * 0.27, 52, 400, 92);
  }
  if (envioFacilLogo) {
    drawImageContained(context, envioFacilLogo, width * 0.73, 48, 400, 100);
  }

  context.strokeStyle = '#e2e8f0';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(64, 176);
  context.lineTo(width - 64, 176);
  context.stroke();

  context.fillStyle = '#0f172a';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '800 44px Arial, Helvetica, sans-serif';
  context.fillText('Código de invitación', width / 2, 238);

  const qrAreaSize = 620;
  const qrX = (width - qrAreaSize) / 2;
  const qrY = 300;
  const cellSize = qrAreaSize / qr.size;
  context.fillStyle = '#0f172a';
  qr.modules.forEach((row, rowIndex) => {
    row.forEach((dark, columnIndex) => {
      if (dark) {
        context.fillRect(
          Math.floor(qrX + (columnIndex + qr.margin) * cellSize),
          Math.floor(qrY + (rowIndex + qr.margin) * cellSize),
          Math.ceil(cellSize),
          Math.ceil(cellSize),
        );
      }
    });
  });
  context.strokeStyle = '#dbe3ef';
  context.lineWidth = 2;
  context.strokeRect(qrX - 22, qrY - 22, qrAreaSize + 44, qrAreaSize + 44);

  if (hasGuest) {
    context.fillStyle = '#0f172a';
    drawCenteredWrappedText(
      context,
      `Invitación: ${invitedName}`,
      width / 2,
      qrY + qrAreaSize + 105,
      900,
      54,
    );
  }

  context.fillStyle = '#64748b';
  context.font = '600 26px Arial, Helvetica, sans-serif';
  context.fillText('Escanea este código QR para registrarte', width / 2, height - 64);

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

export default function QRInvitation({ session, invitedName, onClose }: Props) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const displayInvitedName = (invitedName || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleUpperCase('es-CO');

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
      url: buildInvitationUrl(name, email, phone, location, displayInvitedName),
    };
  }, [session, profile, displayInvitedName]);

  const qr = useMemo(() => (profile ? buildQr(invitation.url) : null), [invitation.url, profile]);

  const handleDownload = async () => {
    if (!qr) return;
    setActionMessage(null);
    const blob = await qrToInvitationBlob(qr, displayInvitedName);
    if (!blob) {
      setActionMessage('No fue posible generar la imagen del QR.');
      return;
    }
    downloadBlob(blob, fileName(displayInvitedName || invitation.name));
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
    const origin = window.location.origin;
    const guestMarkup = displayInvitedName
      ? `<p class="guest">Invitación: <strong>${escapeHtml(displayInvitedName)}</strong></p>`
      : '';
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
    .logos { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 18px; }
    .logos img { display: block; max-width: 44%; object-fit: contain; }
    .logos .nextmind { height: 34px; width: auto; }
    .logos .envio { height: 42px; width: auto; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .hint { color: #475569; font-size: 12px; margin: 0 0 16px; }
    .guest { margin: 0 0 14px; font-size: 17px; font-weight: 800; color: #0f172a; overflow-wrap: anywhere; }
    .qr { margin: 0 auto 18px; }
    .qr svg { width: 320px; height: 320px; }
    dl { display: inline-block; text-align: left; margin: 0; font-size: 12px; line-height: 1.5; }
    dt { color: #64748b; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; }
    dd { margin: 0 0 6px; word-break: break-all; }
  </style>
</head>
<body>
  <div class="logos">
    <img class="nextmind" src="${origin}${NEXTMIND_LOGO_SRC}" alt="NextMindAI">
    <img class="envio" src="${origin}${ENVIO_FACIL_LOGO_SRC}" alt="Envío Fácil">
  </div>
  <h1>Código de invitación</h1>
  <p class="hint">${escapeHtml(invitation.name)} te invita a Envío Fácil</p>
  ${guestMarkup}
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
    const title = displayInvitedName
      ? `Invitación a Envío Fácil para ${displayInvitedName}`
      : 'Invitación a Envío Fácil';
    const text = displayInvitedName
      ? `Invitación para ${displayInvitedName}: ${invitation.name} te invita al Círculo de Confianza de Envío Fácil.`
      : `${invitation.name} te invita al Círculo de Confianza de Envío Fácil.`;
    try {
      const blob = await qrToInvitationBlob(qr, displayInvitedName);
      const file = blob
        ? new File([blob], fileName(displayInvitedName || invitation.name), { type: 'image/png' })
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
            <div
              className="qr-invitation-card"
              role="img"
              aria-label={
                displayInvitedName
                  ? `Código QR de invitación para ${displayInvitedName}`
                  : 'Código QR de invitación'
              }
            >
              <div className="qr-invitation-card-logos">
                <img
                  className="qr-invitation-card-logo-nextmind"
                  src={NEXTMIND_LOGO_SRC}
                  alt="NextMindAI"
                />
                <img
                  className="qr-invitation-card-logo-envio"
                  src={ENVIO_FACIL_LOGO_SRC}
                  alt="Envío Fácil"
                />
              </div>
              <p className="qr-invitation-card-title">Código de invitación</p>
              <div className="qr-invitation-card-qr">
                <svg
                  viewBox={`0 0 ${qr.size} ${qr.size}`}
                  aria-hidden="true"
                  shapeRendering="crispEdges"
                >
                  <rect width={qr.size} height={qr.size} fill="#ffffff" />
                  <path d={qr.path} fill="#0f172a" />
                </svg>
              </div>
              {displayInvitedName && (
                <p className="qr-invitation-card-guest">
                  Invitación: <strong>{displayInvitedName}</strong>
                </p>
              )}
              <p className="qr-invitation-card-foot">Escanea este código QR para registrarte</p>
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
